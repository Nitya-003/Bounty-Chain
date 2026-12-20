import { ReactNode, useCallback, useEffect, useState } from 'react';
import { api, getStoredTokens, setStoredTokens } from '../services/api';
import type { NotificationPreferences, SecuritySettings, UserAccount, UserRole } from '../types';
import { AuthContext, RegisterInput } from './authContext';

const STORAGE_KEY = 'bountychain_auth_session_v1';

const defaultNotifications: NotificationPreferences = {
  newBounties: true,
  submissionUpdates: true,
  payoutAlerts: true,
  securityAdvisories: true,
};

const defaultSecurity: SecuritySettings = {
  requireWalletSignature: true,
  twoFactorEnabled: false,
  pgpFingerprint: '',
};

function loadInitialUser(): UserAccount | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as UserAccount;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserAccount | null>(loadInitialUser);
  const [authMode, setAuthMode] = useState<'backend' | 'siwe-wallet' | 'dev-local'>(() =>
    getStoredTokens() ? 'backend' : 'dev-local',
  );

  useEffect(() => {
    try {
      if (user) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore
    }
  }, [user]);

  useEffect(() => {
    const handleInvalidated = () => {
      setStoredTokens(null);
      setUser(null);
    };
    window.addEventListener('bountychain:auth-invalidated', handleInvalidated);

    if (getStoredTokens()?.accessToken) {
      api
        .getCurrentProfile()
        .then((profile) => {
          setUser((prev) =>
            prev
              ? {
                  ...prev,
                  id: profile.id ?? prev.id,
                  handle: profile.handle,
                  role: profile.role,
                  walletAddress: profile.walletAddress ?? prev.walletAddress,
                }
              : prev,
          );
        })
        .catch(() => {
          // Handled via auth-invalidated if refresh fails; preserve offline dev fallback in DEV
          if (!import.meta.env.DEV) {
            handleInvalidated();
          }
        });
    }

    return () => {
      window.removeEventListener('bountychain:auth-invalidated', handleInvalidated);
    };
  }, []);

  const login = useCallback(
    async ({
      emailOrHandle,
      password,
      role,
      walletAddress,
    }: {
      emailOrHandle: string;
      password?: string;
      role: UserRole;
      walletAddress?: string;
    }) => {
      if (password && emailOrHandle.includes('@')) {
        try {
          const session = await api.login({ email: emailOrHandle, password });
          setStoredTokens({
            accessToken: session.accessToken,
            refreshToken: session.refreshToken,
          });
          setAuthMode('backend');
          setUser({
            id: session.user.id,
            role: session.user.role,
            handle: session.user.handle,
            email: session.user.email ?? emailOrHandle,
            walletAddress: session.user.walletAddress ?? walletAddress,
            bio: 'Authenticated BountyChain account.',
            specialties: ['Smart Contracts'],
            verified: true,
            joinedAt: new Date().toISOString(),
            notifications: defaultNotifications,
            security: defaultSecurity,
          });
          return;
        } catch (err) {
          if (!import.meta.env.DEV) throw err;
        }
      }

      if (!import.meta.env.DEV) {
        throw new Error('Password login or SIWE wallet signature is required.');
      }

      const cleanHandle = emailOrHandle.includes('@') ? emailOrHandle.split('@')[0] : emailOrHandle;

      setAuthMode('dev-local');
      setUser({
        id: `usr-${Date.now()}`,
        role,
        handle: cleanHandle || (role === 'organization' ? 'Aegis Protocol' : '0xSpecter'),
        email: emailOrHandle.includes('@') ? emailOrHandle : `${cleanHandle}@bountychain.sec`,
        organizationName: role === 'organization' ? cleanHandle || 'Aegis Protocol' : undefined,
        walletAddress,
        bio:
          role === 'organization'
            ? 'Decentralized security program sponsor securing Web3 infrastructure.'
            : 'Independent smart contract & protocol security researcher.',
        specialties:
          role === 'organization'
            ? ['Smart Contracts', 'DeFi / Protocol']
            : ['Solidity Auditing', 'ZK Circuits', 'API Security'],
        verified: Boolean(walletAddress),
        joinedAt: new Date().toISOString(),
        notifications: defaultNotifications,
        security: defaultSecurity,
      });
    },
    [],
  );

  const loginWithWallet = useCallback(
    async ({
      walletAddress,
      chainId,
      role,
      handle,
      signMessage,
    }: {
      walletAddress: string;
      chainId: number;
      role: UserRole;
      handle?: string;
      signMessage: (msg: string) => Promise<string>;
    }) => {
      const domain = window.location.host || 'localhost:5173';
      const normalizedRole = role === 'organization' ? 'organization' : 'researcher';

      try {
        const challenge = await api.requestWalletChallenge({
          walletAddress,
          role: normalizedRole,
          chainId,
          domain,
        });
        const signature = await signMessage(challenge.message);
        const session = await api.verifyWalletSignature({
          walletAddress,
          signature,
          message: challenge.message,
          handle,
          role: normalizedRole,
        });

        setStoredTokens({
          accessToken: session.accessToken,
          refreshToken: session.refreshToken,
        });
        setAuthMode('siwe-wallet');
        setUser({
          id: session.user.id,
          role: session.user.role,
          handle: session.user.handle,
          email: session.user.email ?? `${session.user.handle}@wallet.bountychain`,
          walletAddress: session.user.walletAddress ?? walletAddress,
          bio: 'Authenticated via SIWE wallet signature.',
          specialties: ['Smart Contracts'],
          verified: true,
          joinedAt: new Date().toISOString(),
          notifications: defaultNotifications,
          security: defaultSecurity,
        });
      } catch (err) {
        // If backend/MongoDB is offline in local dev, still require real MetaMask SIWE signature!
        if (!import.meta.env.DEV) throw err;

        const errMsg = err instanceof Error ? err.message : '';
        if (errMsg.toLowerCase().includes('rejected')) {
          throw err;
        }

        const nonce = Array.from(crypto.getRandomValues(new Uint8Array(8)))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        const localSiwe = [
          `${domain} wants you to sign in with your Ethereum account:`,
          walletAddress.toLowerCase(),
          '',
          'Sign in to BountyChain (Local Wallet Session).',
          '',
          `URI: http://${domain}`,
          'Version: 1',
          `Chain ID: ${chainId}`,
          `Nonce: ${nonce}`,
          `Issued At: ${new Date().toISOString()}`,
        ].join('\n');

        await signMessage(localSiwe);
        setAuthMode('siwe-wallet');
        setUser({
          id: `wallet-${walletAddress.toLowerCase()}`,
          role: normalizedRole,
          handle: handle?.trim() || `hunter_${walletAddress.slice(2, 8)}`,
          email: `${walletAddress.slice(2, 8)}@wallet.local`,
          organizationName:
            normalizedRole === 'organization' ? handle || 'Web3 Sponsor' : undefined,
          walletAddress,
          bio: 'Signed in with MetaMask SIWE signature.',
          specialties: ['Smart Contracts'],
          verified: true,
          joinedAt: new Date().toISOString(),
          notifications: defaultNotifications,
          security: defaultSecurity,
        });
      }
    },
    [],
  );

  const register = useCallback(async (input: RegisterInput) => {
    const normalizedRole = input.role === 'organization' ? 'organization' : 'researcher';

    if (input.password) {
      try {
        const session = await api.register({
          email: input.email,
          password: input.password,
          handle: input.handle,
          role: normalizedRole,
          walletAddress: input.walletAddress,
          organizationName: input.organizationName,
          bio: input.bio,
          specialties: input.specialties,
        });

        setStoredTokens({
          accessToken: session.accessToken,
          refreshToken: session.refreshToken,
        });
        setAuthMode('backend');
        setUser({
          id: session.user.id,
          role: session.user.role,
          handle: session.user.handle,
          email: session.user.email ?? input.email,
          organizationName: normalizedRole === 'organization' ? input.organizationName : undefined,
          walletAddress: session.user.walletAddress ?? input.walletAddress,
          bio: input.bio,
          specialties: input.specialties,
          verified: Boolean(input.walletAddress),
          joinedAt: new Date().toISOString(),
          notifications: defaultNotifications,
          security: defaultSecurity,
        });
        return;
      } catch (err) {
        if (!import.meta.env.DEV) throw err;
      }
    }

    if (!import.meta.env.DEV) {
      throw new Error('Backend registration failed.');
    }

    setAuthMode('dev-local');
    setUser({
      id: `usr-${Date.now()}`,
      role: normalizedRole,
      handle: input.handle,
      email: input.email,
      organizationName: normalizedRole === 'organization' ? input.organizationName : undefined,
      walletAddress: input.walletAddress,
      bio: input.bio,
      specialties: input.specialties,
      verified: Boolean(input.walletAddress),
      joinedAt: new Date().toISOString(),
      notifications: defaultNotifications,
      security: defaultSecurity,
    });
  }, []);

  const logout = useCallback(() => {
    const tokens = getStoredTokens();
    if (tokens?.refreshToken) {
      void api.logout(tokens.refreshToken).catch(() => {});
    }
    setStoredTokens(null);
    setUser(null);
  }, []);

  const updateProfile = useCallback(
    (
      updates: Partial<
        Pick<UserAccount, 'handle' | 'bio' | 'organizationName' | 'specialties' | 'walletAddress'>
      >,
    ) => {
      setUser((prev) => (prev ? { ...prev, ...updates } : prev));
      if (getStoredTokens()?.accessToken) {
        void api
          .updateProfile({
            handle: updates.handle,
            bio: updates.bio,
            specialties: updates.specialties,
          })
          .catch(() => {});
      }
    },
    [],
  );

  const updateNotifications = useCallback((notifications: NotificationPreferences) => {
    setUser((prev) => (prev ? { ...prev, notifications } : prev));
  }, []);

  const updateSecurity = useCallback((security: SecuritySettings) => {
    setUser((prev) => (prev ? { ...prev, security } : prev));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        authMode,
        login,
        loginWithWallet,
        register,
        logout,
        updateProfile,
        updateNotifications,
        updateSecurity,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
