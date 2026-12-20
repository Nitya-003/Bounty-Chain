import { Contract, Interface, JsonRpcProvider, LogDescription, formatEther } from 'ethers';
import mongoose from 'mongoose';
import {
  BOUNTY_ESCROW_ABI,
  BOUNTY_FACTORY_ABI,
  DISPUTE_RESOLVER_ABI,
  REPUTATION_ABI,
  SUBMISSION_REGISTRY_ABI,
} from '../config/contracts';
import { env } from '../config/env';
import { Bounty } from '../models/Bounty';
import { Dispute } from '../models/Dispute';
import { Reputation } from '../models/Reputation';
import { Reward } from '../models/Reward';
import { Submission } from '../models/Submission';
import { ITransaction, Transaction } from '../models/Transaction';
import { User } from '../models/User';
import { ApiError } from '../utils/ApiError';
import { logger } from '../utils/logger';
import { deriveVerifiedAchievements } from './reputation.service';

let sharedProvider: JsonRpcProvider | null = null;

export function getRpcProvider(): JsonRpcProvider {
  if (!sharedProvider) {
    sharedProvider = new JsonRpcProvider(env.CHAIN_RPC_URL);
  }
  return sharedProvider;
}

export interface VerifiedContractEntry {
  name: string;
  iface: Interface;
}

export interface ExtractedProtocolEvent {
  contractName: string;
  contractAddress: string;
  eventName: string;
  args: Record<string, unknown>;
}

const BOUNTY_STATUS_MAP = ['active', 'paused', 'cancelled', 'completed'] as const;
const SUBMISSION_STATUS_MAP = [
  'pending',
  'under_review',
  'accepted',
  'rejected',
  'paid',
  'disputed',
] as const;

export function buildConfiguredContractRegistry(
  addresses: Partial<{
    BOUNTY_FACTORY_ADDRESS: string;
    BOUNTY_ESCROW_ADDRESS: string;
    SUBMISSION_REGISTRY_ADDRESS: string;
    REPUTATION_CONTRACT_ADDRESS: string;
    DISPUTE_RESOLVER_ADDRESS: string;
  }> = env,
): Map<string, VerifiedContractEntry> {
  const map = new Map<string, VerifiedContractEntry>();
  const register = (address: string | undefined, name: string, abi: string[]) => {
    if (address && /^0x[a-fA-F0-9]{40}$/.test(address)) {
      map.set(address.toLowerCase(), { name, iface: new Interface(abi) });
    }
  };

  register(addresses.BOUNTY_FACTORY_ADDRESS, 'BountyFactory', BOUNTY_FACTORY_ABI);
  register(addresses.BOUNTY_ESCROW_ADDRESS, 'BountyEscrow', BOUNTY_ESCROW_ABI);
  register(addresses.SUBMISSION_REGISTRY_ADDRESS, 'SubmissionRegistry', SUBMISSION_REGISTRY_ABI);
  register(addresses.REPUTATION_CONTRACT_ADDRESS, 'Reputation', REPUTATION_ABI);
  register(addresses.DISPUTE_RESOLVER_ADDRESS, 'DisputeResolver', DISPUTE_RESOLVER_ABI);

  return map;
}

function serializeArgs(parsed: LogDescription): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  parsed.fragment.inputs.forEach((input, idx) => {
    const val = parsed.args[idx];
    result[input.name || String(idx)] = typeof val === 'bigint' ? val.toString() : val;
  });
  return result;
}

/**
 * Parses ONLY logs emitted by configured protocol contract addresses, preserving all events in multi-contract txns.
 */
export function extractVerifiedProtocolEvents(
  logs: ReadonlyArray<{ address?: string; topics: ReadonlyArray<string>; data: string }>,
  registry: Map<string, VerifiedContractEntry> = buildConfiguredContractRegistry(),
): ExtractedProtocolEvent[] {
  const extracted: ExtractedProtocolEvent[] = [];

  for (const log of logs) {
    const logAddress = log.address?.toLowerCase();
    if (!logAddress) continue;

    const entry = registry.get(logAddress);
    if (!entry) continue; // Ignore logs from unknown/unconfigured contracts

    try {
      const parsed = entry.iface.parseLog({
        topics: [...log.topics],
        data: log.data,
      });
      if (parsed) {
        extracted.push({
          contractName: entry.name,
          contractAddress: logAddress,
          eventName: parsed.name,
          args: serializeArgs(parsed),
        });
      }
    } catch {
      // Topic does not match an event on this configured contract ABI
    }
  }

  return extracted;
}

/**
 * Queries the Ethereum RPC directly for transaction receipt & verified contract logs.
 * Never trusts client-provided transaction status or spoofed contract addresses.
 */
export async function verifyAndSyncTransaction(txHash: string): Promise<ITransaction> {
  if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
    throw new ApiError(400, 'Invalid Ethereum transaction hash');
  }

  const provider = getRpcProvider();
  let receipt;
  let tx;
  let network;
  try {
    [network, receipt, tx] = await Promise.all([
      provider.getNetwork(),
      provider.getTransactionReceipt(txHash),
      provider.getTransaction(txHash),
    ]);
  } catch (error) {
    throw new ApiError(502, 'Unable to reach blockchain RPC to verify transaction', {
      error: error instanceof Error ? error.message : String(error),
    });
  }

  if (network.chainId !== BigInt(env.CHAIN_ID)) {
    throw new ApiError(502, 'Blockchain RPC chainId does not match configured CHAIN_ID');
  }

  if (!receipt || !tx) {
    throw new ApiError(404, 'Transaction not found or not yet mined on configured RPC');
  }

  const status = receipt.status === 1 ? 'confirmed' : 'reverted';
  const configuredContracts = buildConfiguredContractRegistry();
  const parsedEvents = extractVerifiedProtocolEvents(receipt.logs, configuredContracts);

  const primaryEvent = parsedEvents[0];
  const matchedContract = primaryEvent?.contractName ?? 'Unknown';
  const matchedEvent =
    primaryEvent?.eventName ??
    (status === 'confirmed' ? 'TransactionConfirmed' : 'TransactionReverted');
  const eventArgs: Record<string, unknown> = primaryEvent
    ? {
        ...primaryEvent.args,
        ...(parsedEvents.length > 1
          ? {
              events: parsedEvents.map((ev) => ({
                contractName: ev.contractName,
                eventName: ev.eventName,
                args: ev.args,
              })),
            }
          : {}),
      }
    : {};

  let onChainBountyId: number | undefined;
  let onChainSubmissionId: number | undefined;
  for (const ev of parsedEvents) {
    if (onChainBountyId === undefined && ev.args.bountyId !== undefined) {
      onChainBountyId = Number(ev.args.bountyId);
    }
    if (onChainSubmissionId === undefined && ev.args.submissionId !== undefined) {
      onChainSubmissionId = Number(ev.args.submissionId);
    }
  }

  // Synchronize DB state across ALL verified events in the receipt
  const normalizedHash = txHash.toLowerCase();
  if (status === 'confirmed' && mongoose.connection.readyState === 1) {
    const researchersToSync = new Set<string>();

    for (const ev of parsedEvents) {
      const bountyIdArg = ev.args.bountyId !== undefined ? Number(ev.args.bountyId) : undefined;
      const subIdArg =
        ev.args.submissionId !== undefined ? Number(ev.args.submissionId) : undefined;

      if (ev.eventName === 'BountyStatusUpdated' && bountyIdArg !== undefined) {
        const mappedStatus = BOUNTY_STATUS_MAP[Number(ev.args.newStatus)];
        if (mappedStatus) {
          await Bounty.updateOne(
            { onChainBountyId: bountyIdArg },
            { $set: { status: mappedStatus } },
          );
        }
      }

      if (
        ev.eventName === 'EscrowDeposited' &&
        bountyIdArg !== undefined &&
        ev.args.newAvailableBalance !== undefined
      ) {
        await Bounty.updateOne(
          { onChainBountyId: bountyIdArg },
          { $set: { escrowBalanceEth: formatEther(String(ev.args.newAvailableBalance)) } },
        );
      }

      if (ev.eventName === 'EscrowRefunded' && bountyIdArg !== undefined) {
        const escrowInfo = await getOnChainEscrowInfo(bountyIdArg);
        await Bounty.updateOne(
          { onChainBountyId: bountyIdArg },
          { $set: { escrowBalanceEth: escrowInfo?.availableEth ?? '0' } },
        );
      }

      if (ev.eventName === 'SubmissionStatusUpdated' && subIdArg !== undefined) {
        const mappedStatus = SUBMISSION_STATUS_MAP[Number(ev.args.newStatus)];
        if (mappedStatus) {
          await Submission.updateOne(
            { onChainSubmissionId: subIdArg },
            { $set: { status: mappedStatus } },
          );
        }
      }

      if (
        (ev.eventName === 'RewardReleased' || ev.eventName === 'MilestoneReleased') &&
        subIdArg !== undefined
      ) {
        const isFinalRelease = ev.eventName === 'RewardReleased' && ev.args.isPartial === false;
        const setPayload: Record<string, unknown> = { payoutTxHash: normalizedHash };
        if (isFinalRelease) {
          setPayload.status = 'paid';
        }
        if (ev.eventName === 'MilestoneReleased' && ev.args.milestoneIndex !== undefined) {
          const idx = Number(ev.args.milestoneIndex);
          setPayload[`milestones.${idx}.released`] = true;
          setPayload[`milestones.${idx}.txHash`] = normalizedHash;
        }
        await Submission.updateOne({ onChainSubmissionId: subIdArg }, { $set: setPayload });

        await Reward.updateMany(
          { txHash: normalizedHash },
          {
            $set: {
              verifiedOnChain: true,
              status: 'verified',
              blockNumber: receipt.blockNumber,
            },
          },
        );

        if (typeof ev.args.researcher === 'string') {
          researchersToSync.add(ev.args.researcher);
        }
      }

      if (
        (ev.eventName === 'ReputationPointsAwarded' ||
          ev.eventName === 'ReputationReconciled' ||
          ev.eventName === 'ReportRejectedRecorded' ||
          ev.eventName === 'MilestoneCompletedRecorded') &&
        typeof ev.args.researcher === 'string'
      ) {
        researchersToSync.add(ev.args.researcher);
      }

      if (ev.eventName === 'DisputeResolved' && ev.args.disputeId !== undefined) {
        await Dispute.updateOne(
          { onChainDisputeId: Number(ev.args.disputeId) },
          {
            $set: {
              status: ev.args.awardedToResearcher
                ? 'resolved_for_researcher'
                : 'resolved_for_organization',
              txHash: normalizedHash,
              resolvedAt: new Date(),
            },
          },
        );
      }
    }

    for (const researcherAddr of researchersToSync) {
      await syncResearcherReputationFromChain(researcherAddr);
    }
  }

  const saved = await Transaction.findOneAndUpdate(
    { txHash: normalizedHash },
    {
      txHash: normalizedHash,
      chainId: Number(network.chainId),
      contractName: matchedContract,
      eventName: matchedEvent,
      onChainBountyId,
      onChainSubmissionId,
      fromAddress: tx.from.toLowerCase(),
      toAddress: tx.to?.toLowerCase(),
      valueWei: tx.value.toString(),
      blockNumber: receipt.blockNumber,
      verified: parsedEvents.length > 0 || status === 'reverted',
      status,
      eventArgs,
    },
    { upsert: true, new: true },
  );

  return saved;
}

export async function syncResearcherReputationFromChain(walletAddress: string): Promise<void> {
  if (!env.REPUTATION_CONTRACT_ADDRESS || mongoose.connection.readyState !== 1) return;

  try {
    const provider = getRpcProvider();
    const repContract = new Contract(env.REPUTATION_CONTRACT_ADDRESS, REPUTATION_ABI, provider);
    const stats = (await repContract.getResearcherStats(walletAddress)) as {
      points: bigint;
      acceptedReports: bigint;
      rejectedReports: bigint;
      paidReports: bigint;
      completedMilestones: bigint;
      totalRewardsWei: bigint;
      criticalCount: bigint;
      highCount: bigint;
      mediumCount: bigint;
      lowCount: bigint;
    };

    const normalized = walletAddress.toLowerCase();
    const user = await User.findOne({ walletAddress: normalized }).lean();
    if (!user) return;

    const existing = await Reputation.findOne({ userId: user._id }).lean();
    const totalRewardsWei = stats.totalRewardsWei.toString();
    const achievements = deriveVerifiedAchievements({
      acceptedReports: Number(stats.acceptedReports),
      criticalCount: Number(stats.criticalCount),
      completedMilestones: Number(stats.completedMilestones),
      totalRewardsWei,
      existing: existing?.achievements,
    });

    await Reputation.updateOne(
      { userId: user._id },
      {
        $set: {
          walletAddress: normalized,
          handle: user.handle,
          points: Number(stats.points),
          acceptedReports: Number(stats.acceptedReports),
          rejectedReports: Number(stats.rejectedReports),
          paidReports: Number(stats.paidReports),
          completedMilestones: Number(stats.completedMilestones),
          totalRewardsWei,
          criticalCount: Number(stats.criticalCount),
          highCount: Number(stats.highCount),
          mediumCount: Number(stats.mediumCount),
          lowCount: Number(stats.lowCount),
          achievements,
        },
      },
      { upsert: true },
    );
  } catch (error) {
    logger.warn('Failed to sync researcher reputation from chain', {
      walletAddress,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export async function getOnChainEscrowInfo(onChainBountyId: number): Promise<{
  availableWei: string;
  availableEth: string;
  lockedMilestonesWei: string;
  totalDepositedWei: string;
  totalReleasedWei: string;
  totalRefundedWei: string;
} | null> {
  if (!env.BOUNTY_ESCROW_ADDRESS) return null;

  try {
    const provider = getRpcProvider();
    const escrow = new Contract(env.BOUNTY_ESCROW_ADDRESS, BOUNTY_ESCROW_ABI, provider);
    const [available, locked, deposited, released, refunded] = await Promise.all([
      escrow.availableBalance(onChainBountyId) as Promise<bigint>,
      escrow.lockedForMilestones(onChainBountyId) as Promise<bigint>,
      escrow.totalDeposited(onChainBountyId) as Promise<bigint>,
      escrow.totalReleased(onChainBountyId) as Promise<bigint>,
      escrow.totalRefunded(onChainBountyId) as Promise<bigint>,
    ]);

    return {
      availableWei: available.toString(),
      availableEth: formatEther(available),
      lockedMilestonesWei: locked.toString(),
      totalDepositedWei: deposited.toString(),
      totalReleasedWei: released.toString(),
      totalRefundedWei: refunded.toString(),
    };
  } catch (error) {
    logger.warn('Failed to fetch on-chain escrow info', {
      onChainBountyId,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

export async function startBlockchainEventSync(): Promise<() => void> {
  const cleanups: Array<() => void> = [];
  const hasAnyAddress = Boolean(
    env.BOUNTY_FACTORY_ADDRESS ||
    env.BOUNTY_ESCROW_ADDRESS ||
    env.SUBMISSION_REGISTRY_ADDRESS ||
    env.REPUTATION_CONTRACT_ADDRESS ||
    env.DISPUTE_RESOLVER_ADDRESS,
  );
  if (!hasAnyAddress) {
    return () => {};
  }

  try {
    const provider = getRpcProvider();
    await provider.getBlockNumber();

    const attachContractEvents = (address: string | undefined, abi: string[], events: string[]) => {
      if (!address) return;
      const contract = new Contract(address, abi, provider);
      const handler = async (...args: unknown[]) => {
        const eventPayload = args[args.length - 1] as { log?: { transactionHash?: string } };
        const txHash = eventPayload?.log?.transactionHash;
        if (txHash) {
          try {
            await verifyAndSyncTransaction(txHash);
          } catch (err) {
            logger.warn('Error syncing contract event tx', {
              txHash,
              error: err instanceof Error ? err.message : String(err),
            });
          }
        }
      };

      events.forEach((ev) => {
        void contract.on(ev, handler);
      });
      cleanups.push(() => {
        void contract.removeAllListeners();
      });
    };

    attachContractEvents(env.BOUNTY_FACTORY_ADDRESS, BOUNTY_FACTORY_ABI, [
      'BountyCreated',
      'BountyStatusUpdated',
    ]);
    attachContractEvents(env.BOUNTY_ESCROW_ADDRESS, BOUNTY_ESCROW_ABI, [
      'EscrowDeposited',
      'RewardReleased',
      'MilestoneReleased',
      'EscrowRefunded',
    ]);
    attachContractEvents(env.SUBMISSION_REGISTRY_ADDRESS, SUBMISSION_REGISTRY_ABI, [
      'SubmissionRegistered',
      'SubmissionStatusUpdated',
    ]);
    attachContractEvents(env.REPUTATION_CONTRACT_ADDRESS, REPUTATION_ABI, [
      'ReputationPointsAwarded',
      'ReputationReconciled',
    ]);
    attachContractEvents(env.DISPUTE_RESOLVER_ADDRESS, DISPUTE_RESOLVER_ABI, [
      'DisputeRaised',
      'DisputeResolved',
    ]);

    logger.info('Blockchain event listeners attached across deployed contracts', {
      chainId: env.CHAIN_ID,
    });
  } catch (error) {
    logger.warn('Blockchain RPC unreachable at startup; on-chain sync deferred', {
      rpcUrl: env.CHAIN_RPC_URL,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  return () => {
    cleanups.forEach((fn) => fn());
    if (sharedProvider) {
      sharedProvider.destroy();
      sharedProvider = null;
    }
  };
}
