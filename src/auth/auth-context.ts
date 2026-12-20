import { createContext, useContext } from 'react'
import type { User } from '@supabase/supabase-js'

export type AuthState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; user: User }

export const AuthContext = createContext<AuthState>({ status: 'loading' })

export const useAuth = () => useContext(AuthContext)
