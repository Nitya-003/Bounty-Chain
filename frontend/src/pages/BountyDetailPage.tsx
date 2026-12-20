import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Clock,
  Coins,
  ExternalLink,
  FileWarning,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { SubmitReportModal } from '../components/bounty/SubmitReportModal';
import { PageTransition } from '../components/layout/PageTransition';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/FormControls';
import { CardSkeletonGrid } from '../components/ui/Skeleton';
import { areContractsConfigured } from '../config/contracts';
import { useData } from '../context/dataContext';
import { useToast } from '../context/toastContext';
import { useTransaction } from '../context/transactionContext';
import { useWallet } from '../hooks/useWallet';
import { Link } from '../router/Link';
import { useRouter } from '../router/routerContext';
import { api } from '../services/api';
import {
  cancelAndRefundBountyOnChain,
  depositEscrowOnChain,
  getEscrowBalancesOnChain,
} from '../services/contracts';
import { shortenAddress } from '../services/web3';
import type { BountyProgram, SeverityLevel } from '../types';

const severityTone: Record<SeverityLevel, 'neutral' | 'warning' | 'accent' | 'error'> = {
  low: 'neutral',
  medium: 'warning',
  high: 'accent',
  critical: 'error',
};

export function BountyDetailPage({ bountyId }: { bountyId: string }) {
  const { bounties, loading, updateBountyEscrowLocal } = useData();
  const { address, isSupportedNetwork } = useWallet();
  const { executeTransaction } = useTransaction();
  const { addToast } = useToast();
  const { navigate } = useRouter();

  const [submitOpen, setSubmitOpen] = useState(false);
  const [depositEth, setDepositEth] = useState('1.0');
  const [fetchedBounty, setFetchedBounty] = useState<BountyProgram | null>(null);
  const [fetchingById, setFetchingById] = useState(false);
  const [liveEscrow, setLiveEscrow] = useState<{
    availableEth: string;
    lockedMilestonesEth: string;
    totalReleasedEth: string;
  } | null>(null);

  const inList = bounties.find((item) => item._id === bountyId);
  const bounty = inList ?? (fetchedBounty?._id === bountyId ? fetchedBounty : undefined);

  useEffect(() => {
    if (inList || loading) return;
    let cancelled = false;
    setFetchingById(true);
    api
      .getBountyById(bountyId)
      .then((res) => {
        if (!cancelled) setFetchedBounty(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setFetchingById(false);
      });
    return () => {
      cancelled = true;
    };
  }, [bountyId, inList, loading]);

  const contractsReady = areContractsConfigured();
  const isOwnerWallet =
    Boolean(address && bounty) &&
    address!.toLowerCase() === bounty!.organizationAddress.toLowerCase();

  const fetchOnChainEscrow = useCallback(async () => {
    if (!bounty?.onChainProgramId || !contractsReady) return;
    try {
      const bal = await getEscrowBalancesOnChain(bounty.onChainProgramId);
      setLiveEscrow(bal);
      updateBountyEscrowLocal(bounty._id, bal.availableEth);
    } catch {
      setLiveEscrow(null);
    }
  }, [bounty?._id, bounty?.onChainProgramId, contractsReady, updateBountyEscrowLocal]);

  useEffect(() => {
    void fetchOnChainEscrow();
  }, [fetchOnChainEscrow]);

  const handleDeposit = async () => {
    if (!bounty?.onChainProgramId) return;
    const parsed = Number.parseFloat(depositEth);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      addToast({
        tone: 'error',
        title: 'Invalid deposit amount',
        description: 'Enter a positive ETH amount to fund the bounty escrow.',
      });
      return;
    }
    if (!address || !isSupportedNetwork) {
      addToast({
        tone: 'error',
        title: 'Wallet required',
        description: 'Connect MetaMask on Hardhat Localhost or Sepolia to deposit ETH.',
      });
      return;
    }

    try {
      const res = await executeTransaction(`Deposit ${depositEth} ETH to Escrow`, (cb) =>
        depositEscrowOnChain(bounty.onChainProgramId!, depositEth, cb),
      );
      if (res.newAvailableEth) {
        updateBountyEscrowLocal(bounty._id, res.newAvailableEth);
      }
      await fetchOnChainEscrow();
      addToast({ tone: 'success', title: 'Escrow deposit confirmed' });
    } catch {
      // Error surfaced in TransactionProvider modal
    }
  };

  const handleCancelAndRefund = async () => {
    if (!bounty?.onChainProgramId) return;
    try {
      await executeTransaction('Cancel Campaign & Refund Escrow', (cb) =>
        cancelAndRefundBountyOnChain(bounty.onChainProgramId!, cb),
      );
      updateBountyEscrowLocal(bounty._id, '0', 'cancelled');
      await fetchOnChainEscrow();
      addToast({ tone: 'info', title: 'Campaign cancelled & escrow refunded' });
    } catch {
      // Handled in modal
    }
  };

  if (!bounty && (loading || fetchingById)) {
    return (
      <PageTransition>
        <CardSkeletonGrid count={2} />
      </PageTransition>
    );
  }

  if (!bounty) {
    return (
      <PageTransition>
        <EmptyState
          icon={<ShieldAlert className="h-6 w-6 text-[#F59E0B]" />}
          title="Bounty Program Not Found"
          description="This campaign may have closed or does not exist in the current index."
          action={
            <Button variant="primary" size="sm" onClick={() => navigate('/bounties')}>
              Back to Marketplace
            </Button>
          }
        />
      </PageTransition>
    );
  }

  return (
    <PageTransition>
      <div className="space-y-6">
        <Link
          to="/bounties"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A1A1AA] hover:text-[#F8FAFC]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Bounty Marketplace
        </Link>

        {/* Header Card */}
        <Card glow className="p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="accent">{bounty.organizationName}</Badge>
                <Badge
                  tone={bounty.status === 'active' ? 'success' : 'warning'}
                  className="capitalize"
                >
                  {bounty.status}
                </Badge>
                <Badge tone="neutral">{bounty.difficulty}</Badge>
              </div>
              <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#F8FAFC] sm:text-3xl">
                {bounty.title}
              </h1>
              <p className="max-w-3xl text-sm leading-relaxed text-[#A1A1AA]">{bounty.summary}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                {bounty.categories.map((cat) => (
                  <Badge key={cat} tone="neutral">
                    {cat}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="flex shrink-0 flex-col gap-3 rounded-xl border border-[#8B5CF6]/30 bg-[#11111B] p-5 lg:w-72">
              <div>
                <p className="text-xs text-[#A1A1AA]">Maximum Reward</p>
                <p className="font-[var(--font-display)] text-2xl font-bold text-[#22C55E]">
                  {bounty.maxRewardEth} ETH
                </p>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#A1A1AA]">Locked Escrow</span>
                <span className="font-[var(--font-mono)] text-[#F8FAFC]">
                  {bounty.escrowBalanceEth} ETH
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1 text-[#A1A1AA]">
                  <Clock className="h-3.5 w-3.5" /> Deadline
                </span>
                <span className="font-[var(--font-mono)] text-[#F8FAFC]">
                  {new Date(bounty.deadline).toLocaleDateString()}
                </span>
              </div>
              <Button
                variant="primary"
                size="lg"
                disabled={bounty.status !== 'active'}
                onClick={() => setSubmitOpen(true)}
                leftIcon={<Lock className="h-4 w-4" />}
              >
                Submit Vulnerability
              </Button>
            </div>
          </div>
        </Card>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {/* Severity Payout Matrix */}
            <Card>
              <h2 className="font-[var(--font-display)] text-lg font-semibold text-[#F8FAFC]">
                Severity Reward Tiers
              </h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {bounty.severityLevels.map((tier) => (
                  <div
                    key={tier.severity}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-[#11111B] p-3.5"
                  >
                    <Badge tone={severityTone[tier.severity]} className="capitalize">
                      {tier.severity}
                    </Badge>
                    <span className="font-[var(--font-mono)] text-sm font-semibold text-[#F8FAFC]">
                      {tier.minEth} – {tier.maxEth} ETH
                    </span>
                  </div>
                ))}
              </div>
            </Card>

            {/* In Scope & Out of Scope */}
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <div className="flex items-center gap-2 text-sm font-semibold text-[#22C55E]">
                  <CheckCircle2 className="h-4 w-4" />
                  In-Scope Assets
                </div>
                <ul className="mt-3 space-y-2 text-xs text-[#A1A1AA]">
                  {bounty.scopeAssets.map((asset) => (
                    <li
                      key={asset}
                      className="rounded-lg border border-white/5 bg-[#11111B] px-3 py-2 font-[var(--font-mono)] text-[#F8FAFC]"
                    >
                      {asset}
                    </li>
                  ))}
                </ul>
              </Card>

              <Card>
                <div className="flex items-center gap-2 text-sm font-semibold text-[#EF4444]">
                  <FileWarning className="h-4 w-4" />
                  Out of Scope
                </div>
                <ul className="mt-3 space-y-2 text-xs text-[#A1A1AA]">
                  {bounty.outOfScope.length > 0 ? (
                    bounty.outOfScope.map((item) => (
                      <li
                        key={item}
                        className="rounded-lg border border-white/5 bg-[#11111B] px-3 py-2"
                      >
                        {item}
                      </li>
                    ))
                  ) : (
                    <li className="text-[#A1A1AA]">
                      Standard responsible disclosure exclusions apply.
                    </li>
                  )}
                </ul>
              </Card>
            </div>

            {/* Rules & Requirements */}
            <Card className="space-y-4">
              <div>
                <h2 className="font-[var(--font-display)] text-base font-semibold text-[#F8FAFC]">
                  Submission Requirements
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                  {bounty.submissionRequirements}
                </p>
              </div>
              <div className="border-t border-white/10 pt-4">
                <h2 className="font-[var(--font-display)] text-base font-semibold text-[#F8FAFC]">
                  Rules &amp; Eligibility Criteria
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                  {bounty.rulesAndEligibility}
                </p>
              </div>
            </Card>
          </div>

          {/* Right Sidebar: On-Chain Verification */}
          <div className="space-y-4">
            <Card>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
                  <ShieldCheck className="h-4 w-4 text-[#A78BFA]" />
                  On-Chain Escrow Metadata
                </div>
                {bounty.onChainProgramId && contractsReady ? (
                  <button
                    type="button"
                    onClick={() => void fetchOnChainEscrow()}
                    className="rounded p-1 text-[#A1A1AA] hover:text-[#F8FAFC]"
                    title="Refresh live escrow balance"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
              <dl className="mt-4 space-y-3 text-xs">
                <div>
                  <dt className="text-[#A1A1AA]">Target Asset</dt>
                  <dd className="mt-0.5 flex items-center gap-1 break-all font-[var(--font-mono)] text-[#A78BFA]">
                    <span>{bounty.targetAsset}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </dd>
                </div>
                <div>
                  <dt className="text-[#A1A1AA]">Organization Wallet</dt>
                  <dd className="mt-0.5 font-[var(--font-mono)] text-[#F8FAFC]">
                    {shortenAddress(bounty.organizationAddress, 6)}
                  </dd>
                </div>
                {liveEscrow ? (
                  <div className="rounded-lg border border-[#22C55E]/30 bg-[#22C55E]/10 p-2.5">
                    <dt className="text-[#22C55E]">Live Contract Escrow</dt>
                    <dd className="mt-1 font-[var(--font-mono)] text-[#F8FAFC]">
                      Available: {liveEscrow.availableEth} ETH
                    </dd>
                    <dd className="font-[var(--font-mono)] text-[11px] text-[#A1A1AA]">
                      Locked Milestones: {liveEscrow.lockedMilestonesEth} ETH • Paid:{' '}
                      {liveEscrow.totalReleasedEth} ETH
                    </dd>
                  </div>
                ) : null}
                <div>
                  <dt className="text-[#A1A1AA]">Scope Commitment Hash</dt>
                  <dd className="mt-0.5 break-all font-[var(--font-mono)] text-[11px] text-[#A1A1AA]">
                    {bounty.scopeHash}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#A1A1AA]">Total Reports Submitted</dt>
                  <dd className="mt-0.5 font-[var(--font-mono)] text-[#F8FAFC]">
                    {bounty.submissionsCount}
                  </dd>
                </div>
              </dl>

              {isOwnerWallet &&
              bounty.onChainProgramId &&
              contractsReady &&
              bounty.status === 'active' ? (
                <div className="mt-5 space-y-3 border-t border-white/10 pt-4">
                  <Input
                    id="deposit-eth-input"
                    label="Top Up Escrow (ETH)"
                    type="number"
                    step="0.05"
                    value={depositEth}
                    onChange={(e) => setDepositEth(e.target.value)}
                  />
                  <div className="flex flex-col gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => void handleDeposit()}
                      leftIcon={<Coins className="h-3.5 w-3.5" />}
                    >
                      Deposit ETH
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => void handleCancelAndRefund()}
                      leftIcon={<Ban className="h-3.5 w-3.5" />}
                    >
                      Cancel &amp; Refund Escrow
                    </Button>
                  </div>
                </div>
              ) : null}
            </Card>
          </div>
        </div>

        <SubmitReportModal open={submitOpen} onClose={() => setSubmitOpen(false)} bounty={bounty} />
      </div>
    </PageTransition>
  );
}
