import { formatEther } from 'ethers';
import type { IAchievement } from '../models/Reputation';
import type { SubmissionSeverity } from '../models/Submission';
import { ApiError } from '../utils/ApiError';

export const POINTS_BY_SEVERITY: Record<SubmissionSeverity, number> = {
  low: 10,
  medium: 25,
  high: 50,
  critical: 100,
};

export function computeRankTier(points: number): string {
  if (points >= 500) return 'Apex Auditor';
  if (points >= 200) return 'Guardian';
  if (points >= 75) return 'Specialist';
  if (points > 0) return 'Sentinel';
  return 'Unranked';
}

export function deriveVerifiedAchievements(stats: {
  acceptedReports: number;
  criticalCount: number;
  completedMilestones: number;
  totalRewardsWei: string;
  existing?: IAchievement[];
}): IAchievement[] {
  const map = new Map<string, IAchievement>();
  for (const item of stats.existing ?? []) {
    map.set(item.id, item);
  }

  const unlock = (id: string, name: string, description: string) => {
    if (!map.has(id)) {
      map.set(id, { id, name, description, unlockedAt: new Date() });
    }
  };

  if (stats.acceptedReports >= 1) {
    unlock('first-blood', 'First Blood', 'First verified vulnerability report accepted.');
  }
  if (stats.criticalCount >= 1) {
    unlock('critical-hunter', 'Critical Hunter', 'Disclosed a verified critical vulnerability.');
  }
  if (stats.completedMilestones >= 3) {
    unlock(
      'milestone-finisher',
      'Milestone Finisher',
      'Completed 3 or more verified bounty payout milestones.',
    );
  }
  if (stats.acceptedReports >= 5) {
    unlock('trusted-sentinel', 'Trusted Sentinel', 'Five or more accepted security reports.');
  }

  const totalEth = Number.parseFloat(formatEther(BigInt(stats.totalRewardsWei || '0')));
  if (totalEth >= 10) {
    unlock('ten-eth-club', '10+ ETH Defender', 'Earned at least 10 ETH in verified payouts.');
  }

  return Array.from(map.values());
}

export function buildValidatedPercentageMilestones(
  agreedRewardWei: string,
  milestones: Array<{ title: string; percentage: number }>,
): Array<{
  index: number;
  title: string;
  percentage: number;
  amountWei: string;
  released: boolean;
}> {
  if (milestones.length === 0 || milestones.length > 10) {
    throw new ApiError(400, 'Milestones must contain between 1 and 10 stages');
  }

  const totalPct = milestones.reduce((sum, item) => sum + item.percentage, 0);
  if (totalPct !== 100) {
    throw new ApiError(400, `Milestone percentages must sum to 100% (got ${totalPct}%)`);
  }

  const totalWei = BigInt(agreedRewardWei);
  if (totalWei <= 0n) {
    throw new ApiError(400, 'Agreed reward must be greater than zero for milestone plans');
  }

  let allocated = 0n;
  return milestones.map((item, idx) => {
    if (!Number.isInteger(item.percentage) || item.percentage <= 0) {
      throw new ApiError(400, 'Each milestone percentage must be a positive integer');
    }
    const amt =
      idx === milestones.length - 1
        ? totalWei - allocated
        : (totalWei * BigInt(item.percentage)) / 100n;
    allocated += amt;

    return {
      index: idx,
      title: item.title,
      percentage: item.percentage,
      amountWei: amt.toString(),
      released: false,
    };
  });
}
