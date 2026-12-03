import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { get, post, tokenStore, type Me, type Role } from './api'

interface AuthState {
  user: Me | null
  ready: boolean
  login: (email: string, password: string) => Promise<Me>
  register: (b: { fullName: string; email: string; password: string; phone?: string; birthDate?: string; gender?: string }) => Promise<Me>
  logout: () => void
}

const Ctx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!tokenStore.get()) { setReady(true); return }
    get<Me>('/auth/me').then(setUser).catch(() => tokenStore.set(null)).finally(() => setReady(true))
    const onLogout = () => setUser(null)
    window.addEventListener('emhana:logout', onLogout)
    return () => window.removeEventListener('emhana:logout', onLogout)
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const r = await post<{ token: string; user: Me }>('/auth/login', { email, password })
    tokenStore.set(r.token); setUser(r.user); return r.user
  }, [])
  const register = useCallback(async (b: Parameters<AuthState['register']>[0]) => {
    const r = await post<{ token: string; user: Me }>('/auth/register', b)
    tokenStore.set(r.token); setUser(r.user); return r.user
  }, [])
  const logout = useCallback(() => { tokenStore.set(null); setUser(null) }, [])

  return <Ctx.Provider value={{ user, ready, login, register, logout }}>{children}</Ctx.Provider>
}

export function useAuth() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth must be used inside AuthProvider')
  return v
}

export const homeFor = (role: Role) => (role === 'DOCTOR' ? '/doctor' : role === 'ADMIN' ? '/admin' : role === 'LAB' ? '/lab' : '/patient')
export const ROLE_NAME: Record<Role, string> = { PATIENT: 'Пациент', DOCTOR: 'Дәрігер', ADMIN: 'Әкімші', LAB: 'Зертхана' }
