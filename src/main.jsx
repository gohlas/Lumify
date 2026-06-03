import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import './store/theme'  // side-effect: applies saved theme before first paint
import { useI18nStore } from './store/i18n'

useI18nStore.getState().init()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
