import axios from 'axios'

// Import config templates live server-side in /config/import/<name>.yaml,
// served by the logger-service and reached through nginx at /api/import.
// The mapping is stored flat (string values); the column→role list is a
// comma-joined string under `roles`.

export const listImportConfigs = () =>
  axios.get('/api/import/configs', { timeout: 8000 }).then(r => r.data.configs || [])

export const getImportConfig = (name) =>
  axios.get(`/api/import/configs/${encodeURIComponent(name)}`, { timeout: 8000 }).then(r => r.data.config || {})

export const saveImportConfig = (name, config) =>
  axios.post('/api/import/configs', { name, config }, { timeout: 8000 }).then(r => r.data)

export const deleteImportConfig = (name) =>
  axios.delete(`/api/import/configs/${encodeURIComponent(name)}`, { timeout: 8000 }).then(r => r.data)
