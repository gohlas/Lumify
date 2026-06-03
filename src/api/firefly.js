import axios from 'axios'
import { useAuthStore } from '../store'
import { logError } from '../utils/logger'

function client() {
  const { token, fireflyUrl } = useAuthStore.getState()
  const instance = axios.create({
    // /ff/ is proxied by nginx to the user's Firefly server — avoids CORS. The
    // X-Firefly-URL header tells nginx which upstream to use, so a server
    // configured via the web setup works without restarting the container.
    // downloadAttachmentUrl / getExportUrl still use the direct fireflyUrl
    // because those are browser navigations, not XHR, so CORS doesn't apply.
    baseURL: '/ff/api/v1',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(fireflyUrl ? { 'X-Firefly-URL': fireflyUrl } : {}),
    },
  })
  instance.interceptors.response.use(
    res => res,
    err => { logError('api', err); return Promise.reject(err) }
  )
  return instance
}

const unwrap = (res) => res.data

// ════════════════════════════════════════════════════════════════
// ABOUT / SYSTEM
// ════════════════════════════════════════════════════════════════
export const getAbout     = ()      => client().get('/about').then(unwrap)
export const getAboutUser = ()      => client().get('/about/user').then(unwrap)
export const testConnection = ()    => client().get('/about').then(unwrap)

// ════════════════════════════════════════════════════════════════
// SUMMARY
// ════════════════════════════════════════════════════════════════
export const getSummary = (start, end) =>
  client().get('/summary/basic', { params: { start, end } }).then(unwrap)

// ════════════════════════════════════════════════════════════════
// ACCOUNTS
// ════════════════════════════════════════════════════════════════
export const getAccounts      = (type = 'asset', page = 1) =>
  client().get('/accounts', { params: { type, page, limit: 50 } }).then(unwrap)
export const getAccount       = (id)       => client().get(`/accounts/${id}`).then(unwrap)
export const createAccount    = (data)     => client().post('/accounts', data).then(unwrap)
export const updateAccount    = (id, data) => client().put(`/accounts/${id}`, data).then(unwrap)
export const deleteAccount    = (id)       => client().delete(`/accounts/${id}`)
export const getAccountTx     = (id, params = {}) =>
  client().get(`/accounts/${id}/transactions`, { params: { limit: 25, ...params } }).then(unwrap)
export const getAccountAttach = (id) => client().get(`/accounts/${id}/attachments`).then(unwrap)
export const getAccountPiggy  = (id) => client().get(`/accounts/${id}/piggy-banks`).then(unwrap)

// ════════════════════════════════════════════════════════════════
// TRANSACTIONS
// ════════════════════════════════════════════════════════════════
export const getTransactions   = (params = {}) =>
  client().get('/transactions', { params: { limit: 25, ...params } }).then(unwrap)
export const getTransaction    = (id)       => client().get(`/transactions/${id}`).then(unwrap)
export const createTransaction = (data)     => client().post('/transactions', data).then(unwrap)
export const updateTransaction = (id, data) => client().put(`/transactions/${id}`, data).then(unwrap)
export const deleteTransaction = (id)       => client().delete(`/transactions/${id}`)
export const getTransactionAttach = (id)    => client().get(`/transactions/${id}/attachments`).then(unwrap)

// ════════════════════════════════════════════════════════════════
// BUDGETS
// ════════════════════════════════════════════════════════════════
export const getBudgets       = (start, end) =>
  client().get('/budgets', { params: { start, end, limit: 50 } }).then(unwrap)
export const getBudget        = (id)            => client().get(`/budgets/${id}`).then(unwrap)
export const createBudget     = (data)          => client().post('/budgets', data).then(unwrap)
export const updateBudget     = (id, data)      => client().put(`/budgets/${id}`, data).then(unwrap)
export const deleteBudget     = (id)            => client().delete(`/budgets/${id}`)
export const getBudgetLimits  = (id, start, end) =>
  client().get(`/budgets/${id}/limits`, { params: { start, end } }).then(unwrap)
export const createBudgetLimit = (budgetId, data)          => client().post(`/budgets/${budgetId}/limits`, data).then(unwrap)
export const updateBudgetLimit = (budgetId, limitId, data) => client().put(`/budgets/${budgetId}/limits/${limitId}`, data).then(unwrap)
export const deleteBudgetLimit = (budgetId, limitId)       => client().delete(`/budgets/${budgetId}/limits/${limitId}`)
export const getBudgetTransactions = (id, params = {}) =>
  client().get(`/budgets/${id}/transactions`, { params }).then(unwrap)

// ════════════════════════════════════════════════════════════════
// CATEGORIES
// ════════════════════════════════════════════════════════════════
export const getCategories       = ()           => client().get('/categories', { params: { limit: 100 } }).then(unwrap)
export const getCategory         = (id)         => client().get(`/categories/${id}`).then(unwrap)
export const createCategory      = (data)       => client().post('/categories', data).then(unwrap)
export const updateCategory      = (id, data)   => client().put(`/categories/${id}`, data).then(unwrap)
export const deleteCategory      = (id)         => client().delete(`/categories/${id}`)
export const getCategoryTransactions = (id, start, end) =>
  client().get(`/categories/${id}/transactions`, { params: { start, end, limit: 50 } }).then(unwrap)

// ════════════════════════════════════════════════════════════════
// BILLS
// ════════════════════════════════════════════════════════════════
export const getBills       = (params = {}) => client().get('/bills', { params: { limit: 50, ...params } }).then(unwrap)
export const getBill        = (id)          => client().get(`/bills/${id}`).then(unwrap)
export const createBill     = (data)        => client().post('/bills', data).then(unwrap)
export const updateBill     = (id, data)    => client().put(`/bills/${id}`, data).then(unwrap)
export const deleteBill     = (id)          => client().delete(`/bills/${id}`)
export const getBillTx      = (id, start, end) =>
  client().get(`/bills/${id}/transactions`, { params: { start, end, limit: 25 } }).then(unwrap)
export const getBillAttach  = (id) => client().get(`/bills/${id}/attachments`).then(unwrap)
export const getBillRules   = (id) => client().get(`/bills/${id}/rules`).then(unwrap)

// ════════════════════════════════════════════════════════════════
// PIGGY BANKS
// ════════════════════════════════════════════════════════════════
export const getPiggyBanks    = ()          => client().get('/piggy-banks', { params: { limit: 50 } }).then(unwrap)
export const getPiggyBank     = (id)        => client().get(`/piggy-banks/${id}`).then(unwrap)
export const createPiggyBank  = (data)      => client().post('/piggy-banks', data).then(unwrap)
export const updatePiggyBank  = (id, data)  => client().put(`/piggy-banks/${id}`, data).then(unwrap)
export const deletePiggyBank  = (id)        => client().delete(`/piggy-banks/${id}`)
export const getPiggyBankEvents = (id)      => client().get(`/piggy-banks/${id}/events`).then(unwrap)
// Add/remove money via a transaction
export const addMoneyPiggy    = (data)      => client().post('/transactions', data).then(unwrap)

// ════════════════════════════════════════════════════════════════
// RULES & RULE GROUPS
// ════════════════════════════════════════════════════════════════
export const getRuleGroups    = ()          => client().get('/rule-groups', { params: { limit: 50 } }).then(unwrap)
export const getRuleGroup     = (id)        => client().get(`/rule-groups/${id}`).then(unwrap)
export const createRuleGroup  = (data)      => client().post('/rule-groups', data).then(unwrap)
export const updateRuleGroup  = (id, data)  => client().put(`/rule-groups/${id}`, data).then(unwrap)
export const deleteRuleGroup  = (id)        => client().delete(`/rule-groups/${id}`)
export const getRuleGroupRules = (id)       => client().get(`/rule-groups/${id}/rules`).then(unwrap)
export const testRuleGroup    = (id, params) => client().post(`/rule-groups/${id}/test`, null, { params }).then(unwrap)
export const fireRuleGroup    = (id, params) => client().post(`/rule-groups/${id}/trigger`, null, { params }).then(unwrap)

export const getRules         = ()          => client().get('/rules', { params: { limit: 50 } }).then(unwrap)
export const getRule          = (id)        => client().get(`/rules/${id}`).then(unwrap)
export const createRule       = (data)      => client().post('/rules', data).then(unwrap)
export const updateRule       = (id, data)  => client().put(`/rules/${id}`, data).then(unwrap)
export const deleteRule       = (id)        => client().delete(`/rules/${id}`)
export const testRule         = (id, params) => client().get(`/rules/${id}/test`, { params }).then(unwrap)
export const fireRule         = (id, params) => client().post(`/rules/${id}/trigger`, null, { params }).then(unwrap)

// ════════════════════════════════════════════════════════════════
// RECURRENCES
// ════════════════════════════════════════════════════════════════
export const getRecurrences   = ()          => client().get('/recurrences', { params: { limit: 50 } }).then(unwrap)
export const getRecurrence    = (id)        => client().get(`/recurrences/${id}`).then(unwrap)
export const createRecurrence = (data)      => client().post('/recurrences', data).then(unwrap)
export const updateRecurrence = (id, data)  => client().put(`/recurrences/${id}`, data).then(unwrap)
export const deleteRecurrence = (id)        => client().delete(`/recurrences/${id}`)
export const getRecurrenceTx  = (id)        => client().get(`/recurrences/${id}/transactions`).then(unwrap)

// ════════════════════════════════════════════════════════════════
// ATTACHMENTS
// ════════════════════════════════════════════════════════════════
export const getAttachments   = ()          => client().get('/attachments', { params: { limit: 50 } }).then(unwrap)
export const getAttachment    = (id)        => client().get(`/attachments/${id}`).then(unwrap)
export const createAttachment = (data)      => client().post('/attachments', data).then(unwrap)
export const updateAttachment = (id, data)  => client().put(`/attachments/${id}`, data).then(unwrap)
export const deleteAttachment = (id)        => client().delete(`/attachments/${id}`)
export const uploadAttachment = (id, file)  => {
  const form = new FormData()
  form.append('file', file)
  return client().post(`/attachments/${id}/upload`, form, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }).then(unwrap)
}
export const downloadAttachmentUrl = (id) => {
  const { token } = useAuthStore.getState()
  return `/ff/api/v1/attachments/${id}/download?token=${token}`
}

// ════════════════════════════════════════════════════════════════
// WEBHOOKS
// ════════════════════════════════════════════════════════════════
export const getWebhooks      = ()          => client().get('/webhooks', { params: { limit: 50 } }).then(unwrap)
export const getWebhook       = (id)        => client().get(`/webhooks/${id}`).then(unwrap)
export const createWebhook    = (data)      => client().post('/webhooks', data).then(unwrap)
export const updateWebhook    = (id, data)  => client().put(`/webhooks/${id}`, data).then(unwrap)
export const deleteWebhook    = (id)        => client().delete(`/webhooks/${id}`)
export const triggerWebhook   = (id)        => client().post(`/webhooks/${id}/trigger`).then(unwrap)
export const getWebhookMessages = (id)      => client().get(`/webhooks/${id}/messages`).then(unwrap)
export const deleteWebhookMsg = (webhookId, msgId) =>
  client().delete(`/webhooks/${webhookId}/messages/${msgId}`)

// ════════════════════════════════════════════════════════════════
// CURRENCIES
// ════════════════════════════════════════════════════════════════
export const getCurrencies     = ()         => client().get('/currencies', { params: { limit: 100 } }).then(unwrap)
export const getCurrency       = (code)     => client().get(`/currencies/${code}`).then(unwrap)
export const createCurrency    = (data)     => client().post('/currencies', data).then(unwrap)
export const updateCurrency    = (code, data) => client().put(`/currencies/${code}`, data).then(unwrap)
export const deleteCurrency    = (code)     => client().delete(`/currencies/${code}`)
export const enableCurrency    = (code)     => client().post(`/currencies/${code}/enable`).then(unwrap)
export const disableCurrency   = (code)     => client().post(`/currencies/${code}/disable`).then(unwrap)
export const setDefaultCurrency = (code)    => client().post(`/currencies/${code}/default`).then(unwrap)

// ════════════════════════════════════════════════════════════════
// CONFIGURATION
// ════════════════════════════════════════════════════════════════
export const getConfiguration  = ()        => client().get('/configuration').then(unwrap)
export const updateConfiguration = (name, value) =>
  client().put(`/configuration/${name}`, { value }).then(unwrap)
export const triggerCron = (token)         => client().get(`/cron/${token}`).then(unwrap)

// ════════════════════════════════════════════════════════════════
// TAGS
// ════════════════════════════════════════════════════════════════
export const getTags    = ()          => client().get('/tags', { params: { limit: 100 } }).then(unwrap)
export const getTag     = (id)        => client().get(`/tags/${id}`).then(unwrap)
export const createTag  = (data)      => client().post('/tags', data).then(unwrap)
export const updateTag  = (id, data)  => client().put(`/tags/${id}`, data).then(unwrap)
export const deleteTag  = (id)        => client().delete(`/tags/${id}`)
export const getTagTx   = (id, params = {}) =>
  client().get(`/tags/${id}/transactions`, { params }).then(unwrap)

// ════════════════════════════════════════════════════════════════
// INSIGHT (charts)
// ════════════════════════════════════════════════════════════════
export const getIncomeInsight      = (start, end) =>
  client().get('/insight/income/total',    { params: { start, end } }).then(unwrap)
export const getExpenseInsight     = (start, end) =>
  client().get('/insight/expense/total',   { params: { start, end } }).then(unwrap)
export const getExpenseByCategory  = (start, end) =>
  client().get('/insight/expense/category',{ params: { start, end } }).then(unwrap)
export const getIncomeByCategory   = (start, end) =>
  client().get('/insight/income/category', { params: { start, end } }).then(unwrap)
export const getExpenseByAccount   = (start, end) =>
  client().get('/insight/expense/account', { params: { start, end } }).then(unwrap)
export const getIncomeByAccount    = (start, end) =>
  client().get('/insight/income/account',  { params: { start, end } }).then(unwrap)
export const getExpenseByBudget    = (start, end) =>
  client().get('/insight/expense/budget',  { params: { start, end } }).then(unwrap)
export const getExpenseByTag       = (start, end) =>
  client().get('/insight/expense/tag',     { params: { start, end } }).then(unwrap)
export const getNetWorthChart      = (start, end) =>
  client().get('/chart/account/overview',  { params: { start, end } }).then(unwrap)

// ════════════════════════════════════════════════════════════════
// SEARCH & AUTOCOMPLETE
// ════════════════════════════════════════════════════════════════
export const searchTransactions = (query, params = {}) =>
  client().get('/search/transactions', { params: { query, limit: 25, ...params } }).then(unwrap)
export const searchAccounts     = (query) =>
  client().get('/search/accounts',     { params: { query, limit: 25 } }).then(unwrap)
export const autocompleteAccounts = (query) =>
  client().get('/autocomplete/accounts',     { params: { query, limit: 20 } }).then(unwrap)
export const autocompleteCategories = (query) =>
  client().get('/autocomplete/categories',   { params: { query, limit: 20 } }).then(unwrap)
export const autocompleteTags = (query) =>
  client().get('/autocomplete/tags',         { params: { query, limit: 20 } }).then(unwrap)
export const autocompleteBudgets = (query) =>
  client().get('/autocomplete/budgets',      { params: { query, limit: 20 } }).then(unwrap)
export const autocompleteTransactions = (query) =>
  client().get('/autocomplete/transactions-with-id', { params: { query, limit: 20 } }).then(unwrap)
export const autocompleteBills = (query) =>
  client().get('/autocomplete/bills',        { params: { query, limit: 20 } }).then(unwrap)
export const autocompleteCurrencies = (query) =>
  client().get('/autocomplete/currencies',   { params: { query, limit: 20 } }).then(unwrap)

// ════════════════════════════════════════════════════════════════
// EXPORT
// ════════════════════════════════════════════════════════════════
export const getExportUrl = (type, params = {}) => {
  const { token } = useAuthStore.getState()
  const qs = new URLSearchParams({ ...params, token }).toString()
  return `/ff/api/v1/export/${type}?${qs}`
}
