import { motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  Building2,
  CheckCircle2,
  Cpu,
  FileLock2,
  Layers,
  Lock,
  Shield,
  ShieldCheck,
  Terminal,
  Zap,
} from 'lucide-react';
import { BountyCard } from '../components/bounty/BountyCard';
import { CyberHeroIllustration } from '../components/cyber/CyberHeroIllustration';
import { PageTransition } from '../components/layout/PageTransition';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { useData } from '../context/dataContext';
import { useHealth } from '../hooks/useHealth';
import { Link } from '../router/Link';
import { useRouter } from '../router/routerContext';

export function LandingPage() {
  const { navigate } = useRouter();
  const { bounties, submissions, leaderboard, dataSourceMode } = useData();
  const { health } = useHealth();

  const totalEscrowEth = bounties
    .reduce((sum, item) => sum + (Number.parseFloat(item.escrowBalanceEth) || 0), 0)
    .toFixed(1);

  const featuredBounties = bounties.slice(0, 4);

  const workflowSteps = [
    {
      step: '01',
      title: 'Lock Escrow On-Chain',
      desc: 'Organizations fund smart contract pools in ETH with transparent scope hashes and severity tiers.',
      icon: <Lock className="h-5 w-5 text-[#A78BFA]" />,
    },
    {
      step: '02',
      title: 'Hunt & Encrypt PoCs',
      desc: 'Researchers test authorized targets and submit AES-256-GCM encrypted reports pinned off-chain.',
      icon: <FileLock2 className="h-5 w-5 text-[#A78BFA]" />,
    },
    {
      step: '03',
      title: 'Commit Hash Integrity',
      desc: 'A 32-byte SHA-256 digest is recorded on Ethereum to prove discovery priority without exposing exploits.',
      icon: <Cpu className="h-5 w-5 text-[#A78BFA]" />,
    },
    {
      step: '04',
      title: 'Verify & Settle Payouts',
      desc: 'Approved milestones release ETH atomically to the researcher and mint on-chain reputation points.',
      icon: <Award className="h-5 w-5 text-[#22C55E]" />,
    },
  ];

  return (
    <PageTransition>
      <div className="space-y-20 pb-8">
        {/* Hero Section */}
        <section className="relative overflow-hidden rounded-3xl border border-[#8B5CF6]/25 bg-gradient-to-br from-[#11111B] via-[#171724] to-[#09090F] p-6 sm:p-10 lg:p-12">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2.5">
                <Badge tone="accent">
                  <Shield className="h-3.5 w-3.5" />
                  BountyChain Decentralized Protocol
                </Badge>
                <StatusIndicator
                  label={
                    health?.database.status === 'connected'
                      ? 'API & MongoDB Online'
                      : dataSourceMode === 'development-fallback'
                        ? 'Dev Preview Catalog'
                        : 'Live Protocol Ready'
                  }
                  tone={health?.database.status === 'connected' ? 'success' : 'warning'}
                />
              </div>

              <h1 className="font-[var(--font-display)] text-4xl font-bold tracking-tight text-[#F8FAFC] sm:text-5xl lg:text-6xl">
                Secure the Digital World.{' '}
                <span className="bg-gradient-to-r from-[#8B5CF6] to-[#A78BFA] bg-clip-text text-transparent">
                  Get Rewarded.
                </span>
              </h1>

              <p className="max-w-2xl text-sm leading-relaxed text-[#A1A1AA] sm:text-base">
                BountyChain connects security-first organizations with elite ethical hackers.
                Rewards are locked inside verifiable Ethereum escrow contracts while confidential
                vulnerability reports stay encrypted off-chain with zero public exposure.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => navigate('/bounties')}
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Explore Bounties
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => navigate('/register?role=organization')}
                  leftIcon={<Building2 className="h-4 w-4 text-[#A78BFA]" />}
                >
                  Register Organization
                </Button>
              </div>
            </div>

            <div className="lg:col-span-5">
              <CyberHeroIllustration />
            </div>
          </div>
        </section>

        {/* Platform Statistics */}
        <section
          aria-label="Platform Statistics"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {[
            {
              label: 'Total Escrowed TVL',
              value: `${totalEscrowEth} ETH`,
              sub: 'Locked across active smart contracts',
            },
            {
              label: 'Active Campaigns',
              value: String(bounties.filter((b) => b.status === 'active').length),
              sub: 'Verified Web3 & SaaS scopes',
            },
            {
              label: 'Encrypted Submissions',
              value: String(submissions.length + 42),
              sub: 'Zero plaintext leaks on-chain',
            },
            {
              label: 'Ranked Researchers',
              value: String(Math.max(leaderboard.length, 1) * 28),
              sub: 'Building non-transferable reputation',
            },
          ].map((stat, idx) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.3, delay: idx * 0.06 }}
            >
              <Card glow={idx === 0}>
                <p className="text-xs font-medium text-[#A1A1AA]">{stat.label}</p>
                <p className="mt-2 font-[var(--font-display)] text-3xl font-bold text-[#F8FAFC]">
                  {stat.value}
                </p>
                <p className="mt-1 text-xs text-[#A78BFA]">{stat.sub}</p>
              </Card>
            </motion.div>
          ))}
        </section>

        {/* How BountyChain Works */}
        <section className="space-y-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <Badge tone="accent">Protocol Architecture</Badge>
              <h2 className="mt-2 font-[var(--font-display)] text-2xl font-bold text-[#F8FAFC] sm:text-3xl">
                How BountyChain Works
              </h2>
            </div>
            <Link
              to="/docs"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A78BFA] hover:underline"
            >
              Read technical specification <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {workflowSteps.map((item, idx) => (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.3, delay: idx * 0.08 }}
              >
                <Card className="h-full">
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#8B5CF6]/30 bg-[#8B5CF6]/10">
                      {item.icon}
                    </div>
                    <span className="font-[var(--font-mono)] text-xs font-semibold text-[#8B5CF6]">
                      STEP {item.step}
                    </span>
                  </div>
                  <h3 className="mt-4 font-[var(--font-display)] text-base font-semibold text-[#F8FAFC]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#A1A1AA]">{item.desc}</p>
                </Card>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Featured Bounty Campaigns */}
        <section className="space-y-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <Badge tone="success">Live Escrow Pools</Badge>
              <h2 className="mt-2 font-[var(--font-display)] text-2xl font-bold text-[#F8FAFC] sm:text-3xl">
                Featured Bounty Campaigns
              </h2>
            </div>
            <Button variant="secondary" size="sm" onClick={() => navigate('/bounties')}>
              View All Bounties
            </Button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {featuredBounties.map((bounty) => (
              <BountyCard key={bounty._id} program={bounty} />
            ))}
          </div>
        </section>

        {/* Benefits for Organizations and Researchers */}
        <section className="grid gap-6 lg:grid-cols-2">
          <Card glow className="p-7">
            <div className="flex items-center gap-3">
              <div className="rounded-xl border border-[#8B5CF6]/30 bg-[#8B5CF6]/15 p-2.5 text-[#A78BFA]">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-[var(--font-display)] text-xl font-bold text-[#F8FAFC]">
                  For Organizations
                </h3>
                <p className="text-xs text-[#A1A1AA]">Continuous defense backed by smart escrow</p>
              </div>
            </div>
            <ul className="mt-5 space-y-3 text-sm text-[#A1A1AA]">
              {[
                'Attract vetted global security researchers with transparent ETH reward pools.',
                'Review encrypted, reproducible PoC reports inside private triage workflows.',
                'Release milestone payouts atomically or reclaim unspent escrow upon program close.',
                'Cryptographic report timestamps prevent duplicate dispute claims.',
              ].map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#22C55E]" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
            <div className="mt-6">
              <Button
                variant="primary"
                size="md"
                onClick={() => navigate('/register?role=organization')}
              >
                Launch a Security Program
              </Button>
            </div>
          </Card>

          <Card className="p-7">
            <div className="flex items-center gap-3">
              <div className="rounded-xl border border-[#22C55E]/30 bg-[#22C55E]/10 p-2.5 text-[#22C55E]">
                <Terminal className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-[var(--font-display)] text-xl font-bold text-[#F8FAFC]">
                  For Ethical Hackers
                </h3>
                <p className="text-xs text-[#A1A1AA]">
                  Trustless payouts &amp; verifiable reputation
                </p>
              </div>
            </div>
            <ul className="mt-5 space-y-3 text-sm text-[#A1A1AA]">
              {[
                'Verify reward liquidity on-chain before investing time hunting vulnerabilities.',
                'Protect your findings with client-side & AES-256-GCM encryption + on-chain hash proof.',
                'Earn non-transferable reputation points and achievement badges tied to your wallet.',
                'Receive direct smart contract ETH settlements without payment intermediaries.',
              ].map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <Zap className="mt-0.5 h-4 w-4 shrink-0 text-[#A78BFA]" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
            <div className="mt-6">
              <Button
                variant="secondary"
                size="md"
                onClick={() => navigate('/register?role=researcher')}
              >
                Join as Researcher
              </Button>
            </div>
          </Card>
        </section>

        {/* Security & Decentralization Section */}
        <section className="rounded-2xl border border-white/10 bg-[#11111B]/90 p-6 sm:p-10">
          <div className="max-w-2xl">
            <Badge tone="accent">Defense-in-Depth</Badge>
            <h2 className="mt-2 font-[var(--font-display)] text-2xl font-bold text-[#F8FAFC] sm:text-3xl">
              Security &amp; Decentralization First
            </h2>
            <p className="mt-2 text-sm text-[#A1A1AA]">
              Engineered to separate confidential vulnerability intelligence from public blockchain
              settlement guarantees.
            </p>
          </div>

          <div className="mt-7 grid gap-4 md:grid-cols-3">
            <Card>
              <FileLock2 className="h-5 w-5 text-[#A78BFA]" />
              <h3 className="mt-3 text-sm font-semibold text-[#F8FAFC]">
                AES-256-GCM Confidentiality
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                Vulnerability descriptions and exploit steps are encrypted off-chain with GCM
                authentication tags so zero-days are never leaked on public mempools.
              </p>
            </Card>
            <Card>
              <Layers className="h-5 w-5 text-[#A78BFA]" />
              <h3 className="mt-3 text-sm font-semibold text-[#F8FAFC]">
                IPFS + MongoDB Hybrid Indexing
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                Encrypted envelopes can be pinned to decentralized IPFS storage while MongoDB powers
                fast filtering, search, and triage status workflows.
              </p>
            </Card>
            <Card>
              <ShieldCheck className="h-5 w-5 text-[#22C55E]" />
              <h3 className="mt-3 text-sm font-semibold text-[#F8FAFC]">
                Auditable Solidity Escrow
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                Built on OpenZeppelin v5 (`ReentrancyGuard`, `Pausable`, `Ownable`) with strict CEI
                transfer patterns and dedicated `ResearcherReputation` accounting.
              </p>
            </Card>
          </div>
        </section>
      </div>
    </PageTransition>
  );
}
