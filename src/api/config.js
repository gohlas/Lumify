import axios from 'axios'

// Login config lives server-side in /config/lumify-config.yaml, served by the
// logger-service and reached through nginx at /api/config.

export const getConfigStatus = () =>
  axios.get('/api/config', { timeout: 8000 }).then(r => r.data)

export const verifyPassword = (password) =>
  axios.post('/api/config/verify', { password }, { timeout: 8000 }).then(r => r.data)

export const saveConfig = (data) =>
  axios.post('/api/config', data, { timeout: 8000 }).then(r => r.data)

// Drops `server` and `token` from the config file. Used by "change server".
export const clearServerConfig = () =>
  axios.post('/api/config/clear-server', {}, { timeout: 8000 }).then(r => r.data)
