import { ethers } from 'hardhat';
import { deployProtocol } from './deploy';

/**
 * End-to-end local Hardhat interaction script demonstrating:
 * - Organization authorization & bounty campaign creation
 * - Escrow deposit
 * - Encrypted report hash registration
 * - Triage acceptance & ETH payout
 * - On-chain reputation inspection
 */
async function main(): Promise<void> {
  const network = await ethers.provider.getNetwork();
  if (network.chainId === 1n) {
    throw new Error('Refusing to run interaction script on Ethereum Mainnet.');
  }

  const [admin, arbitrator, organization, researcher] = await ethers.getSigners();
  const deployed = await deployProtocol(admin.address, arbitrator.address);

  const factory = await ethers.getContractAt('BountyFactory', deployed.factoryAddress);
  const escrow = await ethers.getContractAt('BountyEscrow', deployed.escrowAddress);
  const registry = await ethers.getContractAt('SubmissionRegistry', deployed.registryAddress);
  const reputation = await ethers.getContractAt('Reputation', deployed.reputationAddress);

  await (await factory.connect(admin).authorizeOrganization(organization.address)).wait();

  const deadline = BigInt(Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60);
  const metadataHash = ethers.keccak256(ethers.toUtf8Bytes('ipfs://QmProgramMetadataV1'));
  const scopeHash = ethers.keccak256(ethers.toUtf8Bytes('ipfs://QmProgramScopeV1'));

  await (
    await factory
      .connect(organization)
      .createBounty('Core Vault Audit', metadataHash, scopeHash, ethers.parseEther('10'), deadline)
  ).wait();

  await (await escrow.connect(organization).deposit(1n, { value: ethers.parseEther('5') })).wait();

  const reportMetadataHash = ethers.keccak256(ethers.toUtf8Bytes('ipfs://QmEncryptedEnvelope'));
  const reportHash = ethers.keccak256(ethers.toUtf8Bytes('sha256-confidential-poc-digest'));

  await (
    await registry.connect(researcher).registerSubmission(1n, reportMetadataHash, reportHash, 3)
  ).wait();

  await (await registry.connect(organization).markUnderReview(1n)).wait();
  await (
    await registry.connect(organization).acceptSubmission(1n, 3, ethers.parseEther('2.5'))
  ).wait();

  await (await escrow.connect(organization).releaseReward(1n, 1n)).wait();

  const stats = await reputation.getResearcherStats(researcher.address);
  console.log('Interaction complete. Researcher stats:', {
    points: stats.points.toString(),
    acceptedReports: stats.acceptedReports.toString(),
    paidReports: stats.paidReports.toString(),
    totalRewardsEth: ethers.formatEther(stats.totalRewardsWei),
  });
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
