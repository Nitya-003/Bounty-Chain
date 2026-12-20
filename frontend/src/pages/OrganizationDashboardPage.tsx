import { Activity, Building2, Coins, FileWarning, Plus, ShieldCheck } from 'lucide-react';
import { PageTransition } from '../components/layout/PageTransition';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { BarTelemetryChart, ChartDatum } from '../components/ui/Charts';
import { Card } from '../components/ui/Card';
import { useAuth } from '../context/authContext';
import { useData } from '../context/dataContext';
import { useRouter } from '../router/routerContext';

const CAMPAIGN_PERFORMANCE: ChartDatum[] = [
  { label: 'Jul', value: 12, secondaryValue: 4 },
  { label: 'Aug', value: 19, secondaryValue: 7 },
  { label: 'Sep', value: 14, secondaryValue: 5 },
  { label: 'Oct', value: 26, secondaryValue: 9 },
  { label: 'Nov', value: 22, secondaryValue: 8 },
  { label: 'Dec', value: 31, secondaryValue: 11 },
];

export function OrganizationDashboardPage() {
  const { user } = useAuth();
  const { bounties, submissions } = useData();
  const { navigate } = useRouter();

  const activeCampaigns = bounties.filter((b) => b.status === 'active').length;
  const totalFundedEth = bounties
    .reduce((sum, b) => sum + (Number.parseFloat(b.escrowBalanceEth) || 0), 0)
    .toFixed(1);
  const totalDistributedEth = submissions
    .reduce((sum, s) => sum + (Number.parseFloat(s.rewardPaidEth ?? '0') || 0), 0)
    .toFixed(1);
  const pendingReports = submissions.filter(
    (s) => s.status === 'pending' || s.status === 'under_review',
  ).length;

  return (
    <PageTransition>
      <div className="space-y-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <Badge tone="accent">Organization Command Center</Badge>
            <h1 className="mt-2 font-[var(--font-display)] text-2xl font-bold text-[#F8FAFC] sm:text-3xl">
              {user?.organizationName ?? user?.handle ?? 'Security Sponsor'}
            </h1>
            <p className="mt-1 text-xs text-[#A1A1AA]">
              Manage funded escrow pools, review incoming disclosures, and release milestone
              rewards.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="secondary" size="md" onClick={() => navigate('/submissions')}>
              Review Submissions
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => navigate('/create-bounty')}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Create Bounty
            </Button>
          </div>
        </div>

        {/* Metrics */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            {
              label: 'Total Funded Escrow',
              value: `${totalFundedEth} ETH`,
              icon: <ShieldCheck className="h-4 w-4 text-[#A78BFA]" />,
              glow: true,
            },
            {
              label: 'Rewards Distributed',
              value: `${totalDistributedEth} ETH`,
              icon: <Coins className="h-4 w-4 text-[#22C55E]" />,
            },
            {
              label: 'Active Campaigns',
              value: String(activeCampaigns),
              icon: <Building2 className="h-4 w-4 text-[#8B5CF6]" />,
            },
            {
              label: 'Submissions Received',
              value: String(submissions.length),
              icon: <Activity className="h-4 w-4 text-[#A78BFA]" />,
            },
            {
              label: 'Pending Reports',
              value: String(pendingReports),
              icon: <FileWarning className="h-4 w-4 text-[#F59E0B]" />,
            },
          ].map((metric) => (
            <Card key={metric.label} glow={metric.glow}>
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>{metric.label}</span>
                {metric.icon}
              </div>
              <p className="mt-2.5 font-[var(--font-display)] text-2xl font-bold text-[#F8FAFC]">
                {metric.value}
              </p>
            </Card>
          ))}
        </div>

        {/* Charts + Activity */}
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-[var(--font-display)] text-base font-semibold text-[#F8FAFC]">
                  Campaign Performance
                </h2>
                <p className="text-xs text-[#A1A1AA]">
                  Purple: total reports received • Green: verified &amp; accepted findings
                </p>
              </div>
              <Badge tone="accent">6M Triage Ratio</Badge>
            </div>
            <BarTelemetryChart data={CAMPAIGN_PERFORMANCE} unit="reports" />
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <h2 className="font-[var(--font-display)] text-base font-semibold text-[#F8FAFC]">
                Recent Researcher Activity
              </h2>
              <Button variant="ghost" size="sm" onClick={() => navigate('/submissions')}>
                Triage
              </Button>
            </div>
            <div className="mt-4 space-y-3">
              {submissions.map((sub) => (
                <div
                  key={sub.id}
                  className="rounded-xl border border-white/10 bg-[#11111B] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#A78BFA]">{sub.researcherHandle}</span>
                    <Badge
                      tone={sub.severity === 'critical' ? 'error' : 'warning'}
                      className="capitalize"
                    >
                      {sub.severity}
                    </Badge>
                  </div>
                  <p className="mt-1 line-clamp-1 text-[#F8FAFC]">{sub.title}</p>
                  <p className="mt-1 text-[11px] text-[#A1A1AA]">
                    Status: <span className="capitalize text-[#F8FAFC]">{sub.status}</span>
                  </p>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Campaigns Summary Table */}
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-[var(--font-display)] text-base font-semibold text-[#F8FAFC]">
              Managed Bounty Campaigns
            </h2>
            <Button variant="secondary" size="sm" onClick={() => navigate('/create-bounty')}>
              New Campaign
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[#A1A1AA]">
                  <th className="py-2.5 pr-4 font-medium">Campaign</th>
                  <th className="py-2.5 pr-4 font-medium">Escrow Pool</th>
                  <th className="py-2.5 pr-4 font-medium">Max Reward</th>
                  <th className="py-2.5 pr-4 font-medium">Reports</th>
                  <th className="py-2.5 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {bounties.map((bounty) => (
                  <tr key={bounty._id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-4">
                      <button
                        type="button"
                        onClick={() => navigate(`/bounties/${bounty._id}`)}
                        className="font-medium text-[#F8FAFC] hover:text-[#A78BFA]"
                      >
                        {bounty.title}
                      </button>
                    </td>
                    <td className="py-3 pr-4 font-[var(--font-mono)] text-[#F8FAFC]">
                      {bounty.escrowBalanceEth} ETH
                    </td>
                    <td className="py-3 pr-4 font-[var(--font-mono)] text-[#22C55E]">
                      {bounty.maxRewardEth} ETH
                    </td>
                    <td className="py-3 pr-4 font-[var(--font-mono)] text-[#A1A1AA]">
                      {bounty.submissionsCount}
                    </td>
                    <td className="py-3 text-right">
                      <Badge
                        tone={bounty.status === 'active' ? 'success' : 'warning'}
                        className="capitalize"
                      >
                        {bounty.status}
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
