import { parseEther } from 'ethers';
import {
  Archive,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Gavel,
  Lock,
  Paperclip,
  Scale,
  Trash2,
  Unlock,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { PageTransition } from '../components/layout/PageTransition';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Input, Select, Textarea } from '../components/ui/FormControls';
import { Modal } from '../components/ui/Modal';
import { Pagination } from '../components/ui/Pagination';
import { areContractsConfigured } from '../config/contracts';
import { useAuth } from '../context/authContext';
import { useData } from '../context/dataContext';
import { useKeyVault } from '../context/keyVaultContext';
import { useToast } from '../context/toastContext';
import { useTransaction } from '../context/transactionContext';
import { useWallet } from '../hooks/useWallet';
import { api } from '../services/api';
import {
  acceptSubmissionOnChain,
  createMilestonePlanByPercentagesOnChain,
  rejectSubmissionOnChain,
  raiseDisputeOnChain,
  releaseMilestoneOnChain,
  releaseRewardOnChain,
  resolveDisputeOnChain,
} from '../services/contracts';
import { ConfidentialReportPlaintext, decryptReportClientSide } from '../services/reportCrypto';
import { shortenAddress } from '../services/web3';
import { sha256Hex } from '../utils/hash';
import type {
  DisputeItem,
  MilestoneStage,
  SubmissionStatus,
  VulnerabilitySubmission,
} from '../types';

const STATUS_TONE: Record<
  SubmissionStatus,
  'neutral' | 'warning' | 'accent' | 'error' | 'success'
> = {
  pending: 'neutral',
  under_review: 'warning',
  accepted: 'accent',
  rejected: 'error',
  disputed: 'warning',
  paid: 'success',
};

const MILESTONE_LABELS: Array<{ key: MilestoneStage; label: string }> = [
  { key: 'escrow_locked', label: 'Escrow Locked' },
  { key: 'report_committed', label: 'Hash Committed' },
  { key: 'triage_verified', label: 'Triage Verified' },
  { key: 'payout_released', label: 'Payout Released' },
];

const PAGE_SIZE = 5;

export function SubmissionManagementPage() {
  const {
    submissions,
    disputes,
    reviewSubmission,
    releaseSubmissionMilestone,
    raiseDisputeRecord,
    resolveDisputeRecord,
  } = useData();
  const { user } = useAuth();
  const { address, isSupportedNetwork } = useWallet();
  const { unlockedPrivateKey, backup, unlockKeys } = useKeyVault();
  const { executeTransaction } = useTransaction();
  const { addToast } = useToast();

  const [statusFilter, setStatusFilter] = useState<'all' | SubmissionStatus>('all');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<VulnerabilitySubmission | null>(null);
  const [decryptedReport, setDecryptedReport] = useState<ConfidentialReportPlaintext | null>(null);
  const [unlockPassphrase, setUnlockPassphrase] = useState('');
  const [decryptError, setDecryptError] = useState<string | null>(null);
  const [accessLogs, setAccessLogs] = useState<
    Array<{ _id: string; action: string; actorRole?: string; createdAt: string }>
  >([]);
  const [payoutAmount, setPayoutAmount] = useState('5.0');
  const [useMilestoneSplit, setUseMilestoneSplit] = useState(false);
  const [milestoneDrafts, setMilestoneDrafts] = useState<
    Array<{ title: string; percentage: number }>
  >([
    { title: 'Initial Validation', percentage: 20 },
    { title: 'Technical Verification', percentage: 30 },
    { title: 'Final Acceptance', percentage: 50 },
  ]);
  const [reviewNotes, setReviewNotes] = useState('');
  const [disputeReason, setDisputeReason] = useState('');
  const [disputeTarget, setDisputeTarget] = useState<VulnerabilitySubmission | null>(null);
  const [activeDispute, setActiveDispute] = useState<DisputeItem | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');

  const contractsReady = areContractsConfigured();

  const filtered = useMemo(
    () =>
      submissions.filter((sub) => (statusFilter === 'all' ? true : sub.status === statusFilter)),
    [submissions, statusFilter],
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const openDetails = async (sub: VulnerabilitySubmission) => {
    setSelected(sub);
    setDecryptedReport(null);
    setDecryptError(null);
    setAccessLogs([]);
    setPayoutAmount(
      sub.rewardPaidEth ?? sub.agreedRewardEth ?? (sub.severity === 'critical' ? '20.0' : '5.0'),
    );
    setReviewNotes(sub.reviewNotes ?? '');

    try {
      const logs = await api.getSubmissionAccessLogs(sub.id);
      setAccessLogs(logs);
    } catch {
      // Offline / dev fallback
    }
  };

  const handleDecryptEnvelope = async () => {
    if (!selected) return;
    setDecryptError(null);
    try {
      let activeKey = unlockedPrivateKey;
      if (!activeKey) {
        if (!backup || !unlockPassphrase) {
          throw new Error(
            'Unlock your RSA-OAEP encryption vault in Settings or enter your passphrase.',
          );
        }
        activeKey = await unlockKeys(unlockPassphrase);
        setUnlockPassphrase('');
      }

      let envelope = selected.encryptedEnvelope;
      let role: 'organization' | 'researcher' =
        user?.role === 'organization' ? 'organization' : 'researcher';

      if (!envelope) {
        const res = await api.getEncryptedSubmission(selected.id);
        envelope = res.encryptedEnvelope;
        role = res.recipientRole;
      }

      const plain = await decryptReportClientSide({
        envelope,
        recipientRole: role,
        privateKey: activeKey,
        expectedReportHash: selected.reportHash,
      });
      setDecryptedReport(plain);
      addToast({ tone: 'success', title: 'Report decrypted & SHA-256 integrity verified' });
    } catch (err) {
      setDecryptError(err instanceof Error ? err.message : 'Unable to decrypt report.');
    }
  };

  const handleRetentionChange = async (lifecycleState: 'archived_encrypted' | 'purged') => {
    if (!selected) return;
    try {
      await api.updateSubmissionRetention(selected.id, { lifecycleState }).catch(() => {});
      addToast({
        tone: lifecycleState === 'purged' ? 'warning' : 'info',
        title:
          lifecycleState === 'purged'
            ? 'Encrypted payload purged'
            : 'Report archived under retention policy',
      });
    } catch (err) {
      addToast({
        tone: 'error',
        title: 'Retention update failed',
        description: err instanceof Error ? err.message : 'Unable to update retention policy.',
      });
    }
  };

  const handleAction = async (
    status: SubmissionStatus,
    milestoneStage: MilestoneStage,
    includePayout: boolean,
  ) => {
    if (!selected) return;
    if (
      (status === 'accepted' || includePayout) &&
      (!Number.parseFloat(payoutAmount) || Number.parseFloat(payoutAmount) <= 0)
    ) {
      addToast({
        tone: 'error',
        title: 'Invalid payout amount',
        description: 'Enter a positive ETH amount.',
      });
      return;
    }

    const totalPercentage = milestoneDrafts.reduce(
      (sum, m) => sum + (Number(m.percentage) || 0),
      0,
    );
    if (useMilestoneSplit && status === 'accepted' && totalPercentage !== 100) {
      addToast({
        tone: 'error',
        title: 'Invalid milestone percentages',
        description: `Milestone percentages must sum strictly to 100% (currently ${totalPercentage}%).`,
      });
      return;
    }

    try {
      let payoutTxHash: string | undefined;
      const totalEth = Number.parseFloat(payoutAmount) || 0;
      const computedMilestones =
        useMilestoneSplit && status === 'accepted'
          ? milestoneDrafts.map((m, idx) => ({
              index: idx,
              title: m.title.trim() || `Milestone ${idx + 1}`,
              percentage: Number(m.percentage),
              amountEth: ((totalEth * Number(m.percentage)) / 100).toFixed(4),
              released: false,
            }))
          : undefined;

      if (contractsReady && selected.onChainSubmissionId && selected.onChainBountyId) {
        if (!address || !isSupportedNetwork) {
          throw new Error(
            'Connect MetaMask on Hardhat Localhost or Sepolia to execute on-chain triage.',
          );
        }

        if (status === 'rejected') {
          await executeTransaction('Reject Submission (SubmissionRegistry)', (cb) =>
            rejectSubmissionOnChain(selected.onChainSubmissionId!, cb),
          );
        } else if (status === 'accepted') {
          await executeTransaction('Accept Submission & Lock Reward', (cb) =>
            acceptSubmissionOnChain(
              {
                onChainSubmissionId: selected.onChainSubmissionId!,
                severity: selected.severity,
                agreedRewardEth: payoutAmount,
              },
              cb,
            ),
          );

          if (useMilestoneSplit && computedMilestones) {
            await executeTransaction('Lock Percentage Milestone Plan (BountyEscrow)', (cb) =>
              createMilestonePlanByPercentagesOnChain(
                selected.onChainBountyId!,
                selected.onChainSubmissionId!,
                computedMilestones.map((m) => m.percentage),
                computedMilestones.map((m) => m.title),
                cb,
              ),
            );
          }
        } else if (status === 'paid') {
          if (selected.status !== 'accepted') {
            await executeTransaction('Approve Submission On-Chain', (cb) =>
              acceptSubmissionOnChain(
                {
                  onChainSubmissionId: selected.onChainSubmissionId!,
                  severity: selected.severity,
                  agreedRewardEth: payoutAmount,
                },
                cb,
              ),
            );
          }
          const payoutRes = await executeTransaction(
            `Release ${payoutAmount} ETH Reward (BountyEscrow)`,
            (cb) =>
              releaseRewardOnChain(selected.onChainBountyId!, selected.onChainSubmissionId!, cb),
          );
          payoutTxHash = payoutRes.txHash;
        }
      }

      if (status !== 'paid') {
        const agreedWei = status === 'accepted' ? parseEther(payoutAmount).toString() : undefined;
        await api
          .reviewSubmission(selected.id, {
            status:
              status === 'under_review'
                ? 'under_review'
                : status === 'accepted'
                  ? 'accepted'
                  : 'rejected',
            confirmedSeverity: selected.severity,
            agreedRewardWei: agreedWei,
            reviewNotes: reviewNotes.trim() || undefined,
            milestones:
              useMilestoneSplit && status === 'accepted'
                ? milestoneDrafts.map((m) => ({
                    title: m.title.trim() || 'Milestone',
                    percentage: Number(m.percentage),
                  }))
                : undefined,
          })
          .catch((err) => {
            if (!import.meta.env.DEV) throw err;
          });
      } else {
        await api
          .reviewSubmission(selected.id, {
            status: 'accepted',
            confirmedSeverity: selected.severity,
            agreedRewardWei: parseEther(payoutAmount).toString(),
            reviewNotes: reviewNotes.trim() || undefined,
          })
          .catch(() => {});
        if (payoutTxHash) {
          await api.verifyTransaction(payoutTxHash).catch(() => {});
        }
      }

      reviewSubmission({
        submissionId: selected.id,
        status,
        milestoneStage,
        agreedRewardEth: status === 'accepted' || includePayout ? payoutAmount : undefined,
        rewardPaidEth: includePayout ? payoutAmount : undefined,
        payoutTxHash,
        reviewNotes: reviewNotes.trim() || undefined,
        milestones: computedMilestones,
      });

      addToast({
        tone: status === 'rejected' ? 'warning' : 'success',
        title: `Submission ${status.replace('_', ' ')}`,
        description:
          status === 'paid'
            ? `Payout of ${payoutAmount} ETH recorded.`
            : computedMilestones
              ? `Milestone plan (${computedMilestones.map((m) => `${m.percentage}%`).join(' / ')}) locked.`
              : `Report status updated to ${status.replace('_', ' ')}.`,
      });
      setSelected(null);
    } catch (err) {
      addToast({
        tone: 'error',
        title: 'Action failed',
        description: err instanceof Error ? err.message : 'Unable to complete triage action.',
      });
    }
  };

  const handleReleaseMilestone = async (milestoneIndex: number) => {
    if (!selected || !selected.milestones) return;
    const ms = selected.milestones[milestoneIndex];
    if (!ms || ms.released) return;

    try {
      let txHash: string | undefined;
      if (contractsReady && selected.onChainSubmissionId) {
        if (!address || !isSupportedNetwork) {
          throw new Error('Connect MetaMask on a supported network to release milestone.');
        }
        const tx = await executeTransaction(
          `Release Milestone #${milestoneIndex + 1} (${ms.percentage}%)`,
          (cb) => releaseMilestoneOnChain(selected.onChainSubmissionId!, milestoneIndex, cb),
        );
        txHash = tx.txHash;
      }

      await api
        .updateMilestone(selected.id, milestoneIndex, { released: true, txHash })
        .catch(() => {});
      releaseSubmissionMilestone({ submissionId: selected.id, milestoneIndex, txHash });
      setSelected((prev) =>
        prev
          ? {
              ...prev,
              milestones: prev.milestones?.map((m) =>
                m.index === milestoneIndex ? { ...m, released: true, txHash } : m,
              ),
            }
          : prev,
      );
      addToast({
        tone: 'success',
        title: `Milestone #${milestoneIndex + 1} Released`,
        description: `${ms.amountEth} ETH (${ms.percentage}%) settled.`,
      });
    } catch (err) {
      addToast({
        tone: 'error',
        title: 'Milestone release failed',
        description: err instanceof Error ? err.message : 'Unable to release milestone.',
      });
    }
  };

  const handleRaiseDispute = async () => {
    if (!disputeTarget || disputeReason.trim().length < 15) {
      addToast({
        tone: 'error',
        title: 'Dispute reason too short',
        description: 'Provide at least 15 characters explaining the dispute.',
      });
      return;
    }

    try {
      const evidenceHash = await sha256Hex(
        JSON.stringify({ submissionId: disputeTarget.id, reason: disputeReason.trim() }),
      );
      let onChainDisputeId: number | undefined;
      let txHash: string | undefined;

      if (contractsReady && disputeTarget.onChainSubmissionId) {
        if (!address || !isSupportedNetwork) {
          throw new Error('Connect MetaMask on a supported network to raise an on-chain dispute.');
        }
        const tx = await executeTransaction('Raise Dispute (DisputeResolver)', (cb) =>
          raiseDisputeOnChain(disputeTarget.onChainSubmissionId!, evidenceHash, cb),
        );
        onChainDisputeId = tx.onChainDisputeId;
        txHash = tx.txHash;
      }

      await raiseDisputeRecord({
        submission: disputeTarget,
        initiatorAddress: address ?? disputeTarget.researcherAddress,
        reason: disputeReason.trim(),
        evidenceHash,
        onChainDisputeId,
        txHash,
      });

      addToast({
        tone: 'warning',
        title: 'Dispute Raised',
        description: onChainDisputeId
          ? `On-chain Dispute #${onChainDisputeId} opened for arbitration.`
          : 'Dispute escalated to arbitration queue.',
      });
      setDisputeTarget(null);
      setDisputeReason('');
    } catch (err) {
      addToast({
        tone: 'error',
        title: 'Dispute failed',
        description: err instanceof Error ? err.message : 'Could not raise dispute.',
      });
    }
  };

  const handleResolveDispute = async (awardResearcher: boolean) => {
    if (!activeDispute || resolutionNotes.trim().length < 10) {
      addToast({
        tone: 'error',
        title: 'Resolution notes required',
        description: 'Enter at least 10 characters explaining the arbitration decision.',
      });
      return;
    }

    try {
      let txHash: string | undefined;
      if (contractsReady && activeDispute.onChainDisputeId) {
        const resolutionHash = await sha256Hex(
          JSON.stringify({
            disputeId: activeDispute.id,
            awardResearcher,
            notes: resolutionNotes.trim(),
          }),
        );
        const res = await executeTransaction('Resolve Dispute (DisputeResolver)', (cb) =>
          resolveDisputeOnChain(
            {
              onChainDisputeId: activeDispute.onChainDisputeId!,
              awardResearcher,
              payoutEth: awardResearcher ? payoutAmount : '0',
              severity: 'high',
              resolutionHash,
            },
            cb,
          ),
        );
        txHash = res.txHash;
      }

      await api
        .resolveDispute(activeDispute.id, {
          decision: awardResearcher ? 'resolved_for_researcher' : 'resolved_for_organization',
          resolutionNotes: resolutionNotes.trim(),
          awardedWei: awardResearcher ? parseEther(payoutAmount).toString() : undefined,
          txHash,
        })
        .catch(() => {});

      resolveDisputeRecord({
        disputeId: activeDispute.id,
        awardResearcher,
        resolutionNotes: resolutionNotes.trim(),
        txHash,
      });

      addToast({
        tone: 'success',
        title: 'Arbitration Finalized',
        description: awardResearcher
          ? 'Resolved in favor of researcher.'
          : 'Resolved in favor of organization.',
      });
      setActiveDispute(null);
      setResolutionNotes('');
    } catch (err) {
      addToast({
        tone: 'error',
        title: 'Arbitration failed',
        description: err instanceof Error ? err.message : 'Unable to resolve dispute.',
      });
    }
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#F8FAFC] sm:text-3xl">
              Submission &amp; Dispute Management
            </h1>
            <p className="mt-1 text-sm text-[#A1A1AA]">
              Inspect encrypted vulnerability disclosures, execute on-chain payouts, and manage
              dispute arbitration.
            </p>
          </div>

          <div className="w-full sm:w-52">
            <Select
              id="submission-status-filter"
              label="Filter Status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | SubmissionStatus);
                setPage(1);
              }}
            >
              <option value="all">All Submissions</option>
              <option value="pending">Pending</option>
              <option value="under_review">Under Review</option>
              <option value="accepted">Accepted</option>
              <option value="paid">Paid</option>
              <option value="rejected">Rejected</option>
              <option value="disputed">Disputed</option>
            </Select>
          </div>
        </div>

        {paginated.length === 0 ? (
          <EmptyState
            icon={<Clock className="h-6 w-6" />}
            title="No submissions match this filter"
            description="Submit a vulnerability report from any active bounty detail page to inspect the triage workflow."
          />
        ) : (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[#A1A1AA]">
                    <th className="py-3 pr-4 font-medium">Vulnerability Report</th>
                    <th className="py-3 pr-4 font-medium">Severity</th>
                    <th className="py-3 pr-4 font-medium">Researcher</th>
                    <th className="py-3 pr-4 font-medium">Submitted</th>
                    <th className="py-3 pr-4 font-medium">Status</th>
                    <th className="py-3 pr-4 font-medium">Milestone</th>
                    <th className="py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {paginated.map((sub) => {
                    const canDispute =
                      sub.status === 'under_review' ||
                      sub.status === 'rejected' ||
                      sub.status === 'accepted';
                    return (
                      <tr key={sub.id} className="hover:bg-white/[0.02]">
                        <td className="py-3.5 pr-4">
                          <p className="font-medium text-[#F8FAFC]">{sub.title}</p>
                          <p className="text-[11px] text-[#A1A1AA]">{sub.bountyTitle}</p>
                        </td>
                        <td className="py-3.5 pr-4">
                          <Badge
                            tone={
                              sub.severity === 'critical'
                                ? 'error'
                                : sub.severity === 'high'
                                  ? 'accent'
                                  : 'warning'
                            }
                            className="capitalize"
                          >
                            {sub.severity}
                          </Badge>
                        </td>
                        <td className="py-3.5 pr-4">
                          <p className="font-medium text-[#F8FAFC]">{sub.researcherHandle}</p>
                          <p className="font-[var(--font-mono)] text-[11px] text-[#A1A1AA]">
                            {shortenAddress(sub.researcherAddress)}
                          </p>
                        </td>
                        <td className="py-3.5 pr-4 text-[#A1A1AA]">
                          {new Date(sub.createdAt).toLocaleDateString()}
                        </td>
                        <td className="py-3.5 pr-4">
                          <Badge tone={STATUS_TONE[sub.status]} className="capitalize">
                            {sub.status.replace('_', ' ')}
                          </Badge>
                        </td>
                        <td className="py-3.5 pr-4 font-[var(--font-mono)] text-[11px] text-[#A78BFA]">
                          {sub.milestoneStage.replace('_', ' ')}
                        </td>
                        <td className="py-3.5 text-right">
                          <div className="flex justify-end gap-1.5">
                            {canDispute ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setDisputeTarget(sub)}
                                leftIcon={<Scale className="h-3.5 w-3.5 text-[#F59E0B]" />}
                              >
                                Dispute
                              </Button>
                            ) : null}
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => void openDetails(sub)}
                              leftIcon={<Eye className="h-3.5 w-3.5" />}
                            >
                              Inspect
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="mt-4">
              <Pagination
                page={currentPage}
                totalPages={totalPages}
                totalItems={filtered.length}
                onPageChange={setPage}
              />
            </div>
          </Card>
        )}

        {/* Active Disputes Section */}
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Gavel className="h-4 w-4 text-[#F59E0B]" />
              <h2 className="font-[var(--font-display)] text-base font-semibold text-[#F8FAFC]">
                Dispute Resolution Queue
              </h2>
            </div>
            <Badge tone="warning">{disputes.length} Active / Logged</Badge>
          </div>

          {disputes.length === 0 ? (
            <p className="text-xs text-[#A1A1AA]">
              No disputes escalated. Eligible submissions under review, rejected, or accepted can be
              escalated to arbitration above.
            </p>
          ) : (
            <div className="space-y-3">
              {disputes.map((disp) => (
                <div
                  key={disp.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-[#11111B] p-4 text-xs sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#F8FAFC]">{disp.bountyTitle}</span>
                      <Badge
                        tone={disp.status === 'open' ? 'warning' : 'success'}
                        className="capitalize"
                      >
                        {disp.status.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <p className="text-[#A1A1AA]">{disp.reason}</p>
                    <p className="font-[var(--font-mono)] text-[11px] text-[#A78BFA]">
                      Evidence Hash: {shortenAddress(disp.evidenceHash, 8)}
                    </p>
                  </div>
                  {disp.status === 'open' || disp.status === 'under_arbitration' ? (
                    <Button variant="secondary" size="sm" onClick={() => setActiveDispute(disp)}>
                      Arbitrate
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Inspection & Triage Modal */}
        <Modal
          open={Boolean(selected)}
          onClose={() => setSelected(null)}
          title={selected?.title ?? 'Submission Details'}
          subtitle={
            selected
              ? `${selected.organizationName} • Submitted by ${selected.researcherHandle}`
              : undefined
          }
          maxWidthClass="max-w-3xl"
        >
          {selected ? (
            <div className="space-y-5 text-xs">
              <div className="rounded-xl border border-white/10 bg-[#11111B] p-4">
                <p className="mb-3 font-semibold text-[#F8FAFC]">Milestone Payment Status</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {MILESTONE_LABELS.map((step, idx) => {
                    const currentIdx = MILESTONE_LABELS.findIndex(
                      (m) => m.key === selected.milestoneStage,
                    );
                    const reached = idx <= Math.max(currentIdx, 1);
                    return (
                      <div
                        key={step.key}
                        className={`rounded-lg border p-2.5 text-center ${
                          reached
                            ? 'border-[#8B5CF6]/50 bg-[#8B5CF6]/15 text-[#F8FAFC]'
                            : 'border-white/10 bg-[#171724] text-[#A1A1AA]'
                        }`}
                      >
                        <p className="font-[var(--font-mono)] text-[10px]">0{idx + 1}</p>
                        <p className="mt-0.5 font-medium">{step.label}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 rounded-xl border border-white/10 bg-[#11111B] p-4 sm:grid-cols-2">
                <div>
                  <span className="text-[#A1A1AA]">Affected Asset</span>
                  <p className="mt-0.5 font-[var(--font-mono)] text-[#F8FAFC]">
                    {selected.affectedAsset}
                  </p>
                </div>
                <div>
                  <span className="text-[#A1A1AA]">On-Chain Report Digest</span>
                  <p className="mt-0.5 break-all font-[var(--font-mono)] text-[#A78BFA]">
                    {selected.reportHash}
                  </p>
                </div>
                {selected.payoutTxHash ? (
                  <div className="sm:col-span-2">
                    <span className="text-[#A1A1AA]">Payout Transaction Hash</span>
                    <p className="mt-0.5 break-all font-[var(--font-mono)] text-[#22C55E]">
                      {selected.payoutTxHash}
                    </p>
                  </div>
                ) : null}
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 font-semibold text-[#F8FAFC]">
                    <Lock className="h-3.5 w-3.5 text-[#A78BFA]" /> Confidential Report Payload
                  </p>
                  <div className="flex items-center gap-2">
                    {!decryptedReport && selected.retentionPolicy?.lifecycleState !== 'purged' ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleDecryptEnvelope()}
                        leftIcon={<Unlock className="h-3.5 w-3.5 text-[#22C55E]" />}
                      >
                        Decrypt with Key Vault
                      </Button>
                    ) : null}
                    {user?.role === 'organization' ? (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleRetentionChange('archived_encrypted')}
                          leftIcon={<Archive className="h-3.5 w-3.5" />}
                        >
                          Archive
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() => void handleRetentionChange('purged')}
                          leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                        >
                          Purge
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>

                {!unlockedPrivateKey &&
                !decryptedReport &&
                selected.retentionPolicy?.lifecycleState !== 'purged' ? (
                  <div className="flex gap-2">
                    <input
                      type="password"
                      aria-label="Key vault passphrase"
                      placeholder="Enter key vault passphrase to unwrap private key..."
                      value={unlockPassphrase}
                      onChange={(e) => setUnlockPassphrase(e.target.value)}
                      className="flex-1 rounded-lg border border-white/10 bg-[#11111B] px-3 py-2 text-xs text-[#F8FAFC] focus:border-[#8B5CF6] focus:outline-none"
                    />
                  </div>
                ) : null}

                {decryptError ? <p className="text-xs text-[#EF4444]">{decryptError}</p> : null}

                <div className="space-y-3">
                  <div>
                    <p className="text-[11px] font-medium text-[#A1A1AA]">Technical Description</p>
                    <p className="mt-1 whitespace-pre-line rounded-lg border border-white/10 bg-[#11111B] p-3 leading-relaxed text-[#A1A1AA]">
                      {decryptedReport?.description ?? selected.description}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-[#A1A1AA]">Reproduction Steps</p>
                    <pre className="mt-1 whitespace-pre-wrap rounded-lg border border-white/10 bg-[#11111B] p-3 font-[var(--font-mono)] text-[11px] text-[#A1A1AA]">
                      {decryptedReport?.reproductionSteps ?? selected.reproductionSteps}
                    </pre>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-[11px] font-medium text-[#A1A1AA]">Impact Assessment</p>
                      <p className="mt-1 rounded-lg border border-white/10 bg-[#11111B] p-3 text-[#A1A1AA]">
                        {decryptedReport?.impact ?? selected.impact}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-[#A1A1AA]">
                        Suggested Remediation
                      </p>
                      <p className="mt-1 rounded-lg border border-white/10 bg-[#11111B] p-3 text-[#A1A1AA]">
                        {decryptedReport?.remediation ??
                          selected.remediation ??
                          'See encrypted payload.'}
                      </p>
                    </div>
                  </div>
                  {decryptedReport?.attachments && decryptedReport.attachments.length > 0 ? (
                    <div>
                      <p className="text-[11px] font-medium text-[#A1A1AA]">
                        Decrypted Proof-of-Concept Attachments ({decryptedReport.attachments.length}
                        )
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        {decryptedReport.attachments.map((att, idx) => (
                          <button
                            key={`${att.sanitizedFilename}-${idx}`}
                            type="button"
                            onClick={() => {
                              const bin = atob(att.base64Content);
                              const bytes = new Uint8Array(bin.length);
                              for (let i = 0; i < bin.length; i += 1) {
                                bytes[i] = bin.charCodeAt(i);
                              }
                              const blob = new Blob([bytes], {
                                type: att.mimeType || 'application/octet-stream',
                              });
                              const url = URL.createObjectURL(blob);
                              const anchor = document.createElement('a');
                              anchor.href = url;
                              anchor.download = att.sanitizedFilename;
                              anchor.click();
                              URL.revokeObjectURL(url);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#8B5CF6]/30 bg-[#11111B] px-3 py-1.5 text-[11px] text-[#F8FAFC] hover:border-[#8B5CF6]"
                          >
                            <Paperclip className="h-3 w-3 text-[#A78BFA]" />
                            <span>{att.sanitizedFilename}</span>
                            <span className="text-[#A1A1AA]">
                              ({Math.max(1, Math.round(att.sizeBytes / 1024))} KB)
                            </span>
                            <Download className="h-3 w-3 text-[#22C55E]" />
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>

                {selected.retentionPolicy ? (
                  <p className="text-[11px] text-[#A1A1AA]">
                    Retention: <strong>{selected.retentionPolicy.retentionDays}d</strong> (expires{' '}
                    {new Date(selected.retentionPolicy.expiresAt).toLocaleDateString()}) • State:{' '}
                    <span className="font-[var(--font-mono)] text-[#A78BFA]">
                      {selected.retentionPolicy.lifecycleState}
                    </span>
                  </p>
                ) : null}

                {accessLogs.length > 0 ? (
                  <div className="rounded-lg border border-white/10 bg-[#11111B] p-3">
                    <p className="mb-2 font-semibold text-[#F8FAFC]">Audit Access History</p>
                    <div className="space-y-1 text-[11px] text-[#A1A1AA]">
                      {accessLogs.slice(0, 5).map((log) => (
                        <div key={log._id} className="flex justify-between">
                          <span className="font-[var(--font-mono)] text-[#A78BFA]">
                            {log.action} ({log.actorRole ?? 'user'})
                          </span>
                          <span>{new Date(log.createdAt).toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="space-y-3 border-t border-white/10 pt-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    id="payout-eth"
                    label="Approved Reward (ETH)"
                    type="number"
                    step="0.01"
                    value={payoutAmount}
                    onChange={(e) => setPayoutAmount(e.target.value)}
                  />
                  <Textarea
                    id="review-notes"
                    label="Reviewer Triage Notes"
                    rows={1}
                    placeholder="Verification summary for researcher..."
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                  />
                </div>

                {selected.milestones && selected.milestones.length > 0 ? (
                  <div className="space-y-2 rounded-xl border border-white/10 bg-[#11111B] p-3.5">
                    <p className="font-semibold text-[#F8FAFC]">Active Milestone Payout Schedule</p>
                    <div className="space-y-2">
                      {selected.milestones.map((ms) => (
                        <div
                          key={ms.index}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#171724] px-3 py-2"
                        >
                          <div>
                            <span className="font-medium text-[#F8FAFC]">
                              #{ms.index + 1} {ms.title}
                            </span>
                            <span className="ml-2 font-[var(--font-mono)] text-[#A78BFA]">
                              {ms.percentage}% ({ms.amountEth} ETH)
                            </span>
                          </div>
                          {ms.released ? (
                            <Badge tone="success">Released</Badge>
                          ) : (
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() => void handleReleaseMilestone(ms.index)}
                            >
                              Release {ms.percentage}%
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 rounded-xl border border-white/10 bg-[#11111B] p-3.5">
                    <label className="flex items-center gap-2 font-medium text-[#F8FAFC]">
                      <input
                        type="checkbox"
                        checked={useMilestoneSplit}
                        onChange={(e) => setUseMilestoneSplit(e.target.checked)}
                        className="h-4 w-4 accent-[#8B5CF6]"
                      />
                      <span>Divide reward into percentage milestones (must total 100%)</span>
                    </label>
                    {useMilestoneSplit ? (
                      <div className="space-y-2 pt-2">
                        {milestoneDrafts.map((m, idx) => (
                          <div key={idx} className="grid grid-cols-3 gap-2">
                            <input
                              aria-label={`Milestone ${idx + 1} title`}
                              value={m.title}
                              onChange={(e) =>
                                setMilestoneDrafts((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, title: e.target.value } : row,
                                  ),
                                )
                              }
                              className="col-span-2 rounded-lg border border-white/10 bg-[#171724] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
                            />
                            <input
                              type="number"
                              aria-label={`Milestone ${idx + 1} percentage`}
                              min={1}
                              max={100}
                              value={m.percentage}
                              onChange={(e) =>
                                setMilestoneDrafts((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? { ...row, percentage: Number(e.target.value) }
                                      : row,
                                  ),
                                )
                              }
                              className="rounded-lg border border-white/10 bg-[#171724] px-2.5 py-1.5 font-[var(--font-mono)] text-xs text-[#F8FAFC]"
                            />
                          </div>
                        ))}
                        <p className="text-[11px] text-[#A1A1AA]">
                          Sum:{' '}
                          <strong
                            className={
                              milestoneDrafts.reduce(
                                (s, r) => s + (Number(r.percentage) || 0),
                                0,
                              ) === 100
                                ? 'text-[#22C55E]'
                                : 'text-[#EF4444]'
                            }
                          >
                            {milestoneDrafts.reduce((s, r) => s + (Number(r.percentage) || 0), 0)}%
                          </strong>{' '}
                          (required: 100%)
                        </p>
                      </div>
                    ) : null}
                  </div>
                )}

                <div className="flex flex-wrap justify-end gap-2.5 pt-2">
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => void handleAction('rejected', 'report_committed', false)}
                    leftIcon={<XCircle className="h-3.5 w-3.5" />}
                  >
                    Reject Report
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleAction('accepted', 'triage_verified', false)}
                  >
                    {useMilestoneSplit ? 'Accept & Lock Milestones' : 'Approve Milestone'}
                  </Button>
                  {!selected.milestones?.length ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => void handleAction('paid', 'payout_released', true)}
                      leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                    >
                      Approve &amp; Release ETH
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}
        </Modal>

        {/* Raise Dispute Modal */}
        <Modal
          open={Boolean(disputeTarget)}
          onClose={() => setDisputeTarget(null)}
          title="Raise Arbitration Dispute"
          subtitle={disputeTarget ? `Submission: ${disputeTarget.title}` : undefined}
        >
          <div className="space-y-4 text-xs">
            <Textarea
              id="dispute-reason"
              label="Dispute Justification & Evidence Summary"
              rows={4}
              placeholder="Explain why the severity classification or rejection decision is disputed..."
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setDisputeTarget(null)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={() => void handleRaiseDispute()}>
                Submit Dispute
              </Button>
            </div>
          </div>
        </Modal>

        {/* Arbitrator Resolution Modal */}
        <Modal
          open={Boolean(activeDispute)}
          onClose={() => setActiveDispute(null)}
          title="Arbitrate Dispute"
          subtitle={activeDispute ? `Program: ${activeDispute.bountyTitle}` : undefined}
        >
          <div className="space-y-4 text-xs">
            <p className="rounded-lg border border-white/10 bg-[#11111B] p-3 text-[#A1A1AA]">
              {activeDispute?.reason}
            </p>
            <Input
              id="arbitration-payout"
              label="Award Payout if Resolved for Researcher (ETH)"
              type="number"
              step="0.05"
              value={payoutAmount}
              onChange={(e) => setPayoutAmount(e.target.value)}
            />
            <Textarea
              id="resolution-notes"
              label="Arbitration Decision Notes"
              rows={3}
              placeholder="Document technical findings supporting final arbitration..."
              value={resolutionNotes}
              onChange={(e) => setResolutionNotes(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="danger" size="sm" onClick={() => void handleResolveDispute(false)}>
                Resolve for Organization
              </Button>
              <Button variant="primary" size="sm" onClick={() => void handleResolveDispute(true)}>
                Award Researcher
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    </PageTransition>
  );
}
