import {
  BrowserProvider,
  Contract,
  ContractTransactionResponse,
  formatEther,
  parseEther,
} from 'ethers';
import {
  BOUNTY_ESCROW_ABI,
  BOUNTY_FACTORY_ABI,
  CONTRACT_ADDRESSES,
  ContractKey,
  DISPUTE_RESOLVER_ABI,
  REPUTATION_ABI,
  SUBMISSION_REGISTRY_ABI,
} from '../config/contracts';
import type { SeverityLevel } from '../types';
import { getChainLabel, getEthereumProvider, isSupportedChain, parseWalletError } from './web3';

const SEVERITY_INDEX: Record<SeverityLevel, number> = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3,
};

export interface OnChainTxCallbacks {
  onSubmitted?: (txHash: string, chainId: number) => void;
}

export interface OnChainTxReceiptSummary {
  txHash: string;
  blockNumber: number;
  chainId: number;
}

const ABI_BY_KEY: Record<ContractKey, readonly string[]> = {
  factory: BOUNTY_FACTORY_ABI,
  escrow: BOUNTY_ESCROW_ABI,
  registry: SUBMISSION_REGISTRY_ABI,
  reputation: REPUTATION_ABI,
  dispute: DISPUTE_RESOLVER_ABI,
};

async function resolveVerifiedContract(key: ContractKey, withSigner: boolean) {
  const ethereum = getEthereumProvider();
  if (!ethereum) {
    throw new Error('MetaMask is not installed in this browser.');
  }

  const address = CONTRACT_ADDRESSES[key];
  if (!address || !/^0x[a-fA-F0-9]{40}$/.test(address)) {
    throw new Error(
      `Contract address for '${key}' is not configured. Set VITE_BOUNTY_*_ADDRESS in frontend/.env.`,
    );
  }

  const provider = new BrowserProvider(ethereum);
  const network = await provider.getNetwork();
  const chainId = Number(network.chainId);

  if (!isSupportedChain(chainId)) {
    throw new Error(
      `Unsupported network (${getChainLabel(chainId)}). Switch MetaMask to Hardhat Localhost (31337) or Ethereum Sepolia (11155111).`,
    );
  }

  const code = await provider.getCode(address);
  if (!code || code === '0x') {
    throw new Error(
      `No contract bytecode found at ${address} on ${getChainLabel(chainId)}. Verify your deployment and network.`,
    );
  }

  const runner = withSigner ? await provider.getSigner() : provider;
  const contract = new Contract(address, ABI_BY_KEY[key], runner);

  return { contract, provider, chainId };
}

async function sendAndAwaitTx(
  txPromise: Promise<ContractTransactionResponse>,
  chainId: number,
  callbacks?: OnChainTxCallbacks,
) {
  try {
    const tx = await txPromise;
    callbacks?.onSubmitted?.(tx.hash, chainId);
    const receipt = await tx.wait();
    if (!receipt || receipt.status !== 1) {
      throw new Error('On-chain transaction reverted.');
    }
    return {
      txHash: receipt.hash,
      blockNumber: receipt.blockNumber,
      chainId,
      receipt,
    };
  } catch (err) {
    throw new Error(parseWalletError(err));
  }
}

export async function createBountyOnChain(
  params: {
    title: string;
    metadataHash: string;
    scopeHash: string;
    maxRewardEth: string;
    deadlineUnix: number;
  },
  callbacks?: OnChainTxCallbacks,
): Promise<OnChainTxReceiptSummary & { onChainBountyId?: number }> {
  const { contract, chainId } = await resolveVerifiedContract('factory', true);
  const result = await sendAndAwaitTx(
    contract.createBounty(
      params.title,
      params.metadataHash,
      params.scopeHash,
      parseEther(params.maxRewardEth),
      params.deadlineUnix,
    ),
    chainId,
    callbacks,
  );

  let onChainBountyId: number | undefined;
  for (const log of result.receipt.logs) {
    try {
      const parsed = contract.interface.parseLog(log);
      if (parsed?.name === 'BountyCreated') {
        onChainBountyId = Number(parsed.args.bountyId);
        break;
      }
    } catch {
      // Ignore logs from unrelated contracts
    }
  }

  return {
    txHash: result.txHash,
    blockNumber: result.blockNumber,
    chainId: result.chainId,
    onChainBountyId,
  };
}

export async function depositEscrowOnChain(
  onChainBountyId: number,
  amountEth: string,
  callbacks?: OnChainTxCallbacks,
): Promise<OnChainTxReceiptSummary & { newAvailableEth?: string }> {
  const { contract, chainId } = await resolveVerifiedContract('escrow', true);
  const result = await sendAndAwaitTx(
    contract.deposit(onChainBountyId, { value: parseEther(amountEth) }),
    chainId,
    callbacks,
  );

  let newAvailableEth: string | undefined;
  for (const log of result.receipt.logs) {
    try {
      const parsed = contract.interface.parseLog(log);
      if (parsed?.name === 'EscrowDeposited') {
        newAvailableEth = formatEther(parsed.args.newAvailableBalance as bigint);
        break;
      }
    } catch {
      // Ignore
    }
  }

  return {
    txHash: result.txHash,
    blockNumber: result.blockNumber,
    chainId: result.chainId,
    newAvailableEth,
  };
}

export async function getEscrowBalancesOnChain(onChainBountyId: number): Promise<{
  availableEth: string;
  lockedMilestonesEth: string;
  totalDepositedEth: string;
  totalReleasedEth: string;
  totalRefundedEth: string;
}> {
  const { contract } = await resolveVerifiedContract('escrow', false);
  const [available, locked, deposited, released, refunded] = await Promise.all([
    contract.availableBalance(onChainBountyId) as Promise<bigint>,
    contract.lockedForMilestones(onChainBountyId) as Promise<bigint>,
    contract.totalDeposited(onChainBountyId) as Promise<bigint>,
    contract.totalReleased(onChainBountyId) as Promise<bigint>,
    contract.totalRefunded(onChainBountyId) as Promise<bigint>,
  ]);

  return {
    availableEth: formatEther(available),
    lockedMilestonesEth: formatEther(locked),
    totalDepositedEth: formatEther(deposited),
    totalReleasedEth: formatEther(released),
    totalRefundedEth: formatEther(refunded),
  };
}

export async function cancelAndRefundBountyOnChain(
  onChainBountyId: number,
  callbacks?: OnChainTxCallbacks,
): Promise<OnChainTxReceiptSummary> {
  const { contract: factory, chainId } = await resolveVerifiedContract('factory', true);
  // 2 = BountyStatus.CANCELLED
  await sendAndAwaitTx(factory.setBountyStatus(onChainBountyId, 2), chainId, callbacks);

  const { contract: escrow } = await resolveVerifiedContract('escrow', true);
  const refundResult = await sendAndAwaitTx(
    escrow.refundRemainingBalance(onChainBountyId),
    chainId,
    callbacks,
  );

  return {
    txHash: refundResult.txHash,
    blockNumber: refundResult.blockNumber,
    chainId: refundResult.chainId,
  };
}

export async function registerSubmissionOnChain(
  params: {
    onChainBountyId: number;
    metadataHash: string;
    reportHash: string;
    severity: SeverityLevel;
  },
  callbacks?: OnChainTxCallbacks,
): Promise<OnChainTxReceiptSummary & { onChainSubmissionId?: number }> {
  const { contract, chainId } = await resolveVerifiedContract('registry', true);
  const result = await sendAndAwaitTx(
    contract.registerSubmission(
      params.onChainBountyId,
      params.metadataHash,
      params.reportHash,
      SEVERITY_INDEX[params.severity],
    ),
    chainId,
    callbacks,
  );

  let onChainSubmissionId: number | undefined;
  for (const log of result.receipt.logs) {
    try {
      const parsed = contract.interface.parseLog(log);
      if (parsed?.name === 'SubmissionRegistered') {
        onChainSubmissionId = Number(parsed.args.submissionId);
        break;
      }
    } catch {
      // Ignore
    }
  }

  return {
    txHash: result.txHash,
    blockNumber: result.blockNumber,
    chainId: result.chainId,
    onChainSubmissionId,
  };
}

export async function acceptSubmissionOnChain(
  params: {
    onChainSubmissionId: number;
    severity: SeverityLevel;
    agreedRewardEth: string;
  },
  callbacks?: OnChainTxCallbacks,
): Promise<OnChainTxReceiptSummary> {
  const { contract, chainId } = await resolveVerifiedContract('registry', true);
  const result = await sendAndAwaitTx(
    contract.acceptSubmission(
      params.onChainSubmissionId,
      SEVERITY_INDEX[params.severity],
      parseEther(params.agreedRewardEth),
    ),
    chainId,
    callbacks,
  );
  return { txHash: result.txHash, blockNumber: result.blockNumber, chainId: result.chainId };
}

export async function rejectSubmissionOnChain(
  onChainSubmissionId: number,
  callbacks?: OnChainTxCallbacks,
): Promise<OnChainTxReceiptSummary> {
  const { contract, chainId } = await resolveVerifiedContract('registry', true);
  const result = await sendAndAwaitTx(
    contract.rejectSubmission(onChainSubmissionId),
    chainId,
    callbacks,
  );
  return { txHash: result.txHash, blockNumber: result.blockNumber, chainId: result.chainId };
}

export async function releaseRewardOnChain(
  onChainBountyId: number,
  onChainSubmissionId: number,
  callbacks?: OnChainTxCallbacks,
): Promise<OnChainTxReceiptSummary> {
  const { contract, chainId } = await resolveVerifiedContract('escrow', true);
  const result = await sendAndAwaitTx(
    contract.releaseReward(onChainBountyId, onChainSubmissionId),
    chainId,
    callbacks,
  );
  return { txHash: result.txHash, blockNumber: result.blockNumber, chainId: result.chainId };
}

export async function createMilestonePlanOnChain(
  onChainBountyId: number,
  onChainSubmissionId: number,
  milestoneAmountsEth: string[],
  callbacks?: OnChainTxCallbacks,
): Promise<OnChainTxReceiptSummary> {
  const { contract, chainId } = await resolveVerifiedContract('escrow', true);
  const result = await sendAndAwaitTx(
    contract.createMilestonePlan(
      onChainBountyId,
      onChainSubmissionId,
      milestoneAmountsEth.map((amt) => parseEther(amt)),
    ),
    chainId,
    callbacks,
  );
  return { txHash: result.txHash, blockNumber: result.blockNumber, chainId: result.chainId };
}

export async function createMilestonePlanByPercentagesOnChain(
  onChainBountyId: number,
  onChainSubmissionId: number,
  percentages: number[],
  labels: string[],
  callbacks?: OnChainTxCallbacks,
): Promise<OnChainTxReceiptSummary> {
  const { contract, chainId } = await resolveVerifiedContract('escrow', true);
  const result = await sendAndAwaitTx(
    contract.createMilestonePlanByPercentages(
      onChainBountyId,
      onChainSubmissionId,
      percentages,
      labels,
    ),
    chainId,
    callbacks,
  );
  return { txHash: result.txHash, blockNumber: result.blockNumber, chainId: result.chainId };
}

export async function releaseMilestoneOnChain(
  onChainSubmissionId: number,
  milestoneIndex: number,
  callbacks?: OnChainTxCallbacks,
): Promise<OnChainTxReceiptSummary> {
  const { contract, chainId } = await resolveVerifiedContract('escrow', true);
  const result = await sendAndAwaitTx(
    contract.releaseMilestone(onChainSubmissionId, milestoneIndex),
    chainId,
    callbacks,
  );
  return { txHash: result.txHash, blockNumber: result.blockNumber, chainId: result.chainId };
}

export async function raiseDisputeOnChain(
  onChainSubmissionId: number,
  evidenceHash: string,
  callbacks?: OnChainTxCallbacks,
): Promise<OnChainTxReceiptSummary & { onChainDisputeId?: number }> {
  const { contract, chainId } = await resolveVerifiedContract('dispute', true);
  const result = await sendAndAwaitTx(
    contract.raiseDispute(onChainSubmissionId, evidenceHash),
    chainId,
    callbacks,
  );

  let onChainDisputeId: number | undefined;
  for (const log of result.receipt.logs) {
    try {
      const parsed = contract.interface.parseLog(log);
      if (parsed?.name === 'DisputeRaised') {
        onChainDisputeId = Number(parsed.args.disputeId);
        break;
      }
    } catch {
      // Ignore
    }
  }

  return {
    txHash: result.txHash,
    blockNumber: result.blockNumber,
    chainId: result.chainId,
    onChainDisputeId,
  };
}

export async function resolveDisputeOnChain(
  params: {
    onChainDisputeId: number;
    awardResearcher: boolean;
    payoutEth: string;
    severity: SeverityLevel;
    resolutionHash: string;
  },
  callbacks?: OnChainTxCallbacks,
): Promise<OnChainTxReceiptSummary> {
  const { contract, chainId } = await resolveVerifiedContract('dispute', true);
  const result = await sendAndAwaitTx(
    contract.resolveDispute(
      params.onChainDisputeId,
      params.awardResearcher,
      params.awardResearcher ? parseEther(params.payoutEth) : 0n,
      SEVERITY_INDEX[params.severity],
      params.resolutionHash,
    ),
    chainId,
    callbacks,
  );
  return { txHash: result.txHash, blockNumber: result.blockNumber, chainId: result.chainId };
}

export async function getResearcherReputationOnChain(researcherAddress: string): Promise<{
  points: number;
  acceptedReports: number;
  rejectedReports: number;
  paidReports: number;
  completedMilestones: number;
  totalRewardsEth: string;
  rankTier: string;
}> {
  const { contract } = await resolveVerifiedContract('reputation', false);
  const [stats, rankTier] = await Promise.all([
    contract.getResearcherStats(researcherAddress) as Promise<{
      points: bigint;
      acceptedReports: bigint;
      rejectedReports: bigint;
      paidReports: bigint;
      completedMilestones: bigint;
      totalRewardsWei: bigint;
    }>,
    contract.getResearcherRankTier(researcherAddress) as Promise<string>,
  ]);
  return {
    points: Number(stats.points),
    acceptedReports: Number(stats.acceptedReports),
    rejectedReports: Number(stats.rejectedReports),
    paidReports: Number(stats.paidReports),
    completedMilestones: Number(stats.completedMilestones),
    totalRewardsEth: formatEther(stats.totalRewardsWei),
    rankTier,
  };
}
