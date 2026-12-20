import { createContext, useContext } from 'react'

export type SignInError = { failed: boolean; dismiss: () => void }

export const SignInErrorContext = createContext<SignInError>({
  failed: false,
  dismiss: () => {},
})

export const useSignInError = () => useContext(SignInErrorContext)
