import { ReactNode, useCallback, useEffect, useState } from 'react';
import { api, getStoredTokens } from '../services/api';
import {
  EncryptedPrivateKeyBackup,
  generateEncryptedKeyBackup,
  unlockPrivateKeyFromBackup,
} from '../services/reportCrypto';
import { useAuth } from './authContext';
import { KeyVaultContext } from './keyVaultContext';

const KEY_BACKUP_STORAGE_PREFIX = 'bountychain_encrypted_key_backup_v1';

function storageKeyForUser(userId?: string): string {
  return userId ? `${KEY_BACKUP_STORAGE_PREFIX}_${userId}` : KEY_BACKUP_STORAGE_PREFIX;
}

function loadStoredBackup(storageKey: string): EncryptedPrivateKeyBackup | null {
  try {
    const raw =
      window.localStorage.getItem(storageKey) ??
      window.localStorage.getItem(KEY_BACKUP_STORAGE_PREFIX);
    return raw ? (JSON.parse(raw) as EncryptedPrivateKeyBackup) : null;
  } catch {
    return null;
  }
}

export function KeyVaultProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const activeStorageKey = storageKeyForUser(user?.id);
  const [backup, setBackup] = useState<EncryptedPrivateKeyBackup | null>(() =>
    loadStoredBackup(activeStorageKey),
  );
  const [unlockedPrivateKey, setUnlockedPrivateKey] = useState<CryptoKey | null>(null);

  useEffect(() => {
    setBackup(loadStoredBackup(activeStorageKey));
    if (!isAuthenticated) {
      setUnlockedPrivateKey(null);
    }
  }, [activeStorageKey, isAuthenticated]);

  useEffect(() => {
    try {
      if (backup) {
        window.localStorage.setItem(activeStorageKey, JSON.stringify(backup));
      } else {
        window.localStorage.removeItem(activeStorageKey);
      }
    } catch {
      // Ignore storage quota issues
    }
  }, [backup, activeStorageKey]);

  const registerPublicKeyWithBackend = useCallback(
    async (
      publicKeyPem: string,
      fingerprint: string,
      signMessage?: (msg: string) => Promise<string>,
      walletAddress?: string | null,
    ) => {
      if (!getStoredTokens()?.accessToken) return;

      let walletSignature: string | undefined;
      if (signMessage && walletAddress) {
        const msg = `Bind BountyChain RSA-OAEP Public Key\nFingerprint: ${fingerprint}\nWallet: ${walletAddress.toLowerCase()}`;
        walletSignature = await signMessage(msg);
      }

      await api.registerPublicKey({
        publicKeyPem,
        walletSignature,
        walletAddress: walletAddress ?? undefined,
      });
    },
    [],
  );

  const generateAndLockKeys = useCallback(
    async (
      passphrase: string,
      signMessage?: (msg: string) => Promise<string>,
      walletAddress?: string | null,
    ): Promise<EncryptedPrivateKeyBackup> => {
      const generated = await generateEncryptedKeyBackup(passphrase);
      await registerPublicKeyWithBackend(
        generated.backup.publicKeyPem,
        generated.backup.fingerprint,
        signMessage,
        walletAddress,
      );
      setBackup(generated.backup);
      setUnlockedPrivateKey(generated.privateKey);

      return generated.backup;
    },
    [registerPublicKeyWithBackend],
  );

  const unlockKeys = useCallback(
    async (passphrase: string): Promise<CryptoKey> => {
      if (!backup) {
        throw new Error('No encrypted keypair found. Generate an encryption keypair first.');
      }
      const key = await unlockPrivateKeyFromBackup(backup, passphrase);
      setUnlockedPrivateKey(key);
      return key;
    },
    [backup],
  );

  const lockKeys = useCallback(() => {
    setUnlockedPrivateKey(null);
  }, []);

  const importBackup = useCallback(
    async (imported: EncryptedPrivateKeyBackup, passphrase: string) => {
      const key = await unlockPrivateKeyFromBackup(imported, passphrase);
      setBackup(imported);
      setUnlockedPrivateKey(key);
    },
    [],
  );

  return (
    <KeyVaultContext.Provider
      value={{
        backup,
        unlockedPrivateKey,
        isUnlocked: Boolean(unlockedPrivateKey),
        publicKeyPem: backup?.publicKeyPem ?? null,
        fingerprint: backup?.fingerprint ?? null,
        generateAndLockKeys,
        unlockKeys,
        lockKeys,
        importBackup,
      }}
    >
      {children}
    </KeyVaultContext.Provider>
  );
}
