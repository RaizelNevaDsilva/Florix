import { createContext, useContext, useEffect, useState } from 'react'
import { onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, sendPasswordResetEmail, updateProfile } from 'firebase/auth'
import { auth } from './firebase'

const Ctx = createContext({})
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(Boolean(auth))
  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, u => { setUser(u); setLoading(false) })
  }, [])

  const register = async (name, email, password) => {
    const { user } = await createUserWithEmailAndPassword(auth, email, password)
    if (name.trim()) await updateProfile(user, { displayName: name.trim() })
  }
  const login = (email, password) => signInWithEmailAndPassword(auth, email, password)
  const logout = () => signOut(auth)
  const reset = email => sendPasswordResetEmail(auth, email)

  return <Ctx.Provider value={{ user, loading, register, login, logout, reset }}>{children}</Ctx.Provider>
}