import { time } from '@nomicfoundation/hardhat-network-helpers';
import { expect } from 'chai';
import { ethers } from 'hardhat';
import { deployProtocol } from '../scripts/deploy';
import {
  BountyEscrow,
  BountyFactory,
  DisputeResolver,
  ReentrantAttacker,
  Reputation,
  SubmissionRegistry,
} from '../typechain-types';

describe('BountyChain Smart Contract Architecture', () => {
  async function deployFixture() {
    const [admin, arbitrator, organization, researcher, outsider] = await ethers.getSigners();
    const deployed = await deployProtocol(admin.address, arbitrator.address);

    const factory = (await ethers.getContractAt(
      'BountyFactory',
      deployed.factoryAddress,
    )) as BountyFactory;
    const reputation = (await ethers.getContractAt(
      'Reputation',
      deployed.reputationAddress,
    )) as Reputation;
    const registry = (await ethers.getContractAt(
      'SubmissionRegistry',
      deployed.registryAddress,
    )) as SubmissionRegistry;
    const escrow = (await ethers.getContractAt(
      'BountyEscrow',
      deployed.escrowAddress,
    )) as BountyEscrow;
    const disputeResolver = (await ethers.getContractAt(
      'DisputeResolver',
      deployed.disputeResolverAddress,
    )) as DisputeResolver;

    await factory.connect(admin).authorizeOrganization(organization.address);

    const deadline = BigInt((await time.latest()) + 30 * 24 * 60 * 60);
    const metadataHash = ethers.keccak256(ethers.toUtf8Bytes('ipfs://QmMetaV1'));
    const scopeHash = ethers.keccak256(ethers.toUtf8Bytes('ipfs://QmScopeV1'));

    return {
      admin,
      arbitrator,
      organization,
      researcher,
      outsider,
      factory,
      reputation,
      registry,
      escrow,
      disputeResolver,
      deadline,
      metadataHash,
      scopeHash,
    };
  }

  async function createFundedBounty(
    fixture: Awaited<ReturnType<typeof deployFixture>>,
    maxReward = ethers.parseEther('10'),
    depositAmount = ethers.parseEther('10'),
  ) {
    const { factory, escrow, organization, metadataHash, scopeHash, deadline } = fixture;
    await factory
      .connect(organization)
      .createBounty('Core Protocol Audit', metadataHash, scopeHash, maxReward, deadline);
    await escrow.connect(organization).deposit(1n, { value: depositAmount });
  }

  it('creates a bounty campaign for authorized organizations and rejects unauthorized creators', async () => {
    const { factory, organization, outsider, metadataHash, scopeHash, deadline } =
      await deployFixture();

    await expect(
      factory
        .connect(outsider)
        .createBounty('Unauthorized', metadataHash, scopeHash, ethers.parseEther('1'), deadline),
    ).to.be.revertedWithCustomError(factory, 'UnauthorizedCreator');

    await expect(
      factory
        .connect(organization)
        .createBounty('Vault V2', metadataHash, scopeHash, ethers.parseEther('15'), deadline),
    )
      .to.emit(factory, 'BountyCreated')
      .withArgs(
        1n,
        organization.address,
        'Vault V2',
        metadataHash,
        scopeHash,
        ethers.parseEther('15'),
        deadline,
      );

    const campaign = await factory.getBounty(1n);
    expect(campaign.organization).to.equal(organization.address);
    expect(await factory.getOrganizationBounties(organization.address)).to.deep.equal([1n]);
  });

  it('validates escrow deposits and rejects incorrect or unauthorized deposits', async () => {
    const fixture = await deployFixture();
    const { factory, escrow, organization, outsider, metadataHash, scopeHash, deadline } = fixture;

    await factory
      .connect(organization)
      .createBounty('Escrow Target', metadataHash, scopeHash, ethers.parseEther('5'), deadline);

    await expect(
      escrow.connect(outsider).deposit(1n, { value: ethers.parseEther('1') }),
    ).to.be.revertedWithCustomError(escrow, 'UnauthorizedDepositor');

    await expect(
      escrow.connect(organization).deposit(1n, { value: ethers.parseEther('0.001') }),
    ).to.be.revertedWithCustomError(escrow, 'InvalidDepositAmount');

    await expect(
      escrow
        .connect(organization)
        .depositExact(1n, ethers.parseEther('2'), { value: ethers.parseEther('1') }),
    ).to.be.revertedWithCustomError(escrow, 'InvalidDepositAmount');

    await expect(
      escrow
        .connect(organization)
        .depositExact(1n, ethers.parseEther('2'), { value: ethers.parseEther('2') }),
    )
      .to.emit(escrow, 'EscrowDeposited')
      .withArgs(1n, organization.address, ethers.parseEther('2'), ethers.parseEther('2'));

    expect(await escrow.availableBalance(1n)).to.equal(ethers.parseEther('2'));
  });

  it('enforces submission status transitions, distributes reward, updates reputation, and blocks double payment', async () => {
    const fixture = await deployFixture();
    await createFundedBounty(fixture);
    const { registry, escrow, reputation, organization, researcher, outsider } = fixture;

    const subMeta = ethers.keccak256(ethers.toUtf8Bytes('sub-meta-1'));
    const reportHash = ethers.keccak256(ethers.toUtf8Bytes('unique-report-1'));

    await expect(registry.connect(researcher).registerSubmission(1n, subMeta, reportHash, 3))
      .to.emit(registry, 'SubmissionRegistered')
      .withArgs(1n, 1n, researcher.address, subMeta, reportHash, 3);

    // Duplicate report hash blocked
    await expect(
      registry.connect(researcher).registerSubmission(1n, subMeta, reportHash, 3),
    ).to.be.revertedWithCustomError(registry, 'DuplicateReportHash');

    // Non-org cannot accept
    await expect(
      registry.connect(outsider).acceptSubmission(1n, 3, ethers.parseEther('4')),
    ).to.be.revertedWithCustomError(registry, 'UnauthorizedOrganization');

    // Transition PENDING -> UNDER_REVIEW -> ACCEPTED
    await registry.connect(organization).markUnderReview(1n);
    const payout = ethers.parseEther('4');
    await registry.connect(organization).acceptSubmission(1n, 3, payout);

    // Non-org cannot release reward
    await expect(escrow.connect(outsider).releaseReward(1n, 1n)).to.be.revertedWithCustomError(
      escrow,
      'UnauthorizedOrganization',
    );

    // Full payout
    await expect(() => escrow.connect(organization).releaseReward(1n, 1n)).to.changeEtherBalances(
      [escrow, researcher],
      [-payout, payout],
    );

    const sub = await registry.getSubmission(1n);
    expect(sub.status).to.equal(4); // PAID
    expect(sub.paidRewardWei).to.equal(payout);

    // Double payment prevention
    await expect(escrow.connect(organization).releaseReward(1n, 1n)).to.be.revertedWithCustomError(
      escrow,
      'SubmissionNotPayable',
    );

    // Reputation verification (CRITICAL = 100 pts)
    const stats = await reputation.getResearcherStats(researcher.address);
    expect(stats.points).to.equal(100n);
    expect(stats.acceptedReports).to.equal(1n);
    expect(stats.rejectedReports).to.equal(0n);
    expect(stats.paidReports).to.equal(1n);
    expect(stats.totalRewardsWei).to.equal(payout);
    expect(stats.criticalCount).to.equal(1n);
    expect(await reputation.getResearcherRankTier(researcher.address)).to.equal('Specialist');
  });

  it('supports incremental partial payments and prevents overpayment', async () => {
    const fixture = await deployFixture();
    await createFundedBounty(fixture);
    const { registry, escrow, reputation, organization, researcher } = fixture;

    const reportHash = ethers.keccak256(ethers.toUtf8Bytes('partial-report'));
    await registry
      .connect(researcher)
      .registerSubmission(1n, ethers.keccak256(ethers.toUtf8Bytes('m')), reportHash, 2);
    await registry.connect(organization).acceptSubmission(1n, 2, ethers.parseEther('3'));

    // First partial payment (1 ETH)
    await expect(() =>
      escrow.connect(organization).releasePartialReward(1n, 1n, ethers.parseEther('1')),
    ).to.changeEtherBalances(
      [escrow, researcher],
      [-ethers.parseEther('1'), ethers.parseEther('1')],
    );

    let sub = await registry.getSubmission(1n);
    expect(sub.status).to.equal(2); // Still ACCEPTED
    expect(sub.paidRewardWei).to.equal(ethers.parseEther('1'));

    // Attempt overpayment (2.5 ETH when only 2 ETH remains)
    await expect(
      escrow.connect(organization).releasePartialReward(1n, 1n, ethers.parseEther('2.5')),
    ).to.be.revertedWithCustomError(registry, 'ExceedsAgreedReward');

    // Final partial payment (2 ETH) completes payout
    await escrow.connect(organization).releasePartialReward(1n, 1n, ethers.parseEther('2'));
    sub = await registry.getSubmission(1n);
    expect(sub.status).to.equal(4); // PAID
    expect(sub.paidRewardWei).to.equal(ethers.parseEther('3'));

    const stats = await reputation.getResearcherStats(researcher.address);
    expect(stats.paidReports).to.equal(1n); // Counted once across 2 partial payments
    expect(stats.totalRewardsWei).to.equal(ethers.parseEther('3'));
  });

  it('supports milestone-based escrow locking and sequential milestone payouts', async () => {
    const fixture = await deployFixture();
    await createFundedBounty(fixture);
    const { factory, registry, escrow, organization, researcher } = fixture;

    const reportHash = ethers.keccak256(ethers.toUtf8Bytes('milestone-report'));
    await registry
      .connect(researcher)
      .registerSubmission(1n, ethers.keccak256(ethers.toUtf8Bytes('m2')), reportHash, 2);
    await registry.connect(organization).acceptSubmission(1n, 2, ethers.parseEther('6'));

    await escrow
      .connect(organization)
      .createMilestonePlan(1n, 1n, [ethers.parseEther('2'), ethers.parseEther('4')]);

    expect(await escrow.availableBalance(1n)).to.equal(ethers.parseEther('4'));
    expect(await escrow.lockedForMilestones(1n)).to.equal(ethers.parseEther('6'));

    // Release milestone 0 (2 ETH)
    await expect(() =>
      escrow.connect(organization).releaseMilestone(1n, 0n),
    ).to.changeEtherBalances(
      [escrow, researcher],
      [-ethers.parseEther('2'), ethers.parseEther('2')],
    );

    // Duplicate milestone release blocked
    await expect(
      escrow.connect(organization).releaseMilestone(1n, 0n),
    ).to.be.revertedWithCustomError(escrow, 'MilestoneAlreadyReleased');

    // Even if org cancels campaign, locked milestone funds remain protected from refund
    await factory.connect(organization).setBountyStatus(1n, 2); // CANCELLED
    await expect(() =>
      escrow.connect(organization).refundRemainingBalance(1n),
    ).to.changeEtherBalances(
      [escrow, organization],
      [-ethers.parseEther('4'), ethers.parseEther('4')],
    );

    // Second refund fails
    await expect(
      escrow.connect(organization).refundRemainingBalance(1n),
    ).to.be.revertedWithCustomError(escrow, 'NoRefundableBalance');

    // Release milestone 1 (4 ETH) still succeeds
    await expect(() =>
      escrow.connect(organization).releaseMilestone(1n, 1n),
    ).to.changeEtherBalances(
      [escrow, researcher],
      [-ethers.parseEther('4'), ethers.parseEther('4')],
    );

    const sub = await registry.getSubmission(1n);
    expect(sub.status).to.equal(4); // PAID
  });

  it('prevents unauthorized reputation updates', async () => {
    const { reputation, researcher, outsider } = await deployFixture();
    await expect(
      reputation.connect(outsider).recordAcceptedReport(researcher.address, 1n, 3),
    ).to.be.revertedWithCustomError(reputation, 'AccessControlUnauthorizedAccount');
  });

  it('handles disputes and arbitration resolution in favor of researcher or organization', async () => {
    const fixture = await deployFixture();
    await createFundedBounty(fixture);
    const {
      registry,
      escrow,
      disputeResolver,
      reputation,
      arbitrator,
      organization,
      researcher,
      outsider,
    } = fixture;

    const hashA = ethers.keccak256(ethers.toUtf8Bytes('dispute-report-a'));
    await registry
      .connect(researcher)
      .registerSubmission(1n, ethers.keccak256(ethers.toUtf8Bytes('ma')), hashA, 2);
    await registry.connect(organization).rejectSubmission(1n);

    // Outsider cannot raise dispute
    await expect(
      disputeResolver
        .connect(outsider)
        .raiseDispute(1n, ethers.keccak256(ethers.toUtf8Bytes('ev'))),
    ).to.be.revertedWithCustomError(disputeResolver, 'UnauthorizedDisputeParty');

    // Researcher raises dispute
    await expect(
      disputeResolver
        .connect(researcher)
        .raiseDispute(1n, ethers.keccak256(ethers.toUtf8Bytes('ev-valid'))),
    )
      .to.emit(disputeResolver, 'DisputeRaised')
      .withArgs(1n, 1n, 1n, researcher.address, ethers.keccak256(ethers.toUtf8Bytes('ev-valid')));

    let sub = await registry.getSubmission(1n);
    expect(sub.status).to.equal(5); // DISPUTED

    await disputeResolver.connect(arbitrator).startArbitration(1n);

    const awardWei = ethers.parseEther('3');
    const resolutionHash = ethers.keccak256(ethers.toUtf8Bytes('arbitration-award-v1'));

    await expect(() =>
      disputeResolver.connect(arbitrator).resolveDispute(1n, true, awardWei, 2, resolutionHash),
    ).to.changeEtherBalances([escrow, researcher], [-awardWei, awardWei]);

    // Dispute resolved in favor of researcher (HIGH = 50 pts), rejectedReports reconciled back to 0
    sub = await registry.getSubmission(1n);
    expect(sub.status).to.equal(4); // PAID
    const stats = await reputation.getResearcherStats(researcher.address);
    expect(stats.points).to.equal(50n); // HIGH = 50
    expect(stats.rejectedReports).to.equal(0n);
  });

  it('validates percentage-based milestone splits (20/30/50), blocks invalid splits, and counts completed milestones', async () => {
    const fixture = await deployFixture();
    await createFundedBounty(fixture, ethers.parseEther('10'), ethers.parseEther('10'));
    const { registry, escrow, reputation, organization, researcher } = fixture;

    const reportHash = ethers.keccak256(ethers.toUtf8Bytes('pct-milestone-report'));
    await registry
      .connect(researcher)
      .registerSubmission(1n, ethers.keccak256(ethers.toUtf8Bytes('mpct')), reportHash, 1); // MEDIUM
    await registry.connect(organization).acceptSubmission(1n, 1, ethers.parseEther('10'));

    // Invalid percentages summing to 90% must revert
    await expect(
      escrow
        .connect(organization)
        .createMilestonePlanByPercentages(1n, 1n, [20, 30, 40], ['Init', 'Verify', 'Final']),
    ).to.be.revertedWithCustomError(escrow, 'InvalidMilestonePercentages');

    // Valid 20% / 30% / 50% split
    await escrow
      .connect(organization)
      .createMilestonePlanByPercentages(
        1n,
        1n,
        [20, 30, 50],
        ['Initial Validation', 'Technical Verification', 'Final Acceptance'],
      );

    const plan = await escrow.getMilestones(1n);
    expect(plan.length).to.equal(3);
    expect(plan[0].percentage).to.equal(20n);
    expect(plan[0].amountWei).to.equal(ethers.parseEther('2'));
    expect(plan[1].amountWei).to.equal(ethers.parseEther('3'));
    expect(plan[2].amountWei).to.equal(ethers.parseEther('5'));

    await escrow.connect(organization).releaseMilestone(1n, 0n);
    await escrow.connect(organization).releaseMilestone(1n, 1n);
    await escrow.connect(organization).releaseMilestone(1n, 2n);

    const stats = await reputation.getResearcherStats(researcher.address);
    expect(stats.points).to.equal(25n); // MEDIUM = 25
    expect(stats.completedMilestones).to.equal(3n);
    expect(stats.totalRewardsWei).to.equal(ethers.parseEther('10'));
  });

  it('tracks rejected reports and blocks duplicate reputation scoring for the same submission', async () => {
    const fixture = await deployFixture();
    await createFundedBounty(fixture);
    const { admin, registry, reputation, organization, researcher } = fixture;

    await registry
      .connect(researcher)
      .registerSubmission(
        1n,
        ethers.keccak256(ethers.toUtf8Bytes('m-rej')),
        ethers.keccak256(ethers.toUtf8Bytes('r-rej')),
        0,
      );
    await registry.connect(organization).rejectSubmission(1n);

    const stats = await reputation.getResearcherStats(researcher.address);
    expect(stats.rejectedReports).to.equal(1n);
    expect(stats.points).to.equal(0n);

    // Even an authorized updater cannot score the same submissionId twice
    const updaterRole = await reputation.UPDATER_ROLE();
    await reputation.connect(admin).grantRole(updaterRole, admin.address);
    await expect(
      reputation.connect(admin).recordRejectedReport(researcher.address, 1n),
    ).to.be.revertedWithCustomError(reputation, 'DuplicateReputationScoring');
  });

  it('blocks reentrancy attacks on both reward release and escrow refund paths', async () => {
    const fixture = await deployFixture();
    const { admin, factory, registry, escrow, organization, metadataHash, scopeHash, deadline } =
      fixture;

    const AttackerFactory = await ethers.getContractFactory('ReentrantAttacker');
    const attacker = (await AttackerFactory.deploy(
      await escrow.getAddress(),
      await registry.getAddress(),
      await factory.getAddress(),
    )) as ReentrantAttacker;
    await attacker.waitForDeployment();
    const attackerAddress = await attacker.getAddress();

    // Scenario A: Malicious researcher contract attempts reentrancy during releaseReward
    await createFundedBounty(fixture, ethers.parseEther('10'), ethers.parseEther('10'));
    await attacker.submitReportAsAttacker(
      1n,
      ethers.keccak256(ethers.toUtf8Bytes('atk-meta')),
      ethers.keccak256(ethers.toUtf8Bytes('atk-report')),
    );
    await registry.connect(organization).acceptSubmission(1n, 2, ethers.parseEther('2'));
    await attacker.armReleaseReentrancy(1n, 1n);

    await expect(() => escrow.connect(organization).releaseReward(1n, 1n)).to.changeEtherBalances(
      [escrow, attacker],
      [-ethers.parseEther('2'), ethers.parseEther('2')],
    );
    expect(await attacker.attackAttempts()).to.equal(1n);
    expect(await attacker.reentrantCallSucceeded()).to.equal(false);
    expect(await escrow.availableBalance(1n)).to.equal(ethers.parseEther('8'));

    // Scenario B: Malicious organization contract attempts reentrancy during refundRemainingBalance
    await factory.connect(admin).authorizeOrganization(attackerAddress);
    await attacker.createBountyAsAttacker(
      'Attacker Bounty',
      metadataHash,
      scopeHash,
      ethers.parseEther('5'),
      deadline,
    );
    await attacker.depositToEscrow(2n, { value: ethers.parseEther('3') });

    await expect(() => attacker.cancelBountyAndAttemptReentrantRefund(2n)).to.changeEtherBalances(
      [escrow, attacker],
      [-ethers.parseEther('3'), ethers.parseEther('3')],
    );
    expect(await attacker.attackAttempts()).to.equal(1n);
    expect(await attacker.reentrantCallSucceeded()).to.equal(false);
    expect(await escrow.availableBalance(2n)).to.equal(0n);
  });

  it('reconciles reputation & unlocks milestone escrow when an ACCEPTED submission is disputed, blocks re-disputes, and blocks active-dispute refunds', async () => {
    const fixture = await deployFixture();
    await createFundedBounty(fixture, ethers.parseEther('10'), ethers.parseEther('10'));
    const {
      factory,
      registry,
      escrow,
      disputeResolver,
      reputation,
      arbitrator,
      organization,
      researcher,
    } = fixture;

    await registry.connect(researcher).registerSubmission(
      1n,
      ethers.keccak256(ethers.toUtf8Bytes('acc-disp-meta')),
      ethers.keccak256(ethers.toUtf8Bytes('acc-disp-report')),
      2, // HIGH (50 pts)
    );
    await registry.connect(organization).acceptSubmission(1n, 2, ethers.parseEther('4'));
    await escrow
      .connect(organization)
      .createMilestonePlanByPercentages(1n, 1n, [25, 75], ['Initial', 'Final']);

    expect(await escrow.lockedForMilestones(1n)).to.equal(ethers.parseEther('4'));
    expect(await escrow.availableBalance(1n)).to.equal(ethers.parseEther('6'));

    // Organization disputes ACCEPTED report before payout
    await disputeResolver
      .connect(organization)
      .raiseDispute(1n, ethers.keccak256(ethers.toUtf8Bytes('org-challenge')));

    // Even if organization cancels campaign, refundRemainingBalance is blocked while dispute is active
    await factory.connect(organization).setBountyStatus(1n, 2); // CANCELLED
    await expect(
      escrow.connect(organization).refundRemainingBalance(1n),
    ).to.be.revertedWithCustomError(escrow, 'ActiveDisputeBlocksRefund');

    // Arbitrator resolves in favor of organization: unlocks locked milestone ETH & reverses acceptance points
    await disputeResolver
      .connect(arbitrator)
      .resolveDispute(1n, false, 0n, 0, ethers.keccak256(ethers.toUtf8Bytes('org-wins')));

    expect(await escrow.lockedForMilestones(1n)).to.equal(0n);
    expect(await escrow.availableBalance(1n)).to.equal(ethers.parseEther('10'));
    expect((await registry.getSubmission(1n)).status).to.equal(3); // REJECTED

    const stats = await reputation.getResearcherStats(researcher.address);
    expect(stats.points).to.equal(0n);
    expect(stats.acceptedReports).to.equal(0n);
    expect(stats.rejectedReports).to.equal(1n);
    expect(stats.highCount).to.equal(0n);

    // Infinite re-dispute after finalized ruling is blocked
    await expect(
      disputeResolver
        .connect(researcher)
        .raiseDispute(1n, ethers.keccak256(ethers.toUtf8Bytes('re-open-attempt'))),
    ).to.be.revertedWithCustomError(disputeResolver, 'DisputeAlreadyFinalized');

    // Refund succeeds once active dispute is closed
    await expect(() =>
      escrow.connect(organization).refundRemainingBalance(1n),
    ).to.changeEtherBalances(
      [escrow, organization],
      [-ethers.parseEther('10'), ethers.parseEther('10')],
    );
  });

  it('reconciles severity upgrade when an ACCEPTED submission dispute resolves for researcher and blocks 0-wei percentage milestones', async () => {
    const fixture = await deployFixture();
    await createFundedBounty(fixture, ethers.parseEther('10'), ethers.parseEther('10'));
    const { registry, escrow, disputeResolver, reputation, arbitrator, organization, researcher } =
      fixture;

    // 5 wei reward with [10, 90] yields 0 wei for milestone 0 -> must revert
    await registry
      .connect(researcher)
      .registerSubmission(
        1n,
        ethers.keccak256(ethers.toUtf8Bytes('tiny-meta')),
        ethers.keccak256(ethers.toUtf8Bytes('tiny-report')),
        0,
      );
    await registry.connect(organization).acceptSubmission(1n, 0, 5n);
    await expect(
      escrow.connect(organization).createMilestonePlanByPercentages(1n, 1n, [10, 90], ['A', 'B']),
    ).to.be.revertedWithCustomError(escrow, 'InvalidMilestoneConfiguration');

    // Researcher disputes LOW (10 pts) acceptance and wins upgrade to CRITICAL (100 pts)
    await disputeResolver
      .connect(researcher)
      .raiseDispute(1n, ethers.keccak256(ethers.toUtf8Bytes('severity-appeal')));
    const awardWei = ethers.parseEther('2');
    await expect(() =>
      disputeResolver
        .connect(arbitrator)
        .resolveDispute(1n, true, awardWei, 3, ethers.keccak256(ethers.toUtf8Bytes('res-crit'))),
    ).to.changeEtherBalances([escrow, researcher], [-awardWei, awardWei]);

    const stats = await reputation.getResearcherStats(researcher.address);
    expect(stats.points).to.equal(100n);
    expect(stats.acceptedReports).to.equal(1n);
    expect(stats.lowCount).to.equal(0n);
    expect(stats.criticalCount).to.equal(1n);
  });

  it('supports deploying protocol with a separate admin address from deployer', async () => {
    const [, arbitrator, separateAdmin] = await ethers.getSigners();
    const deployed = await deployProtocol(separateAdmin.address, arbitrator.address);
    const factory = await ethers.getContractAt('BountyFactory', deployed.factoryAddress);
    const adminRole = await factory.DEFAULT_ADMIN_ROLE();
    expect(await factory.hasRole(adminRole, separateAdmin.address)).to.equal(true);
  });
});
