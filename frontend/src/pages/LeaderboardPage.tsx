import { Award, Medal, RefreshCw, Search, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PageTransition } from '../components/layout/PageTransition';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Pagination } from '../components/ui/Pagination';
import { useData } from '../context/dataContext';
import { shortenAddress } from '../services/web3';

const PAGE_SIZE = 6;

export function LeaderboardPage() {
  const { leaderboard, dataSourceMode, loading, refreshData } = useData();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return leaderboard;
    return leaderboard.filter(
      (entry) =>
        entry.handle.toLowerCase().includes(q) ||
        entry.walletAddress.toLowerCase().includes(q) ||
        (entry.rankTier ?? '').toLowerCase().includes(q) ||
        entry.badges.some((b) => b.toLowerCase().includes(q)),
    );
  }, [leaderboard, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent">Verified On-Chain &amp; API Ledger</Badge>
              {dataSourceMode === 'development-fallback' ? (
                <Badge tone="warning">Dev Sample Leaderboard</Badge>
              ) : null}
            </div>
            <h1 className="mt-2 font-[var(--font-display)] text-2xl font-bold text-[#F8FAFC] sm:text-3xl">
              Researcher Leaderboard
            </h1>
            <p className="mt-1 text-sm text-[#A1A1AA]">
              Rankings derived from verified accepted reports, completed milestones, and on-chain
              settlements (Low +10, Medium +25, High +50, Critical +100).
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-[#A1A1AA]" />
              <input
                type="search"
                aria-label="Search researchers"
                placeholder="Search handle, address, or badge..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-white/10 bg-[#171724] py-2.5 pr-3.5 pl-10 text-sm text-[#F8FAFC] placeholder-[#A1A1AA]/60 focus:border-[#8B5CF6] focus:outline-none"
              />
            </div>
            <Button
              variant="secondary"
              size="sm"
              isLoading={loading}
              onClick={() => void refreshData()}
              title="Sync verified leaderboard"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Sync
            </Button>
          </div>
        </div>

        {/* Top 3 Podium */}
        {leaderboard.length >= 3 && !query ? (
          <div className="grid gap-4 md:grid-cols-3">
            {leaderboard.slice(0, 3).map((entry, idx) => (
              <Card key={`${entry.handle}-${entry.rank}`} glow={idx === 0}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {idx === 0 ? (
                      <Trophy className="h-5 w-5 text-[#F59E0B]" />
                    ) : (
                      <Medal className="h-5 w-5 text-[#A78BFA]" />
                    )}
                    <span className="font-[var(--font-mono)] text-xs font-bold text-[#A78BFA]">
                      RANK #{entry.rank}
                    </span>
                  </div>
                  <Badge tone="success">{entry.totalRewardsEth} ETH</Badge>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <h2 className="font-[var(--font-display)] text-lg font-bold text-[#F8FAFC]">
                    {entry.handle}
                  </h2>
                  {entry.rankTier ? <Badge tone="accent">{entry.rankTier}</Badge> : null}
                </div>
                <p className="font-[var(--font-mono)] text-xs text-[#A1A1AA]">
                  {entry.walletAddress
                    ? shortenAddress(entry.walletAddress, 6)
                    : 'No wallet linked'}
                </p>
                <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
                  <span className="text-[#A1A1AA]">
                    Points:{' '}
                    <strong className="text-[#F8FAFC]">
                      {entry.reputationPoints.toLocaleString()}
                    </strong>
                  </span>
                  <span className="text-[#A1A1AA]">
                    Accepted: <strong className="text-[#F8FAFC]">{entry.acceptedReports}</strong>
                  </span>
                  <span className="text-[#A1A1AA]">
                    Milestones:{' '}
                    <strong className="text-[#F8FAFC]">{entry.completedMilestones ?? 0}</strong>
                  </span>
                </div>
              </Card>
            ))}
          </div>
        ) : null}

        {paginated.length === 0 ? (
          <EmptyState
            icon={<Award className="h-6 w-6" />}
            title="No ranked researchers yet"
            description="Verified researcher rankings appear once submissions are accepted and scored."
          />
        ) : (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[#A1A1AA]">
                    <th className="py-3 pr-4 font-medium">Rank</th>
                    <th className="py-3 pr-4 font-medium">Researcher</th>
                    <th className="py-3 pr-4 font-medium">Tier</th>
                    <th className="py-3 pr-4 font-medium">Reputation</th>
                    <th className="py-3 pr-4 font-medium">Accepted / Rejected</th>
                    <th className="py-3 pr-4 font-medium">Milestones</th>
                    <th className="py-3 pr-4 font-medium">Badges</th>
                    <th className="py-3 font-medium text-right">Total Rewards</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {paginated.map((entry) => (
                    <tr key={`${entry.handle}-${entry.rank}`} className="hover:bg-white/[0.02]">
                      <td className="py-3.5 pr-4 font-[var(--font-mono)] font-bold text-[#A78BFA]">
                        #{entry.rank}
                      </td>
                      <td className="py-3.5 pr-4">
                        <p className="font-semibold text-[#F8FAFC]">{entry.handle}</p>
                        <p className="font-[var(--font-mono)] text-[11px] text-[#A1A1AA]">
                          {entry.walletAddress ? shortenAddress(entry.walletAddress) : '—'}
                        </p>
                      </td>
                      <td className="py-3.5 pr-4">
                        <Badge tone="neutral">{entry.rankTier ?? 'Sentinel'}</Badge>
                      </td>
                      <td className="py-3.5 pr-4 font-[var(--font-mono)] font-semibold text-[#F8FAFC]">
                        {entry.reputationPoints.toLocaleString()} pts
                      </td>
                      <td className="py-3.5 pr-4 text-[#A1A1AA]">
                        <span className="text-[#22C55E]">{entry.acceptedReports}</span> /{' '}
                        <span className="text-[#EF4444]">{entry.rejectedReports ?? 0}</span>
                      </td>
                      <td className="py-3.5 pr-4 font-[var(--font-mono)] text-[#F8FAFC]">
                        {entry.completedMilestones ?? 0}
                      </td>
                      <td className="py-3.5 pr-4">
                        <div className="flex flex-wrap gap-1">
                          {entry.badges.map((b) => (
                            <Badge key={b} tone="accent">
                              {b}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="py-3.5 text-right font-[var(--font-mono)] font-semibold text-[#22C55E]">
                        {entry.totalRewardsEth} ETH
                      </td>
                    </tr>
                  ))}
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
      </div>
    </PageTransition>
  );
}
