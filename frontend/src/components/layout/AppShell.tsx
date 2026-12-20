import { LogOut, Menu, Settings, ShieldCheck, Terminal, Wallet, X } from 'lucide-react';
import { ReactNode, useState } from 'react';
import { useAuth } from '../../context/authContext';
import { useToast } from '../../context/toastContext';
import { useWallet } from '../../hooks/useWallet';
import { Link } from '../../router/Link';
import { useRouter } from '../../router/routerContext';
import { getChainLabel, shortenAddress } from '../../services/web3';
import { Button } from '../ui/Button';

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname, navigate } = useRouter();
  const { user, isAuthenticated, logout } = useAuth();
  const {
    address,
    chainId,
    balanceEth,
    isSupportedNetwork,
    isConnecting,
    error,
    connect,
    disconnect,
    switchNetwork,
    clearError,
  } = useWallet();
  const { addToast } = useToast();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { to: '/bounties', label: 'Marketplace' },
    { to: '/leaderboard', label: 'Leaderboard' },
    ...(isAuthenticated
      ? [
          {
            to: user?.role === 'organization' ? '/organization' : '/researcher',
            label: 'Dashboard',
          },
          { to: '/submissions', label: 'Submissions' },
          ...(user?.role === 'organization'
            ? [{ to: '/create-bounty', label: 'Create Bounty' }]
            : []),
        ]
      : []),
    { to: '/docs', label: 'Docs' },
  ];

  const handleLogout = () => {
    logout();
    addToast({ tone: 'info', title: 'Signed out' });
    navigate('/');
  };

  return (
    <div className="relative flex min-h-screen flex-col bg-[#09090F] text-[#F8FAFC]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#8B5CF6] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>
      <div className="cyber-grid-bg pointer-events-none fixed inset-0 opacity-70" />
      <div className="pointer-events-none fixed inset-x-0 top-0 h-[460px] bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.18),transparent_68%)]" />

      {/* Header */}
      <header className="glass-surface sticky top-0 z-30 border-b border-white/10">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link to="/" className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 text-[#A78BFA] shadow-[0_0_20px_rgba(139,92,246,0.25)]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-[var(--font-display)] text-base font-bold tracking-tight text-[#F8FAFC]">
                  BountyChain
                </span>
                <span className="hidden rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-2 py-0.5 font-[var(--font-mono)] text-[10px] font-medium text-[#F59E0B] sm:inline-block">
                  TESTNET ONLY
                </span>
              </div>
              <p className="hidden text-[11px] text-[#A1A1AA] sm:block">
                Decentralized Bug Bounty Protocol (Hardhat / Sepolia)
              </p>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 rounded-xl border border-white/10 bg-[#11111B]/80 p-1 lg:flex"
          >
            {navLinks.map((item) => {
              const active =
                pathname === item.to || (item.to !== '/' && pathname.startsWith(`${item.to}/`));
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border border-[#8B5CF6]/40 bg-[#8B5CF6]/20 text-[#F8FAFC]'
                      : 'text-[#A1A1AA] hover:text-[#F8FAFC]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Wallet + Auth Actions */}
          <div className="flex items-center gap-2">
            {address ? (
              <div className="hidden items-center gap-2 rounded-lg border border-white/10 bg-[#11111B] px-2.5 py-1.5 sm:flex">
                <span className="h-2 w-2 rounded-full bg-[#22C55E]" />
                <div className="text-left leading-tight">
                  <p className="font-[var(--font-mono)] text-[11px] text-[#F8FAFC]">
                    {shortenAddress(address)}
                  </p>
                  <p className="text-[10px] text-[#A1A1AA]">
                    {getChainLabel(chainId)} {balanceEth ? `• ${balanceEth} ETH` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  title="Disconnect wallet"
                  onClick={disconnect}
                  className="ml-1 rounded p-1 text-[#A1A1AA] hover:bg-white/10 hover:text-[#EF4444]"
                >
                  <LogOut className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                isLoading={isConnecting}
                onClick={() => void connect()}
                leftIcon={<Wallet className="h-3.5 w-3.5 text-[#A78BFA]" />}
                className="hidden sm:inline-flex"
              >
                Connect Wallet
              </Button>
            )}

            {isAuthenticated && user ? (
              <div className="hidden items-center gap-1.5 sm:flex">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate('/settings')}
                  leftIcon={<Settings className="h-3.5 w-3.5" />}
                >
                  {user.handle}
                </Button>
                <Button variant="ghost" size="sm" onClick={handleLogout} title="Sign Out">
                  <LogOut className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Button variant="ghost" size="sm" onClick={() => navigate('/login')}>
                  Login
                </Button>
                <Button variant="primary" size="sm" onClick={() => navigate('/register')}>
                  Get Started
                </Button>
              </div>
            )}

            <button
              type="button"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="rounded-lg border border-white/10 bg-[#171724] p-2 text-[#F8FAFC] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen ? (
          <div className="border-t border-white/10 bg-[#11111B] px-4 py-4 lg:hidden">
            <div className="flex flex-col gap-1.5">
              {navLinks.map((item) => {
                const active =
                  pathname === item.to || (item.to !== '/' && pathname.startsWith(`${item.to}/`));
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`rounded-lg px-3 py-2 text-xs font-medium ${
                      active
                        ? 'bg-[#8B5CF6]/20 text-[#F8FAFC]'
                        : 'text-[#A1A1AA] hover:bg-white/5 hover:text-[#F8FAFC]'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                {address ? (
                  <div className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-[#171724] px-3 py-2 text-xs">
                    <div>
                      <p className="font-[var(--font-mono)] text-[#F8FAFC]">
                        {shortenAddress(address)}
                      </p>
                      <p className="text-[10px] text-[#A1A1AA]">
                        {getChainLabel(chainId)} {balanceEth ? `• ${balanceEth} ETH` : ''}
                      </p>
                    </div>
                    <Button variant="ghost" size="sm" onClick={disconnect}>
                      Disconnect
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    isLoading={isConnecting}
                    onClick={() => void connect()}
                  >
                    Connect Wallet
                  </Button>
                )}
                {isAuthenticated ? (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        navigate('/settings');
                      }}
                    >
                      Settings
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        handleLogout();
                      }}
                    >
                      Sign Out
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        navigate('/login');
                      }}
                    >
                      Login
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        navigate('/register');
                      }}
                    >
                      Register
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        ) : null}

        {address && !isSupportedNetwork ? (
          <div className="border-t border-[#F59E0B]/30 bg-[#F59E0B]/10 px-4 py-2 text-xs text-[#F59E0B]">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
              <span>
                Unsupported network detected ({getChainLabel(chainId)}). Switch to Hardhat Localhost
                or Ethereum Sepolia.
              </span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => void switchNetwork(31337)}>
                  Hardhat (31337)
                </Button>
                <Button variant="secondary" size="sm" onClick={() => void switchNetwork(11155111)}>
                  Sepolia
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {error ? (
          <div className="border-t border-[#EF4444]/30 bg-[#EF4444]/10 px-4 py-2 text-xs text-[#EF4444]">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
              <span>{error}</span>
              <button
                type="button"
                onClick={clearError}
                className="font-medium underline hover:opacity-80"
              >
                Dismiss
              </button>
            </div>
          </div>
        ) : null}
      </header>

      {/* Main Content */}
      <main
        id="main-content"
        className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6"
      >
        {children}
      </main>

      {/* Rich Footer */}
      <footer className="relative z-10 border-t border-white/10 bg-[#11111B]/85 py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid gap-8 md:grid-cols-3">
            <div className="space-y-3 md:col-span-1">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#A78BFA]" />
                <span className="font-[var(--font-display)] text-base font-bold text-[#F8FAFC]">
                  BountyChain
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#A1A1AA]">
                Decentralized cybersecurity bug bounty protocol powered by Ethereum smart contract
                escrow and encrypted off-chain disclosures.
              </p>
              <p className="flex items-center gap-1.5 pt-1 font-[var(--font-mono)] text-[11px] text-[#A1A1AA]">
                <Terminal className="h-3.5 w-3.5 text-[#8B5CF6]" />
                Zero plaintext CVEs on-chain
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#F8FAFC]">
                Platform
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-[#A1A1AA]">
                <li>
                  <Link to="/bounties" className="hover:text-[#A78BFA]">
                    Bounty Marketplace
                  </Link>
                </li>
                <li>
                  <Link to="/leaderboard" className="hover:text-[#A78BFA]">
                    Researcher Leaderboard
                  </Link>
                </li>
                <li>
                  <Link to="/create-bounty" className="hover:text-[#A78BFA]">
                    Launch a Bounty
                  </Link>
                </li>
                <li>
                  <Link to="/submissions" className="hover:text-[#A78BFA]">
                    Submission Triage
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#F8FAFC]">
                Resources
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-[#A1A1AA]">
                <li>
                  <Link to="/about" className="hover:text-[#A78BFA]">
                    About BountyChain
                  </Link>
                </li>
                <li>
                  <Link to="/docs" className="hover:text-[#A78BFA]">
                    Documentation
                  </Link>
                </li>
                <li>
                  <Link to="/faq" className="hover:text-[#A78BFA]">
                    FAQ
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="hover:text-[#A78BFA]">
                    Contact &amp; Security
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-8 flex flex-col items-start justify-between gap-2 border-t border-white/10 pt-5 text-xs text-[#A1A1AA] sm:flex-row sm:items-center">
            <span>© {new Date().getFullYear()} BountyChain Protocol. All rights reserved.</span>
            <span>Built with Solidity, Express, MongoDB &amp; React 19</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
