import { useContext } from 'react';
import { AuthContext } from '../context/authStore';

export type {
  AuthContextValue,
  AuthResult,
  AuthStatus,
  AuthUser,
  LoginInput,
  RegisterInput,
} from '../context/authStore';

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return context;
}
