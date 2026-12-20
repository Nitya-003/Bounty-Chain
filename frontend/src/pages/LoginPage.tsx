import { ShieldCheck, Wallet } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { PageTransition } from '../components/layout/PageTransition';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/FormControls';
import { useAuth } from '../context/authContext';
import { useToast } from '../context/toastContext';
import { useWallet } from '../hooks/useWallet';
import { Link } from '../router/Link';
import { useRouter } from '../router/routerContext';
import { shortenAddress } from '../services/web3';
import type { UserRole } from '../types';

export function LoginPage() {
  const { login, loginWithWallet } = useAuth();
  const { address, chainId, connectDetailed, signPersonalMessage, isConnecting } = useWallet();
  const { search, navigate } = useRouter();
  const { addToast } = useToast();

  const params = new URLSearchParams(search);
  const redirectPath = params.get('redirect');

  const [emailOrHandle, setEmailOrHandle] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('researcher');
  const [submitting, setSubmitting] = useState(false);
  const [siwePending, setSiwePending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const goAfterAuth = (targetRole: UserRole) => {
    if (redirectPath) {
      navigate(redirectPath, { replace: true });
    } else {
      navigate(targetRole === 'organization' ? '/organization' : '/researcher', { replace: true });
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!emailOrHandle.trim()) {
      setError('Enter your email or handle, or sign in with your wallet below.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await login({
        emailOrHandle: emailOrHandle.trim(),
        password: password || undefined,
        role,
        walletAddress: address ?? undefined,
      });

      addToast({
        tone: 'success',
        title: 'Signed in to BountyChain',
        description: `Active role: ${role === 'organization' ? 'Organization' : 'Researcher'}`,
      });
      goAfterAuth(role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSiweLogin = async () => {
    setError(null);
    setSiwePending(true);
    try {
      let activeAddress = address;
      let activeChainId = chainId;
      if (!activeAddress) {
        const connected = await connectDetailed();
        activeAddress = connected?.address ?? null;
        activeChainId = connected?.chainId ?? null;
      }
      if (!activeAddress) {
        throw new Error('Wallet connection is required to sign the SIWE challenge.');
      }

      await loginWithWallet({
        walletAddress: activeAddress,
        chainId: activeChainId ?? 31337,
        role,
        handle: emailOrHandle.trim() || undefined,
        signMessage: signPersonalMessage,
      });

      addToast({
        tone: 'success',
        title: 'SIWE Wallet Authenticated',
        description: `Verified signature for ${shortenAddress(activeAddress)}`,
      });
      goAfterAuth(role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wallet authentication failed.');
    } finally {
      setSiwePending(false);
    }
  };

  return (
    <PageTransition>
      <div className="mx-auto max-w-md py-8">
        <Card glow className="p-7">
          <div className="mb-6 space-y-2 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 text-[#A78BFA]">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#F8FAFC]">
              Access BountyChain
            </h1>
            <p className="text-xs text-[#A1A1AA]">
              Sign in with email &amp; password or cryptographic SIWE wallet signature
            </p>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#F8FAFC]">Select Role</span>
              <div className="grid grid-cols-2 gap-2">
                {(['researcher', 'organization'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setRole(item)}
                    className={`rounded-lg border px-3 py-2.5 text-xs font-medium capitalize transition-all ${
                      role === item
                        ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#F8FAFC]'
                        : 'border-white/10 bg-[#11111B] text-[#A1A1AA] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <Input
              id="login-identifier"
              label="Email or Handle"
              placeholder={role === 'organization' ? 'security@aegis.xyz' : '0xSpecter'}
              value={emailOrHandle}
              onChange={(e) => setEmailOrHandle(e.target.value)}
            />

            <Input
              id="login-password"
              label="Password"
              type="password"
              placeholder="Enter account password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            {error ? <p className="text-xs text-[#EF4444]">{error}</p> : null}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full"
              isLoading={submitting}
            >
              Sign In with Credentials
            </Button>
          </form>

          <div className="my-5 flex items-center gap-3 text-[11px] text-[#A1A1AA]">
            <div className="h-px flex-1 bg-white/10" />
            <span>OR WEB3 NONCE AUTH</span>
            <div className="h-px flex-1 bg-white/10" />
          </div>

          <div className="space-y-3 rounded-xl border border-white/10 bg-[#11111B] p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-[#F8FAFC]">Sign-In with Ethereum (SIWE)</p>
                <p className="text-[11px] text-[#A1A1AA]">
                  {address
                    ? `Signer: ${shortenAddress(address)}`
                    : 'Connect MetaMask to sign a single-use nonce'}
                </p>
              </div>
              {address ? <Badge tone="success">Ready</Badge> : null}
            </div>
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="w-full"
              isLoading={siwePending || isConnecting}
              onClick={() => void handleSiweLogin()}
              leftIcon={<Wallet className="h-4 w-4 text-[#A78BFA]" />}
            >
              {address ? 'Sign SIWE Challenge' : 'Connect & Sign In with MetaMask'}
            </Button>
          </div>

          <p className="mt-5 text-center text-xs text-[#A1A1AA]">
            New to BountyChain?{' '}
            <Link to="/register" className="font-medium text-[#A78BFA] hover:underline">
              Create an account
            </Link>
          </p>
        </Card>
      </div>
    </PageTransition>
  );
}
