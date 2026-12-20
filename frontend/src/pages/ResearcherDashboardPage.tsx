import { Award, CheckCircle2, Clock, Coins, FileText, Radio, Shield, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BountyCard } from '../components/bounty/BountyCard';
import { PageTransition } from '../components/layout/PageTransition';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { BarTelemetryChart, ChartDatum } from '../components/ui/Charts';
import { Card } from '../components/ui/Card';
import { areContractsConfigured } from '../config/contracts';
import { useAuth } from '../context/authContext';
import { useData } from '../context/dataContext';
import { useContractEvents } from '../hooks/useContractEvents';
import { useWallet } from '../hooks/useWallet';
import { useRouter } from '../router/routerContext';
import { api } from '../services/api';
import { getResearcherReputationOnChain } from '../services/contracts';
import type { SubmissionStatus } from '../types';

const SEVERITY_POINTS: Record<'low' | 'medium' | 'high' | 'critical', number> = {
  low: 10,
  medium: 25,
  high: 50,
  critical: 100,
};

const statusTone: Record<SubmissionStatus, 'neutral' | 'warning' | 'success' | 'error' | 'accent'> =
  {
    pending: 'neutral',
    under_review: 'warning',
    accepted: 'accent',
    rejected: 'error',
    disputed: 'warning',
    paid: 'success',
  };

const EARNINGS_HISTORY: ChartDatum[] = [
  { label: 'Jul', value: 4.5 },
  { label: 'Aug', value: 8.2 },
  { label: 'Sep', value: 3.0 },
  { label: 'Oct', value: 14.5 },
  { label: 'Nov', value: 11.2 },
  { label: 'Dec', value: 24.0 },
];

export function ResearcherDashboardPage() {
  const { user } = useAuth();
  const { address, chainId } = useWallet();
  const { bounties, submissions, badges } = useData();
  const { events } = useContractEvents(chainId);
  const { navigate } = useRouter();
  const [onChainRep, setOnChainRep] = useState<{
    points: number;
    acceptedReports: number;
    rejectedReports: number;
    completedMilestones: number;
    totalRewardsEth: string;
    rankTier: string;
  } | null>(null);
  const [backendRep, setBackendRep] = useState<{
    rank: number;
    rankTier: string;
    points: number;
    acceptedReports: number;
    rejectedReports: number;
    completedMilestones: number;
    totalRewardsEth: string;
  } | null>(null);

  useEffect(() => {
    if (address && areContractsConfigured()) {
      void getResearcherReputationOnChain(address)
        .then((res) => setOnChainRep(res))
        .catch(() => setOnChainRep(null));
    }

    const identifier = address ?? user?.id;
    if (identifier) {
      void api
        .getResearcherReputation(identifier)
        .then((res) => setBackendRep(res))
        .catch(() => setBackendRep(null));
    }
  }, [address, user?.id]);

  const totalSubmissions = submissions.length;
  const derivedAccepted = submissions.filter((s) => s.status === 'accepted' || s.status === 'paid');
  const acceptedReports =
    onChainRep?.acceptedReports ?? backendRep?.acceptedReports ?? derivedAccepted.length;
  const rejectedReports =
    onChainRep?.rejectedReports ??
    backendRep?.rejectedReports ??
    submissions.filter((s) => s.status === 'rejected').length;
  const completedMilestones =
    onChainRep?.completedMilestones ??
    backendRep?.completedMilestones ??
    submissions.reduce((sum, s) => sum + (s.milestones?.filter((m) => m.released).length ?? 0), 0);

  const totalEarnings =
    onChainRep?.totalRewardsEth ??
    backendRep?.totalRewardsEth ??
    submissions
      .reduce((sum, item) => sum + (Number.parseFloat(item.rewardPaidEth ?? '0') || 0), 0)
      .toFixed(4);

  const derivedPoints = derivedAccepted.reduce((sum, s) => sum + SEVERITY_POINTS[s.severity], 0);
  const reputationScore = onChainRep?.points ?? backendRep?.points ?? derivedPoints;
  const rankTier =
    onChainRep?.rankTier ?? backendRep?.rankTier ?? (reputationScore > 0 ? 'Sentinel' : 'Unranked');

  return (
    <PageTransition>
      <div className="space-y-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <Badge tone="accent">Researcher Workspace</Badge>
            <h1 className="mt-2 font-[var(--font-display)] text-2xl font-bold text-[#F8FAFC] sm:text-3xl">
              Welcome back, {user?.handle ?? 'Researcher'}
            </h1>
            <p className="mt-1 text-xs text-[#A1A1AA]">
              Track encrypted disclosures, verified payouts, and on-chain reputation milestones.
            </p>
          </div>
          <Button variant="primary" size="md" onClick={() => navigate('/bounties')}>
            Hunt Active Bounties
          </Button>
        </div>

        {/* KPI Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            {
              label: 'Total Earnings',
              value: `${totalEarnings} ETH`,
              icon: <Coins className="h-4 w-4 text-[#22C55E]" />,
              accent: true,
            },
            {
              label: 'Total Submissions',
              value: String(totalSubmissions),
              icon: <FileText className="h-4 w-4 text-[#A78BFA]" />,
            },
            {
              label: 'Accepted / Rejected',
              value: `${acceptedReports} / ${rejectedReports}`,
              icon: <CheckCircle2 className="h-4 w-4 text-[#22C55E]" />,
            },
            {
              label: 'Milestones Done',
              value: String(completedMilestones),
              icon: <Clock className="h-4 w-4 text-[#F59E0B]" />,
            },
            {
              label: `Reputation (${rankTier})`,
              value: `${reputationScore.toLocaleString()} pts`,
              icon: <Trophy className="h-4 w-4 text-[#8B5CF6]" />,
            },
          ].map((kpi) => (
            <Card key={kpi.label} glow={kpi.accent}>
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>{kpi.label}</span>
                {kpi.icon}
              </div>
              <p className="mt-2.5 font-[var(--font-display)] text-2xl font-bold text-[#F8FAFC]">
                {kpi.value}
              </p>
            </Card>
          ))}
        </div>

        {/* Charts + Recent Activity */}
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-[var(--font-display)] text-base font-semibold text-[#F8FAFC]">
                  Earnings History (ETH)
                </h2>
                <p className="text-xs text-[#A1A1AA]">
                  Monthly settled rewards across verified disclosures
                </p>
              </div>
              <Badge tone="success">6M Telemetry</Badge>
            </div>
            <BarTelemetryChart data={EARNINGS_HISTORY} unit="ETH" />
          </Card>

          <Card>
            <h2 className="font-[var(--font-display)] text-base font-semibold text-[#F8FAFC]">
              Recent Activity
            </h2>
            <div className="mt-4 space-y-3">
              {submissions.slice(0, 4).map((sub) => (
                <div
                  key={sub.id}
                  className="rounded-xl border border-white/10 bg-[#11111B] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#F8FAFC] line-clamp-1">{sub.title}</span>
                    <Badge tone={statusTone[sub.status]} className="capitalize">
                      {sub.status}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[11px] text-[#A1A1AA]">
                    {sub.organizationName} • {new Date(sub.updatedAt).toLocaleDateString()}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Active Submissions */}
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-[var(--font-display)] text-base font-semibold text-[#F8FAFC]">
              Active Submissions
            </h2>
            <Button variant="ghost" size="sm" onClick={() => navigate('/submissions')}>
              Manage All
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[#A1A1AA]">
                  <th className="py-2.5 pr-4 font-medium">Report Title</th>
                  <th className="py-2.5 pr-4 font-medium">Program</th>
                  <th className="py-2.5 pr-4 font-medium">Severity</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 font-medium text-right">Reward</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {submissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-4 font-medium text-[#F8FAFC]">{sub.title}</td>
                    <td className="py-3 pr-4 text-[#A1A1AA]">{sub.organizationName}</td>
                    <td className="py-3 pr-4">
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
                    <td className="py-3 pr-4">
                      <Badge tone={statusTone[sub.status]} className="capitalize">
                        {sub.status}
                      </Badge>
                    </td>
                    <td className="py-3 text-right font-[var(--font-mono)] text-[#22C55E]">
                      {sub.rewardPaidEth ? `${sub.rewardPaidEth} ETH` : 'Pending'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Achievement Badges */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-[#A78BFA]" />
            <h2 className="font-[var(--font-display)] text-lg font-semibold text-[#F8FAFC]">
              Achievement Badges
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {badges.map((badge) => (
              <Card
                key={badge.id}
                glow={badge.unlocked}
                className={badge.unlocked ? '' : 'opacity-60'}
              >
                <div className="flex items-center justify-between">
                  <Shield className="h-5 w-5 text-[#A78BFA]" />
                  <Badge tone={badge.unlocked ? 'success' : 'neutral'}>
                    {badge.unlocked ? 'Unlocked' : 'Locked'}
                  </Badge>
                </div>
                <h3 className="mt-3 text-sm font-semibold text-[#F8FAFC]">{badge.name}</h3>
                <p className="mt-1 text-xs text-[#A1A1AA]">{badge.description}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* Available Bounties */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-[var(--font-display)] text-lg font-semibold text-[#F8FAFC]">
              Available Bounties
            </h2>
            <Button variant="secondary" size="sm" onClick={() => navigate('/bounties')}>
              Full Marketplace
            </Button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {bounties.slice(0, 2).map((bounty) => (
              <BountyCard key={bounty._id} program={bounty} />
            ))}
          </div>
        </section>

        {/* Live Contract Event Stream */}
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-[#22C55E]" />
              <h2 className="font-[var(--font-display)] text-base font-semibold text-[#F8FAFC]">
                Live On-Chain Event Feed
              </h2>
            </div>
            <Badge tone={areContractsConfigured() ? 'success' : 'neutral'}>
              {areContractsConfigured() ? 'Listeners Active' : 'Contracts Unconfigured'}
            </Badge>
          </div>
          {events.length === 0 ? (
            <p className="text-xs text-[#A1A1AA]">
              Listening for BountyCreated, FundsDeposited, SubmissionCreated,
              SubmissionStatusChanged, RewardReleased, ReputationUpdated, DisputeCreated, and
              DisputeResolved events.
            </p>
          ) : (
            <div className="space-y-2">
              {events.slice(0, 5).map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#11111B] px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-[var(--font-mono)] text-[#A78BFA]">{ev.eventName}</span>
                    <span className="ml-2 text-[#F8FAFC]">{ev.summary}</span>
                  </div>
                  <span className="font-[var(--font-mono)] text-[11px] text-[#A1A1AA]">
                    {new Date(ev.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </PageTransition>
  );
}
