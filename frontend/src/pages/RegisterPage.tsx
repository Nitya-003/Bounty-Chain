import { Building2, Terminal, UserPlus, Wallet } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { PageTransition } from '../components/layout/PageTransition';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input, Textarea } from '../components/ui/FormControls';
import { useAuth } from '../context/authContext';
import { useToast } from '../context/toastContext';
import { useWallet } from '../hooks/useWallet';
import { Link } from '../router/Link';
import { useRouter } from '../router/routerContext';
import { shortenAddress } from '../services/web3';
import type { UserRole } from '../types';

const SPECIALTY_OPTIONS = [
  'Smart Contracts',
  'DeFi / Protocol',
  'ZK Circuits',
  'Web & API',
  'Cryptography',
  'Cloud & IAM',
];

export function RegisterPage() {
  const { register } = useAuth();
  const { address, connect, isConnecting } = useWallet();
  const { search, navigate } = useRouter();
  const { addToast } = useToast();

  const initialRole =
    new URLSearchParams(search).get('role') === 'organization' ? 'organization' : 'researcher';

  const [role, setRole] = useState<UserRole>(initialRole);
  const [handle, setHandle] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [bio, setBio] = useState('');
  const [specialties, setSpecialties] = useState<string[]>(['Smart Contracts']);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const toggleSpecialty = (item: string) => {
    setSpecialties((prev) =>
      prev.includes(item) ? prev.filter((s) => s !== item) : [...prev, item],
    );
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (handle.trim().length < 2) next.handle = 'Handle must be at least 2 characters.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      next.email = 'Enter a valid email address.';
    if (password.length < 8) next.password = 'Password must be at least 8 characters.';
    if (role === 'organization' && organizationName.trim().length < 2)
      next.organizationName = 'Organization name is required.';
    if (bio.trim().length < 10) next.bio = 'Provide a short profile bio (min 10 characters).';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    try {
      await register({
        role,
        handle: handle.trim(),
        email: email.trim(),
        password,
        organizationName: role === 'organization' ? organizationName.trim() : undefined,
        walletAddress: address ?? undefined,
        bio: bio.trim(),
        specialties: specialties.length > 0 ? specialties : ['Smart Contracts'],
      });

      addToast({
        tone: 'success',
        title: 'Profile created',
        description: `Welcome to BountyChain as ${role === 'organization' ? organizationName : handle}!`,
      });

      navigate(role === 'organization' ? '/organization' : '/researcher');
    } catch (err) {
      addToast({
        tone: 'error',
        title: 'Registration failed',
        description: err instanceof Error ? err.message : 'Unable to register account.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageTransition>
      <div className="mx-auto max-w-2xl py-6">
        <Card glow className="p-7">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 text-[#A78BFA]">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#F8FAFC]">
                Create Your BountyChain Profile
              </h1>
              <p className="text-xs text-[#A1A1AA]">
                Choose your role, link an Ethereum wallet, and configure your security identity.
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
            <div className="space-y-2">
              <span className="block text-xs font-medium text-[#F8FAFC]">Account Role</span>
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setRole('researcher')}
                  className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all ${
                    role === 'researcher'
                      ? 'border-[#8B5CF6] bg-[#8B5CF6]/15'
                      : 'border-white/10 bg-[#11111B] hover:border-white/20'
                  }`}
                >
                  <Terminal className="mt-0.5 h-5 w-5 text-[#A78BFA]" />
                  <div>
                    <p className="text-sm font-semibold text-[#F8FAFC]">Security Researcher</p>
                    <p className="mt-0.5 text-xs text-[#A1A1AA]">
                      Hunt bugs, submit encrypted reports, earn ETH &amp; reputation.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setRole('organization')}
                  className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all ${
                    role === 'organization'
                      ? 'border-[#8B5CF6] bg-[#8B5CF6]/15'
                      : 'border-white/10 bg-[#11111B] hover:border-white/20'
                  }`}
                >
                  <Building2 className="mt-0.5 h-5 w-5 text-[#A78BFA]" />
                  <div>
                    <p className="text-sm font-semibold text-[#F8FAFC]">Organization</p>
                    <p className="mt-0.5 text-xs text-[#A1A1AA]">
                      Fund escrow pools, review disclosures, and reward researchers.
                    </p>
                  </div>
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="reg-handle"
                label="Public Handle"
                placeholder={role === 'organization' ? 'aegis-sec' : '0xSpecter'}
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                error={errors.handle}
              />
              <Input
                id="reg-email"
                label="Security Contact Email"
                type="email"
                placeholder="sec@domain.io"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={errors.email}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="reg-password"
                label="Account Password"
                type="password"
                placeholder="Minimum 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={errors.password}
              />
              {role === 'organization' ? (
                <Input
                  id="reg-org"
                  label="Organization / Protocol Name"
                  placeholder="Aegis Protocol"
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  error={errors.organizationName}
                />
              ) : null}
            </div>

            <Textarea
              id="reg-bio"
              label="Profile Summary"
              rows={3}
              placeholder={
                role === 'organization'
                  ? 'Describe your protocol architecture and security program...'
                  : 'Describe your auditing focus, languages, and past CVEs...'
              }
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              error={errors.bio}
            />

            <div className="space-y-2">
              <span className="block text-xs font-medium text-[#F8FAFC]">Focus Areas</span>
              <div className="flex flex-wrap gap-2">
                {SPECIALTY_OPTIONS.map((item) => {
                  const selected = specialties.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleSpecialty(item)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        selected
                          ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#F8FAFC]'
                          : 'border-white/10 bg-[#11111B] text-[#A1A1AA] hover:text-[#F8FAFC]'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-[#11111B] p-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-semibold text-[#F8FAFC]">
                  Connect Ethereum Wallet (MetaMask)
                </p>
                <p className="text-xs text-[#A1A1AA]">
                  {address
                    ? `Linked signer: ${shortenAddress(address)}`
                    : 'Required for on-chain escrow deposits, hash commitments, and ETH payouts.'}
                </p>
              </div>
              {address ? (
                <Badge tone="success">Wallet Linked</Badge>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  isLoading={isConnecting}
                  onClick={() => void connect()}
                  leftIcon={<Wallet className="h-3.5 w-3.5" />}
                >
                  Connect Wallet
                </Button>
              )}
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full"
              isLoading={submitting}
            >
              Complete Registration
            </Button>
          </form>

          <p className="mt-5 text-center text-xs text-[#A1A1AA]">
            Already registered?{' '}
            <Link to="/login" className="font-medium text-[#A78BFA] hover:underline">
              Sign in here
            </Link>
          </p>
        </Card>
      </div>
    </PageTransition>
  );
}
