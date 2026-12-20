import {
  Bell,
  Copy,
  Download,
  KeyRound,
  Lock,
  Shield,
  Unlock,
  Upload,
  User,
  Wallet,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useRef, useState } from 'react';
import { PageTransition } from '../components/layout/PageTransition';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input, Textarea } from '../components/ui/FormControls';
import { useAuth } from '../context/authContext';
import { useData } from '../context/dataContext';
import { useKeyVault } from '../context/keyVaultContext';
import { useToast } from '../context/toastContext';
import { useWallet } from '../hooks/useWallet';
import { getChainLabel, shortenAddress } from '../services/web3';

export function ProfileSettingsPage() {
  const { user, updateProfile, updateNotifications, updateSecurity } = useAuth();
  const { transactions } = useData();
  const {
    address,
    chainId,
    balanceEth,
    connect,
    disconnect,
    switchNetwork,
    signPersonalMessage,
    isConnecting,
  } = useWallet();
  const {
    backup,
    isUnlocked,
    fingerprint,
    generateAndLockKeys,
    unlockKeys,
    lockKeys,
    importBackup,
  } = useKeyVault();
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const { addToast } = useToast();

  const [handle, setHandle] = useState(user?.handle ?? '');
  const [organizationName, setOrganizationName] = useState(user?.organizationName ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [pgpFingerprint, setPgpFingerprint] = useState(user?.security.pgpFingerprint ?? '');
  const [vaultPassphrase, setVaultPassphrase] = useState('');
  const [keyBusy, setKeyBusy] = useState(false);

  if (!user) return null;

  const handleSaveProfile = (e: FormEvent) => {
    e.preventDefault();
    if (handle.trim().length < 2) {
      addToast({ tone: 'error', title: 'Handle must be at least 2 characters' });
      return;
    }
    updateProfile({
      handle: handle.trim(),
      organizationName: user.role === 'organization' ? organizationName.trim() : undefined,
      bio: bio.trim(),
      walletAddress: address ?? user.walletAddress,
    });
    addToast({ tone: 'success', title: 'Profile updated' });
  };

  const handleCopyAddress = async () => {
    const target = address ?? user.walletAddress;
    if (!target) return;
    await navigator.clipboard.writeText(target);
    addToast({ tone: 'info', title: 'Wallet address copied' });
  };

  const toggleNotif = (key: keyof typeof user.notifications) => {
    updateNotifications({
      ...user.notifications,
      [key]: !user.notifications[key],
    });
    addToast({ tone: 'info', title: 'Notification preference updated' });
  };

  const handleSaveSecurity = (e: FormEvent) => {
    e.preventDefault();
    updateSecurity({
      ...user.security,
      pgpFingerprint: pgpFingerprint.trim(),
    });
    addToast({ tone: 'success', title: 'Security settings saved' });
  };

  const handleGenerateKeypair = async () => {
    if (vaultPassphrase.length < 8) {
      addToast({
        tone: 'error',
        title: 'Passphrase too short',
        description: 'Use at least 8 characters to encrypt your RSA-OAEP private key.',
      });
      return;
    }
    setKeyBusy(true);
    try {
      await generateAndLockKeys(
        vaultPassphrase,
        address ? signPersonalMessage : undefined,
        address,
      );
      setVaultPassphrase('');
      addToast({
        tone: 'success',
        title: 'E2EE Keypair Generated & Unlocked',
        description: 'Public key registered for authenticated report encryption.',
      });
    } catch (err) {
      addToast({
        tone: 'error',
        title: 'Key generation failed',
        description: err instanceof Error ? err.message : 'Unable to generate keypair.',
      });
    } finally {
      setKeyBusy(false);
    }
  };

  const handleUnlockVault = async () => {
    setKeyBusy(true);
    try {
      await unlockKeys(vaultPassphrase);
      setVaultPassphrase('');
      addToast({ tone: 'success', title: 'Encryption keypair unlocked in session memory' });
    } catch (err) {
      addToast({
        tone: 'error',
        title: 'Unlock failed',
        description: err instanceof Error ? err.message : 'Incorrect passphrase.',
      });
    } finally {
      setKeyBusy(false);
    }
  };

  const handleDownloadKeyBackup = () => {
    if (!backup) return;
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `bountychain-e2ee-${backup.fingerprint.slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleImportKeyBackup = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (vaultPassphrase.length < 8) {
      addToast({
        tone: 'error',
        title: 'Enter backup passphrase first',
        description: 'Provide the passphrase that protects this encrypted key backup.',
      });
      return;
    }
    setKeyBusy(true);
    try {
      const parsed = JSON.parse(await file.text());
      await importBackup(parsed, vaultPassphrase);
      setVaultPassphrase('');
      addToast({
        tone: 'success',
        title: 'Encrypted Key Backup Imported & Unlocked',
      });
    } catch (err) {
      addToast({
        tone: 'error',
        title: 'Backup import failed',
        description: err instanceof Error ? err.message : 'Invalid backup file or passphrase.',
      });
    } finally {
      setKeyBusy(false);
    }
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        <div>
          <Badge tone="accent">Account Console</Badge>
          <h1 className="mt-2 font-[var(--font-display)] text-2xl font-bold text-[#F8FAFC] sm:text-3xl">
            Profile &amp; Settings
          </h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            Manage your BountyChain identity, wallet signer, notifications, and cryptographic keys.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Profile Form */}
          <Card className="lg:col-span-2">
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
              <User className="h-4 w-4 text-[#A78BFA]" />
              User Profile &amp; Account Information
            </div>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  id="settings-handle"
                  label="Display Handle"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                />
                <Input
                  id="settings-email"
                  label="Email Address"
                  value={user.email}
                  disabled
                  hint="Account email is tied to your registration."
                />
              </div>
              {user.role === 'organization' ? (
                <Input
                  id="settings-org"
                  label="Organization Name"
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                />
              ) : null}
              <Textarea
                id="settings-bio"
                label="Security Bio"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
              <div className="flex items-center justify-between border-t border-white/10 pt-4 text-xs text-[#A1A1AA]">
                <span>
                  Role: <strong className="capitalize text-[#F8FAFC]">{user.role}</strong> • Joined{' '}
                  {new Date(user.joinedAt).toLocaleDateString()}
                </span>
                <Button type="submit" variant="primary" size="sm">
                  Save Profile
                </Button>
              </div>
            </form>
          </Card>

          {/* Wallet Card */}
          <Card glow>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
                <Wallet className="h-4 w-4 text-[#A78BFA]" />
                Connected Wallet
              </div>
              <Badge tone={address ? 'success' : 'warning'}>
                {address ? getChainLabel(chainId) : 'Not Connected'}
              </Badge>
            </div>

            {address ? (
              <div className="mt-4 space-y-4 text-xs">
                <div className="rounded-xl border border-white/10 bg-[#11111B] p-3">
                  <p className="text-[#A1A1AA]">Address</p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="font-[var(--font-mono)] text-[#F8FAFC]">
                      {shortenAddress(address, 6)}
                    </span>
                    <button
                      type="button"
                      aria-label="Copy wallet address"
                      onClick={() => void handleCopyAddress()}
                      className="rounded p-1 text-[#A1A1AA] hover:bg-white/10 hover:text-[#F8FAFC]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-2 text-[#A1A1AA]">
                    Balance:{' '}
                    <strong className="font-[var(--font-mono)] text-[#22C55E]">
                      {balanceEth ?? '0.0000'} ETH
                    </strong>
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="font-medium text-[#F8FAFC]">Switch EVM Network</p>
                  <div className="flex gap-2">
                    <Button
                      variant={chainId === 31337 ? 'primary' : 'secondary'}
                      size="sm"
                      onClick={() => void switchNetwork(31337)}
                    >
                      Hardhat (31337)
                    </Button>
                    <Button
                      variant={chainId === 11155111 ? 'primary' : 'secondary'}
                      size="sm"
                      onClick={() => void switchNetwork(11155111)}
                    >
                      Sepolia
                    </Button>
                  </div>
                </div>

                <Button variant="danger" size="sm" className="w-full" onClick={disconnect}>
                  Disconnect Wallet
                </Button>
              </div>
            ) : (
              <div className="mt-4 space-y-3 text-xs text-[#A1A1AA]">
                <p>Link MetaMask to sign on-chain escrow deposits, commitments, and payouts.</p>
                <Button
                  variant="primary"
                  size="sm"
                  className="w-full"
                  isLoading={isConnecting}
                  onClick={() => void connect()}
                >
                  Connect MetaMask
                </Button>
              </div>
            )}
          </Card>
        </div>

        {/* Notifications + Security */}
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
              <Bell className="h-4 w-4 text-[#A78BFA]" />
              Notification Preferences
            </div>
            <div className="space-y-3 text-xs">
              {[
                {
                  key: 'newBounties' as const,
                  title: 'New Bounty Programs',
                  desc: 'Alert when new high-reward scopes launch in your specialties.',
                },
                {
                  key: 'submissionUpdates' as const,
                  title: 'Submission Triage Updates',
                  desc: 'Notify when an organization reviews or comments on your report.',
                },
                {
                  key: 'payoutAlerts' as const,
                  title: 'On-Chain Payout Releases',
                  desc: 'Confirmations when BountyEscrow transfers ETH rewards.',
                },
                {
                  key: 'securityAdvisories' as const,
                  title: 'Security Advisories',
                  desc: 'Protocol upgrades, contract audits, and disclosure policy notices.',
                },
              ].map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#11111B] p-3.5"
                >
                  <div>
                    <p className="font-medium text-[#F8FAFC]">{item.title}</p>
                    <p className="mt-0.5 text-[#A1A1AA]">{item.desc}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-label={item.title}
                    aria-checked={user.notifications[item.key]}
                    onClick={() => toggleNotif(item.key)}
                    className={`h-6 w-11 shrink-0 rounded-full border p-0.5 transition-colors ${
                      user.notifications[item.key]
                        ? 'border-[#8B5CF6] bg-[#8B5CF6]'
                        : 'border-white/20 bg-[#171724]'
                    }`}
                  >
                    <span
                      className={`block h-4.5 w-4.5 rounded-full bg-white transition-transform ${
                        user.notifications[item.key] ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
              <Shield className="h-4 w-4 text-[#A78BFA]" />
              Security Settings
            </div>
            <form onSubmit={handleSaveSecurity} className="space-y-4 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#11111B] p-3.5">
                <div>
                  <p className="font-medium text-[#F8FAFC]">Require Wallet Signature</p>
                  <p className="text-[#A1A1AA]">Sign critical triage and payout actions.</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Require Wallet Signature"
                  aria-checked={user.security.requireWalletSignature}
                  onClick={() =>
                    updateSecurity({
                      ...user.security,
                      requireWalletSignature: !user.security.requireWalletSignature,
                    })
                  }
                  className={`h-6 w-11 rounded-full border p-0.5 transition-colors ${
                    user.security.requireWalletSignature
                      ? 'border-[#8B5CF6] bg-[#8B5CF6]'
                      : 'border-white/20 bg-[#171724]'
                  }`}
                >
                  <span
                    className={`block h-4.5 w-4.5 rounded-full bg-white transition-transform ${
                      user.security.requireWalletSignature ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#11111B] p-3.5">
                <div>
                  <p className="font-medium text-[#F8FAFC]">Two-Factor Authentication (2FA)</p>
                  <p className="text-[#A1A1AA]">Hardware passkey or authenticator guard.</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Two-Factor Authentication (2FA)"
                  aria-checked={user.security.twoFactorEnabled}
                  onClick={() =>
                    updateSecurity({
                      ...user.security,
                      twoFactorEnabled: !user.security.twoFactorEnabled,
                    })
                  }
                  className={`h-6 w-11 rounded-full border p-0.5 transition-colors ${
                    user.security.twoFactorEnabled
                      ? 'border-[#22C55E] bg-[#22C55E]'
                      : 'border-white/20 bg-[#171724]'
                  }`}
                >
                  <span
                    className={`block h-4.5 w-4.5 rounded-full bg-white transition-transform ${
                      user.security.twoFactorEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <Input
                id="pgp-fingerprint"
                label="PGP Key Fingerprint"
                value={pgpFingerprint}
                onChange={(e) => setPgpFingerprint(e.target.value)}
                className="font-[var(--font-mono)] text-xs"
              />

              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant="secondary"
                  size="sm"
                  leftIcon={<KeyRound className="h-3.5 w-3.5" />}
                >
                  Update Security Policy
                </Button>
              </div>
            </form>
          </Card>
        </div>

        {/* Hybrid E2EE Key Vault */}
        <Card glow>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <KeyRound className="h-5 w-5 text-[#A78BFA]" />
              <div>
                <h2 className="font-[var(--font-display)] text-base font-semibold text-[#F8FAFC]">
                  End-to-End Report Encryption Vault (RSA-OAEP-2048 + AES-256-GCM)
                </h2>
                <p className="text-xs text-[#A1A1AA]">
                  Private keys are wrapped locally under your passphrase (PBKDF2-SHA256) and never
                  stored in plaintext on the server.
                </p>
              </div>
            </div>
            <Badge tone={isUnlocked ? 'success' : backup ? 'warning' : 'neutral'}>
              {isUnlocked ? 'Unlocked in Memory' : backup ? 'Locked' : 'Not Provisioned'}
            </Badge>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="space-y-3 rounded-xl border border-white/10 bg-[#11111B] p-4 text-xs">
              <p className="font-semibold text-[#F8FAFC]">Active Key Fingerprint</p>
              <p className="break-all font-[var(--font-mono)] text-[#A78BFA]">
                {fingerprint ?? 'No RSA-OAEP encryption key generated yet.'}
              </p>
              {backup ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleDownloadKeyBackup}
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                  >
                    Export Encrypted Backup
                  </Button>
                  {isUnlocked ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={lockKeys}
                      leftIcon={<Lock className="h-3.5 w-3.5" />}
                    >
                      Lock Key
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="space-y-3 rounded-xl border border-white/10 bg-[#11111B] p-4 text-xs">
              <Input
                id="vault-passphrase"
                label={backup && !isUnlocked ? 'Unlock Passphrase' : 'New Keypair Passphrase'}
                type="password"
                placeholder="Minimum 8 characters"
                value={vaultPassphrase}
                onChange={(e) => setVaultPassphrase(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                {backup && !isUnlocked ? (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    isLoading={keyBusy}
                    onClick={() => void handleUnlockVault()}
                    leftIcon={<Unlock className="h-3.5 w-3.5" />}
                  >
                    Unlock Vault
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant={backup ? 'secondary' : 'primary'}
                  size="sm"
                  isLoading={keyBusy}
                  onClick={() => void handleGenerateKeypair()}
                >
                  {backup ? 'Rotate Encryption Keypair' : 'Generate & Register Keypair'}
                </Button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => void handleImportKeyBackup(e)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={keyBusy}
                  onClick={() => importInputRef.current?.click()}
                  leftIcon={<Upload className="h-3.5 w-3.5" />}
                >
                  Import Backup (.json)
                </Button>
              </div>
            </div>
          </div>
        </Card>

        {/* Transaction History */}
        <Card>
          <h2 className="mb-4 font-[var(--font-display)] text-base font-semibold text-[#F8FAFC]">
            On-Chain Transaction History
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[#A1A1AA]">
                  <th className="py-2.5 pr-4 font-medium">Type</th>
                  <th className="py-2.5 pr-4 font-medium">Counterparty</th>
                  <th className="py-2.5 pr-4 font-medium">Tx Hash</th>
                  <th className="py-2.5 pr-4 font-medium">Amount</th>
                  <th className="py-2.5 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-3 pr-4 capitalize text-[#F8FAFC]">
                      {tx.type.replace('_', ' ')}
                    </td>
                    <td className="py-3 pr-4 text-[#A1A1AA]">{tx.counterparty}</td>
                    <td className="py-3 pr-4 font-[var(--font-mono)] text-[#A78BFA]">
                      {shortenAddress(tx.txHash, 8)}
                    </td>
                    <td className="py-3 pr-4 font-[var(--font-mono)] text-[#22C55E]">
                      {tx.amountEth} ETH
                    </td>
                    <td className="py-3 text-right">
                      <Badge tone={tx.status === 'confirmed' ? 'success' : 'warning'}>
                        {tx.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </PageTransition>
  );
}
