import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import './components/modern-settings.css'
import { NotificationProvider } from './context/NotificationContext'
import ToastContainer from './components/ToastContainer'
import AlertContainer from './components/AlertContainer'
import AppErrorBoundary from './components/AppErrorBoundary'

if ('serviceWorker' in navigator && window.location.hostname === 'gefi-gestor-financiero.github.io') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).then((registration) => registration.update()).catch(() => undefined)
  })
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <NotificationProvider>
      <AppErrorBoundary><App /></AppErrorBoundary>
      <ToastContainer />
      <AlertContainer />
    </NotificationProvider>
  </React.StrictMode>,
)
