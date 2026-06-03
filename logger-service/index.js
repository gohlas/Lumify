const http = require('http')
const fs   = require('fs')
const path = require('path')

const LOG_FILE        = '/config/logs/app-errors.log'
const CONFIG_FILE     = '/config/lumify-config.yaml'
const OLD_JSON_CONFIG = '/config/lumify-config.json'
const IMPORT_DIR      = '/config/import'

// Ensure directories exist
try { fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true }) } catch {}
try { fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true }) } catch {}
try { fs.mkdirSync(IMPORT_DIR, { recursive: true }) } catch {}

// Minimal flat-YAML for our config (string values only: password, server, token).
function parseYaml(text) {
  const out = {}
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const i = line.indexOf(':')
    if (i === -1) continue
    const key = line.slice(0, i).trim()
    let val = line.slice(i + 1).trim()
    if (val.length >= 2 &&
        ((val[0] === '"' && val[val.length - 1] === '"') ||
         (val[0] === "'" && val[val.length - 1] === "'"))) {
      val = val.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\')
    }
    if (key) out[key] = val
  }
  return out
}

function dumpYaml(obj) {
  return Object.entries(obj)
    .map(([k, v]) => `${k}: "${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`)
    .join('\n') + '\n'
}

function readConfig() {
  try {
    return parseYaml(fs.readFileSync(CONFIG_FILE, 'utf8'))
  } catch {
    return {}
  }
}

function writeConfig(cfg) {
  fs.writeFileSync(CONFIG_FILE, dumpYaml(cfg))
}

// ── Import config templates (flat-YAML, one file per name) ────────
// Stored in /config/import/<name>.yaml. Values are strings only; the
// client serializes the column→role mapping as a comma-joined string.
function safeName(name) {
  return String(name || '').replace(/[^A-Za-z0-9 _-]/g, '').trim().slice(0, 64)
}
function importPath(name) {
  return path.join(IMPORT_DIR, safeName(name) + '.yaml')
}
function listImportConfigs() {
  try {
    return fs.readdirSync(IMPORT_DIR)
      .filter(f => f.endsWith('.yaml'))
      .map(f => f.slice(0, -5))
      .sort()
  } catch { return [] }
}
function readImportConfig(name) {
  return parseYaml(fs.readFileSync(importPath(name), 'utf8'))
}
function writeImportConfig(name, cfg) {
  fs.writeFileSync(importPath(name), dumpYaml(cfg))
}

// One-time migration: carry an existing JSON config over to YAML, then remove it.
try {
  if (!fs.existsSync(CONFIG_FILE) && fs.existsSync(OLD_JSON_CONFIG)) {
    writeConfig(JSON.parse(fs.readFileSync(OLD_JSON_CONFIG, 'utf8')))
    fs.unlinkSync(OLD_JSON_CONFIG)
    console.log('[logger] Migrated config from JSON to YAML')
  }
} catch (e) {
  console.error('[logger] Config migration failed:', e.message)
}

function readBody(req) {
  return new Promise((resolve) => {
    let body = ''
    req.on('data', chunk => { body += chunk.toString() })
    req.on('end', () => {
      try { resolve(JSON.parse(body || '{}')) }
      catch { resolve(null) }
    })
  })
}

function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(obj))
}

http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }

  // ── Error logging (existing) ──────────────────────────────────
  if (req.method === 'POST' && req.url === '/log') {
    const entry = await readBody(req)
    if (!entry) return json(res, 400, { error: 'Bad request' })
    const line = JSON.stringify({ timestamp: new Date().toISOString(), ...entry }) + '\n'
    fs.appendFile(LOG_FILE, line, (err) => {
      if (err) console.error('Failed to write log:', err.message)
    })
    return json(res, 200, { ok: true })
  }

  // ── Config status — never returns the password or token ───────
  if (req.method === 'GET' && req.url === '/config') {
    const cfg = readConfig()
    return json(res, 200, {
      hasPassword:    !!cfg.password,
      hasCredentials: !!cfg.token,
      server:         cfg.server || '',
    })
  }

  // ── Verify the gate password; returns credentials on success ──
  if (req.method === 'POST' && req.url === '/config/verify') {
    const body = await readBody(req)
    if (!body) return json(res, 400, { error: 'Bad request' })
    const cfg = readConfig()
    if (!cfg.password || body.password !== cfg.password) {
      return json(res, 200, { ok: false })
    }
    return json(res, 200, { ok: true, server: cfg.server || '', token: cfg.token || '' })
  }

  // ── Clear saved server + token — used by "change server" ──────
  if (req.method === 'POST' && req.url === '/config/clear-server') {
    const cfg = readConfig()
    delete cfg.server
    delete cfg.token
    try {
      writeConfig(cfg)
      return json(res, 200, { ok: true })
    } catch (e) {
      console.error('Failed to clear server config:', e.message)
      return json(res, 500, { ok: false, error: 'write failed' })
    }
  }

  // ── Merge-write config (password and/or server+token) ─────────
  if (req.method === 'POST' && req.url === '/config') {
    const body = await readBody(req)
    if (!body) return json(res, 400, { error: 'Bad request' })
    const cfg = readConfig()
    if (typeof body.password === 'string') cfg.password = body.password
    if (typeof body.server   === 'string') cfg.server   = body.server
    if (typeof body.token    === 'string') cfg.token    = body.token
    try {
      writeConfig(cfg)
      return json(res, 200, { ok: true })
    } catch (e) {
      console.error('Failed to write config:', e.message)
      return json(res, 500, { ok: false, error: 'write failed' })
    }
  }

  // ── Import config templates ───────────────────────────────────
  // GET    /import/configs        → { configs: ["name", ...] }
  // POST   /import/configs        → body { name, config } writes a template
  // GET    /import/configs/<name> → { name, config }
  // DELETE /import/configs/<name> → removes the template
  if (req.method === 'GET' && req.url === '/import/configs') {
    return json(res, 200, { configs: listImportConfigs() })
  }
  if (req.method === 'POST' && req.url === '/import/configs') {
    const body = await readBody(req)
    if (!body || !body.name || typeof body.config !== 'object') {
      return json(res, 400, { error: 'name and config required' })
    }
    const name = safeName(body.name)
    if (!name) return json(res, 400, { error: 'invalid name' })
    // Coerce every value to a string so the flat-YAML dumper is safe.
    const cfg = {}
    for (const [k, v] of Object.entries(body.config)) cfg[k] = String(v)
    try {
      writeImportConfig(name, cfg)
      return json(res, 200, { ok: true, name })
    } catch (e) {
      console.error('Failed to write import config:', e.message)
      return json(res, 500, { ok: false, error: 'write failed' })
    }
  }
  if (req.url.startsWith('/import/configs/')) {
    const name = safeName(decodeURIComponent(req.url.slice('/import/configs/'.length)))
    if (!name) return json(res, 400, { error: 'invalid name' })
    if (req.method === 'GET') {
      try { return json(res, 200, { name, config: readImportConfig(name) }) }
      catch { return json(res, 404, { error: 'not found' }) }
    }
    if (req.method === 'DELETE') {
      try { fs.unlinkSync(importPath(name)); return json(res, 200, { ok: true }) }
      catch { return json(res, 404, { error: 'not found' }) }
    }
  }

  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200)
    res.end('ok')
    return
  }

  res.writeHead(404)
  res.end()
}).listen(3001, () => {
  console.log('[logger] Listening on :3001 — logs:', LOG_FILE, '— config:', CONFIG_FILE)
})
