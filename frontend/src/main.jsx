import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'

import './index.css'
import App from './App.jsx'
import { MotionProvider } from './components/motion/MotionProvider'
import { AuthProvider } from './context/AuthProvider'
import { NotificationProvider } from './context/NotificationProvider'
import { LocaleProvider } from './i18n/LocaleProvider'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <MotionProvider>
        <AuthProvider>
          <LocaleProvider>
            <NotificationProvider>
              <App />
            </NotificationProvider>
          </LocaleProvider>
        </AuthProvider>
      </MotionProvider>
    </BrowserRouter>
  </StrictMode>,
)
