import { parseEther } from 'ethers';
import { describe, expect, it } from 'vitest';
import {
  buildValidatedPercentageMilestones,
  computeRankTier,
  deriveVerifiedAchievements,
  POINTS_BY_SEVERITY,
} from '../src/services/reputation.service';

describe('Reputation & Percentage Milestone Logic', () => {
  it('awards exact severity points (10 / 25 / 50 / 100) and derives rank tiers', () => {
    expect(POINTS_BY_SEVERITY.low).toBe(10);
    expect(POINTS_BY_SEVERITY.medium).toBe(25);
    expect(POINTS_BY_SEVERITY.high).toBe(50);
    expect(POINTS_BY_SEVERITY.critical).toBe(100);

    expect(computeRankTier(0)).toBe('Unranked');
    expect(computeRankTier(10)).toBe('Sentinel');
    expect(computeRankTier(75)).toBe('Specialist');
    expect(computeRankTier(200)).toBe('Guardian');
    expect(computeRankTier(500)).toBe('Apex Auditor');
  });

  it('validates milestone percentages (20/30/50) and rejects totals != 100%', () => {
    const rewardWei = parseEther('10').toString();
    const milestones = buildValidatedPercentageMilestones(rewardWei, [
      { title: 'Initial Validation', percentage: 20 },
      { title: 'Technical Verification', percentage: 30 },
      { title: 'Final Acceptance', percentage: 50 },
    ]);

    expect(milestones).toHaveLength(3);
    expect(milestones[0].amountWei).toBe(parseEther('2').toString());
    expect(milestones[1].amountWei).toBe(parseEther('3').toString());
    expect(milestones[2].amountWei).toBe(parseEther('5').toString());

    expect(() =>
      buildValidatedPercentageMilestones(rewardWei, [
        { title: 'Initial Validation', percentage: 20 },
        { title: 'Technical Verification', percentage: 30 },
      ]),
    ).toThrow('Milestone percentages must sum to 100%');
  });

  it('derives verified achievement badges from on-chain/backend stats', () => {
    const badges = deriveVerifiedAchievements({
      acceptedReports: 5,
      criticalCount: 1,
      completedMilestones: 3,
      totalRewardsWei: parseEther('12').toString(),
    });

    const ids = badges.map((b) => b.id);
    expect(ids).toContain('first-blood');
    expect(ids).toContain('critical-hunter');
    expect(ids).toContain('milestone-finisher');
    expect(ids).toContain('trusted-sentinel');
    expect(ids).toContain('ten-eth-club');
  });
});
