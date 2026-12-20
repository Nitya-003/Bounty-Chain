import { BookOpen, Code2, FileLock2, Shield } from 'lucide-react';
import { ReactNode, useState } from 'react';
import { PageTransition } from '../components/layout/PageTransition';
import { Badge } from '../components/ui/Badge';
import { Card } from '../components/ui/Card';

type DocSection = 'quickstart' | 'contracts' | 'encryption' | 'api';

const SECTIONS: Array<{ id: DocSection; title: string; icon: ReactNode }> = [
  { id: 'quickstart', title: 'Quickstart Guide', icon: <BookOpen className="h-4 w-4" /> },
  { id: 'contracts', title: 'Smart Contracts', icon: <Shield className="h-4 w-4" /> },
  { id: 'encryption', title: 'Encryption & IPFS', icon: <FileLock2 className="h-4 w-4" /> },
  { id: 'api', title: 'REST API Reference', icon: <Code2 className="h-4 w-4" /> },
];

export function DocumentationPage() {
  const [active, setActive] = useState<DocSection>('quickstart');

  return (
    <PageTransition>
      <div className="space-y-6">
        <div>
          <Badge tone="accent">Developer &amp; Researcher Docs</Badge>
          <h1 className="mt-2 font-[var(--font-display)] text-2xl font-bold text-[#F8FAFC] sm:text-3xl">
            BountyChain Documentation
          </h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            Architecture specification, smart contract interfaces, and responsible disclosure
            workflows.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-4">
          <Card className="h-fit space-y-1.5 p-3">
            {SECTIONS.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActive(sec.id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                  active === sec.id
                    ? 'bg-[#8B5CF6]/20 text-[#F8FAFC] border border-[#8B5CF6]/40'
                    : 'text-[#A1A1AA] hover:bg-white/5 hover:text-[#F8FAFC]'
                }`}
              >
                {sec.icon}
                <span>{sec.title}</span>
              </button>
            ))}
          </Card>

          <Card className="lg:col-span-3 space-y-4">
            {active === 'quickstart' ? (
              <div className="space-y-3 text-sm text-[#A1A1AA]">
                <h2 className="font-[var(--font-display)] text-xl font-bold text-[#F8FAFC]">
                  Platform Quickstart
                </h2>
                <p>
                  BountyChain operates across three coordinated layers: a Solidity escrow layer on
                  Ethereum/Hardhat, an Express + MongoDB REST API, and this React 19 Web3 interface.
                </p>
                <ol className="list-decimal space-y-2 pl-5 text-xs leading-relaxed">
                  <li>
                    Connect MetaMask and select Hardhat Localhost (31337) or Sepolia (11155111).
                  </li>
                  <li>
                    Organizations register a campaign via <code>BountyFactory.createBounty</code>{' '}
                    and deposit ETH into <code>BountyEscrow.deposit</code>.
                  </li>
                  <li>
                    Researchers encrypt reports client-side with AES-256-GCM + RSA-OAEP-SHA256 and
                    commit the SHA-256 digest via <code>SubmissionRegistry.registerSubmission</code>
                    .
                  </li>
                  <li>
                    Organizations review disclosures, release full or percentage milestones via{' '}
                    <code>BountyEscrow.releaseMilestone</code> / <code>releaseReward</code>, and
                    update <code>Reputation.sol</code>.
                  </li>
                </ol>
              </div>
            ) : active === 'contracts' ? (
              <div className="space-y-3 text-sm text-[#A1A1AA]">
                <h2 className="font-[var(--font-display)] text-xl font-bold text-[#F8FAFC]">
                  Smart Contract Architecture (5-Contract Suite)
                </h2>
                <p className="text-xs leading-relaxed">
                  BountyChain deploys <code>BountyFactory</code>, <code>BountyEscrow</code>,{' '}
                  <code>SubmissionRegistry</code>, <code>Reputation</code>, and{' '}
                  <code>DisputeResolver</code> using OpenZeppelin <code>AccessControl</code>,{' '}
                  <code>Pausable</code>, and <code>ReentrancyGuard</code>. Only{' '}
                  <code>bytes32 metadataHash</code> and <code>bytes32 reportHash</code> are
                  committed on-chain.
                </p>
                <pre className="overflow-x-auto rounded-xl border border-white/10 bg-[#11111B] p-4 font-[var(--font-mono)] text-xs text-[#A78BFA]">
                  {`BountyFactory.createBounty(title, metadataHash, scopeHash, maxRewardWei, deadline)
BountyEscrow.deposit(bountyId)
SubmissionRegistry.registerSubmission(bountyId, metadataHash, reportHash, claimedSeverity)
SubmissionRegistry.acceptSubmission(submissionId, confirmedSeverity, agreedRewardWei)
BountyEscrow.createMilestonePlanByPercentages(bountyId, submissionId, percentages, labels)
BountyEscrow.releaseMilestone(submissionId, milestoneIndex)
DisputeResolver.raiseDispute(submissionId, evidenceHash)`}
                </pre>
              </div>
            ) : active === 'encryption' ? (
              <div className="space-y-3 text-sm text-[#A1A1AA]">
                <h2 className="font-[var(--font-display)] text-xl font-bold text-[#F8FAFC]">
                  Client-Side Hybrid E2EE &amp; IPFS Pinning
                </h2>
                <p className="text-xs leading-relaxed">
                  Reports are encrypted directly in the browser before upload using a fresh 256-bit
                  AES-GCM Data Encryption Key (with 96-bit IV and AAD binding), then wrapped
                  independently with the organization and researcher RSA-OAEP-SHA256 public keys.{' '}
                  <code>POST /api/v1/submissions</code> strictly rejects plaintext fields, persists
                  only the opaque encrypted envelope in the access-controlled vault (plus optional
                  IPFS pinning), and stores non-sensitive references in MongoDB.
                </p>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-[#A1A1AA]">
                <h2 className="font-[var(--font-display)] text-xl font-bold text-[#F8FAFC]">
                  REST API Endpoints (/api/v1)
                </h2>
                <div className="space-y-2 font-[var(--font-mono)] text-xs">
                  <div className="rounded-lg border border-white/10 bg-[#11111B] p-3">
                    <span className="text-[#22C55E]">GET</span> /api/v1/health — Service, DB,
                    encryption, and IPFS readiness
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#11111B] p-3">
                    <span className="text-[#22C55E]">GET</span> /api/v1/bounties — List bounty
                    programs (filterable by status)
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#11111B] p-3">
                    <span className="text-[#8B5CF6]">POST</span> /api/v1/bounties — Validate and
                    register bounty program metadata
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#11111B] p-3">
                    <span className="text-[#8B5CF6]">POST</span> /api/v1/submissions — Encrypt,
                    hash, and persist vulnerability disclosures
                  </div>
                </div>
              </div>
            )}
          </Card>
        </div>
      </div>
    </PageTransition>
  );
}
