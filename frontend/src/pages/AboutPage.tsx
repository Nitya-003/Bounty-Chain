import { Cpu, FileLock2, ShieldCheck, Users } from 'lucide-react';
import { PageTransition } from '../components/layout/PageTransition';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useRouter } from '../router/routerContext';

export function AboutPage() {
  const { navigate } = useRouter();

  return (
    <PageTransition>
      <div className="mx-auto max-w-4xl space-y-8">
        <div className="space-y-3">
          <Badge tone="accent">About BountyChain</Badge>
          <h1 className="font-[var(--font-display)] text-3xl font-bold text-[#F8FAFC] sm:text-4xl">
            Eliminating Trust Friction in Vulnerability Disclosure
          </h1>
          <p className="text-sm leading-relaxed text-[#A1A1AA] sm:text-base">
            Traditional bug bounty platforms rely on centralized custody, opaque triage disputes,
            and delayed international payouts. BountyChain pairs role-gated Ethereum escrow smart
            contracts (deployed on Hardhat Localhost &amp; Sepolia testnet) with client-side
            encrypted vulnerability storage so ethical hackers know rewards are funded before
            hunting—and organizations never risk plaintext zero-day leaks.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Card glow>
            <ShieldCheck className="h-5 w-5 text-[#A78BFA]" />
            <h2 className="mt-3 font-[var(--font-display)] text-lg font-semibold text-[#F8FAFC]">
              Cryptographic Fair Play
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
              Every report receives a deterministic SHA-256 commitment recorded on-chain via{' '}
              <code>SubmissionRegistry.sol</code>, guaranteeing immutable discovery timestamps.
            </p>
          </Card>

          <Card>
            <FileLock2 className="h-5 w-5 text-[#A78BFA]" />
            <h2 className="mt-3 font-[var(--font-display)] text-lg font-semibold text-[#F8FAFC]">
              Zero Plaintext Exposure
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
              Confidential PoCs are sealed with AES-256-GCM authenticated encryption off-chain and
              optionally pinned to IPFS for verifiable integrity.
            </p>
          </Card>

          <Card>
            <Cpu className="h-5 w-5 text-[#22C55E]" />
            <h2 className="mt-3 font-[var(--font-display)] text-lg font-semibold text-[#F8FAFC]">
              Atomic Escrow Settlement
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
              Approved milestones transfer ETH directly from contract escrow to the researcher's
              wallet without intermediaries or withholding fees.
            </p>
          </Card>

          <Card>
            <Users className="h-5 w-5 text-[#A78BFA]" />
            <h2 className="mt-3 font-[var(--font-display)] text-lg font-semibold text-[#F8FAFC]">
              Portable On-Chain Reputation
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
              <code>Reputation.sol</code> maintains a non-transferable track record of verified
              findings and severity scores tied directly to researcher addresses.
            </p>
          </Card>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button variant="primary" onClick={() => navigate('/bounties')}>
            Explore Active Bounties
          </Button>
          <Button variant="secondary" onClick={() => navigate('/docs')}>
            Read Documentation
          </Button>
        </div>
      </div>
    </PageTransition>
  );
}
