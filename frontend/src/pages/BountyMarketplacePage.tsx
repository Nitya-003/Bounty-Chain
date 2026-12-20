import { Filter, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { BountyCard } from '../components/bounty/BountyCard';
import { PageTransition } from '../components/layout/PageTransition';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Pagination } from '../components/ui/Pagination';
import { CardSkeletonGrid } from '../components/ui/Skeleton';
import { useData } from '../context/dataContext';
import type { DifficultyLevel, VulnerabilityCategory } from '../types';

const CATEGORIES: Array<'All' | VulnerabilityCategory> = [
  'All',
  'Smart Contracts',
  'DeFi / Protocol',
  'Web & API',
  'Infrastructure',
  'Cryptography',
  'Mobile',
];

const DIFFICULTIES: Array<'All' | DifficultyLevel> = [
  'All',
  'Beginner',
  'Intermediate',
  'Advanced',
  'Expert',
];

const PAGE_SIZE = 4;

export function BountyMarketplacePage() {
  const { bounties, loading, error, dataSourceMode, refreshData } = useData();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | VulnerabilityCategory>('All');
  const [difficulty, setDifficulty] = useState<'All' | DifficultyLevel>('All');
  const [rewardRange, setRewardRange] = useState<'all' | 'under5' | '5to25' | 'over25'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'highest' | 'popular'>('newest');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();

    const list = bounties.filter((item) => {
      if (
        q &&
        !`${item.title} ${item.organizationName} ${item.summary} ${item.scopeAssets.join(' ')}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      if (category !== 'All' && !item.categories.includes(category)) {
        return false;
      }
      if (difficulty !== 'All' && item.difficulty !== difficulty) {
        return false;
      }
      const maxReward = Number.parseFloat(item.maxRewardEth) || 0;
      if (rewardRange === 'under5' && maxReward >= 5) return false;
      if (rewardRange === '5to25' && (maxReward < 5 || maxReward > 25)) return false;
      if (rewardRange === 'over25' && maxReward <= 25) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'highest') {
        return (Number.parseFloat(b.maxRewardEth) || 0) - (Number.parseFloat(a.maxRewardEth) || 0);
      }
      if (sortBy === 'popular') {
        return b.submissionsCount - a.submissionsCount;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [bounties, query, category, difficulty, rewardRange, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const resetFilters = () => {
    setQuery('');
    setCategory('All');
    setDifficulty('All');
    setRewardRange('all');
    setSortBy('newest');
    setPage(1);
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#F8FAFC] sm:text-3xl">
                Bounty Marketplace
              </h1>
              {dataSourceMode === 'development-fallback' ? (
                <Badge tone="warning">Dev Sample Catalog</Badge>
              ) : null}
            </div>
            <p className="mt-1 text-sm text-[#A1A1AA]">
              Explore active bug bounty scopes backed by verified smart contract escrow balances.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            isLoading={loading}
            onClick={() => void refreshData()}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Sync Programs
          </Button>
        </div>

        {/* Search & Filters */}
        <Card className="space-y-4">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-[#A1A1AA]" />
              <input
                type="search"
                aria-label="Search bounty campaigns"
                placeholder="Search by protocol, title, or scope asset..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-white/10 bg-[#11111B] py-2.5 pr-3.5 pl-10 text-sm text-[#F8FAFC] placeholder-[#A1A1AA]/60 focus:border-[#8B5CF6]/60 focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by reward range"
              value={rewardRange}
              onChange={(e) => {
                setRewardRange(e.target.value as typeof rewardRange);
                setPage(1);
              }}
              className="rounded-lg border border-white/10 bg-[#11111B] px-3 py-2.5 text-sm text-[#F8FAFC] focus:border-[#8B5CF6]/60 focus:outline-none"
            >
              <option value="all">All Reward Tiers</option>
              <option value="under5">Under 5 ETH</option>
              <option value="5to25">5 – 25 ETH</option>
              <option value="over25">25+ ETH</option>
            </select>

            <select
              aria-label="Sort bounties"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="rounded-lg border border-white/10 bg-[#11111B] px-3 py-2.5 text-sm text-[#F8FAFC] focus:border-[#8B5CF6]/60 focus:outline-none"
            >
              <option value="newest">Sort: Newest</option>
              <option value="highest">Sort: Highest Reward</option>
              <option value="popular">Sort: Most Popular</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 flex items-center gap-1 text-xs text-[#A1A1AA]">
                <Filter className="h-3.5 w-3.5" /> Category:
              </span>
              {CATEGORIES.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    setCategory(item);
                    setPage(1);
                  }}
                  className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                    category === item
                      ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#F8FAFC]'
                      : 'border-white/10 bg-[#11111B] text-[#A1A1AA] hover:text-[#F8FAFC]'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs text-[#A1A1AA]">Difficulty:</span>
              {DIFFICULTIES.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => {
                    setDifficulty(lvl);
                    setPage(1);
                  }}
                  className={`rounded-md border px-2 py-1 text-xs transition-colors ${
                    difficulty === lvl
                      ? 'border-[#A78BFA]/60 bg-[#A78BFA]/15 text-[#F8FAFC]'
                      : 'border-white/10 bg-[#11111B] text-[#A1A1AA] hover:text-[#F8FAFC]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>
        </Card>

        {loading ? (
          <CardSkeletonGrid count={4} />
        ) : error ? (
          <EmptyState
            icon={<ShieldAlert className="h-6 w-6 text-[#EF4444]" />}
            title="Unable to load marketplace"
            description={error}
            action={
              <Button variant="primary" size="sm" onClick={() => void refreshData()}>
                Retry
              </Button>
            }
          />
        ) : paginated.length === 0 ? (
          <EmptyState
            icon={<ShieldAlert className="h-6 w-6" />}
            title="No matching bounty programs"
            description="Try adjusting your search query, vulnerability category, reward range, or difficulty filter."
            action={
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                Clear All Filters
              </Button>
            }
          />
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              {paginated.map((program) => (
                <BountyCard key={program._id} program={program} />
              ))}
            </div>
            <Pagination
              page={currentPage}
              totalPages={totalPages}
              totalItems={filtered.length}
              onPageChange={setPage}
            />
          </>
        )}
      </div>
    </PageTransition>
  );
}
