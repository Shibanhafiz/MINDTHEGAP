import { createContext } from 'react';
import { ApiError } from '../lib/api';

export interface AuthUser {
  id: string;
  email: string;
  full_name?: string;
  role?: string;
}

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'error';

export interface RegisterInput {
  full_name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthResult {
  ok: boolean;
  error?: string;
}

export interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  error: string | null;
  refresh: () => Promise<void>;
  register: (input: RegisterInput) => Promise<AuthResult>;
  login: (input: LoginInput) => Promise<AuthResult>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

let sessionInitialized = false;

export function isSessionInitialized(): boolean {
  return sessionInitialized;
}

export function markSessionInitialized(): void {
  sessionInitialized = true;
}

export function resetAuthInitialization(): void {
  sessionInitialized = false;
}

export function describeError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}
