import { createContext, useContext } from 'react';
import type { EncryptedPrivateKeyBackup } from '../services/reportCrypto';

export interface KeyVaultContextValue {
  backup: EncryptedPrivateKeyBackup | null;
  unlockedPrivateKey: CryptoKey | null;
  isUnlocked: boolean;
  publicKeyPem: string | null;
  fingerprint: string | null;
  generateAndLockKeys: (
    passphrase: string,
    signMessage?: (msg: string) => Promise<string>,
    walletAddress?: string | null,
  ) => Promise<EncryptedPrivateKeyBackup>;
  unlockKeys: (passphrase: string) => Promise<CryptoKey>;
  lockKeys: () => void;
  importBackup: (backup: EncryptedPrivateKeyBackup, passphrase: string) => Promise<void>;
}

export const KeyVaultContext = createContext<KeyVaultContextValue | undefined>(undefined);

export function useKeyVault(): KeyVaultContextValue {
  const ctx = useContext(KeyVaultContext);
  if (!ctx) {
    throw new Error('useKeyVault must be used inside KeyVaultProvider');
  }
  return ctx;
}
