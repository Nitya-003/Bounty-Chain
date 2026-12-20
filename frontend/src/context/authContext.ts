import { createContext, useContext } from 'react';
import type { NotificationPreferences, SecuritySettings, UserAccount, UserRole } from '../types';

export interface RegisterInput {
  role: UserRole;
  handle: string;
  email: string;
  password?: string;
  organizationName?: string;
  walletAddress?: string;
  bio: string;
  specialties: string[];
}

export interface AuthContextValue {
  user: UserAccount | null;
  isAuthenticated: boolean;
  authMode: 'backend' | 'siwe-wallet' | 'dev-local';
  login: (params: {
    emailOrHandle: string;
    password?: string;
    role: UserRole;
    walletAddress?: string;
  }) => Promise<void>;
  loginWithWallet: (params: {
    walletAddress: string;
    chainId: number;
    role: UserRole;
    handle?: string;
    signMessage: (msg: string) => Promise<string>;
  }) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => void;
  updateProfile: (
    updates: Partial<
      Pick<UserAccount, 'handle' | 'bio' | 'organizationName' | 'specialties' | 'walletAddress'>
    >,
  ) => void;
  updateNotifications: (prefs: NotificationPreferences) => void;
  updateSecurity: (security: SecuritySettings) => void;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
