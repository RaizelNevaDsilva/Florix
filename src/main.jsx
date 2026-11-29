import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import Login from './pages/Login.jsx'
import { AuthProvider, useAuth } from './auth.jsx'
import { FlorixProvider } from './store.jsx'
import { configured } from './firebase'
import './styles.css'

function Gate() {
  const { user, loading } = useAuth()
  if (!configured) return <FlorixProvider><App /></FlorixProvider> // demo mode, no login
  if (loading) return <div className="auth"><p className="empty">Loading…</p></div>
  if (!user) return <Login />
  // key resets all data state when a different user logs in
  return <FlorixProvider key={user.uid} uid={user.uid}><App /></FlorixProvider>
}

createRoot(document.getElementById('root')).render(<AuthProvider><Gate /></AuthProvider>)