import { BrowserProvider, Contract } from 'ethers';
import { useEffect, useState } from 'react';
import {
  BOUNTY_ESCROW_ABI,
  BOUNTY_FACTORY_ABI,
  CONTRACT_ADDRESSES,
  DISPUTE_RESOLVER_ABI,
  REPUTATION_ABI,
  SUBMISSION_REGISTRY_ABI,
} from '../config/contracts';
import { getEthereumProvider, isSupportedChain } from '../services/web3';

export interface LiveContractEvent {
  id: string;
  contract: string;
  eventName: string;
  summary: string;
  txHash: string;
  timestamp: string;
}

export function useContractEvents(chainId: number | null) {
  const [events, setEvents] = useState<LiveContractEvent[]>([]);

  useEffect(() => {
    const ethereum = getEthereumProvider();
    if (!ethereum || !isSupportedChain(chainId)) return;

    const provider = new BrowserProvider(ethereum);
    const cleanups: Array<() => void> = [];
    let cancelled = false;

    const pushEvent = (contract: string, eventName: string, summary: string, txHash: string) => {
      if (cancelled) return;
      setEvents((prev) => [
        {
          id: `${txHash}-${eventName}-${Date.now()}`,
          contract,
          eventName,
          summary,
          txHash,
          timestamp: new Date().toISOString(),
        },
        ...prev.slice(0, 19),
      ]);
    };

    const attachAll = async () => {
      try {
        if (CONTRACT_ADDRESSES.factory) {
          const factory = new Contract(CONTRACT_ADDRESSES.factory, BOUNTY_FACTORY_ABI, provider);
          const onBountyCreated = (
            bountyId: bigint,
            org: string,
            title: string,
            ev: { log?: { transactionHash?: string } },
          ) => {
            pushEvent(
              'BountyFactory',
              'BountyCreated',
              `Program #${bountyId} "${title}" by ${org.slice(0, 8)}...`,
              ev?.log?.transactionHash ?? '',
            );
          };
          void factory.on('BountyCreated', onBountyCreated);
          cleanups.push(() => void factory.removeAllListeners());
        }

        if (CONTRACT_ADDRESSES.escrow) {
          const escrow = new Contract(CONTRACT_ADDRESSES.escrow, BOUNTY_ESCROW_ABI, provider);
          void escrow.on(
            'EscrowDeposited',
            (
              bountyId: bigint,
              org: string,
              amt: bigint,
              _bal: bigint,
              ev: { log?: { transactionHash?: string } },
            ) => {
              pushEvent(
                'BountyEscrow',
                'FundsDeposited',
                `Bounty #${bountyId} funded (${amt.toString()} wei) by ${org.slice(0, 8)}...`,
                ev?.log?.transactionHash ?? '',
              );
            },
          );
          void escrow.on(
            'RewardReleased',
            (
              bountyId: bigint,
              subId: bigint,
              researcher: string,
              amt: bigint,
              _p: boolean,
              ev: { log?: { transactionHash?: string } },
            ) => {
              pushEvent(
                'BountyEscrow',
                'RewardReleased',
                `Bounty #${bountyId} / Sub #${subId} paid ${amt.toString()} wei to ${researcher.slice(0, 8)}...`,
                ev?.log?.transactionHash ?? '',
              );
            },
          );
          cleanups.push(() => void escrow.removeAllListeners());
        }

        if (CONTRACT_ADDRESSES.registry) {
          const registry = new Contract(
            CONTRACT_ADDRESSES.registry,
            SUBMISSION_REGISTRY_ABI,
            provider,
          );
          void registry.on(
            'SubmissionRegistered',
            (
              subId: bigint,
              bountyId: bigint,
              researcher: string,
              _m: string,
              _r: string,
              _s: number,
              ev: { log?: { transactionHash?: string } },
            ) => {
              pushEvent(
                'SubmissionRegistry',
                'SubmissionCreated',
                `Submission #${subId} on Bounty #${bountyId} by ${researcher.slice(0, 8)}...`,
                ev?.log?.transactionHash ?? '',
              );
            },
          );
          void registry.on(
            'SubmissionStatusUpdated',
            (
              subId: bigint,
              _prev: number,
              next: number,
              _actor: string,
              ev: { log?: { transactionHash?: string } },
            ) => {
              pushEvent(
                'SubmissionRegistry',
                'SubmissionStatusChanged',
                `Submission #${subId} status updated to code ${next}`,
                ev?.log?.transactionHash ?? '',
              );
            },
          );
          cleanups.push(() => void registry.removeAllListeners());
        }

        if (CONTRACT_ADDRESSES.reputation) {
          const rep = new Contract(CONTRACT_ADDRESSES.reputation, REPUTATION_ABI, provider);
          void rep.on(
            'ReputationPointsAwarded',
            (
              researcher: string,
              subId: bigint,
              _sev: number,
              pts: bigint,
              _tot: bigint,
              ev: { log?: { transactionHash?: string } },
            ) => {
              pushEvent(
                'Reputation',
                'ReputationUpdated',
                `+${pts} pts awarded to ${researcher.slice(0, 8)}... (Sub #${subId})`,
                ev?.log?.transactionHash ?? '',
              );
            },
          );
          cleanups.push(() => void rep.removeAllListeners());
        }

        if (CONTRACT_ADDRESSES.dispute) {
          const dispute = new Contract(CONTRACT_ADDRESSES.dispute, DISPUTE_RESOLVER_ABI, provider);
          void dispute.on(
            'DisputeRaised',
            (
              disputeId: bigint,
              subId: bigint,
              _bId: bigint,
              initiator: string,
              _eh: string,
              ev: { log?: { transactionHash?: string } },
            ) => {
              pushEvent(
                'DisputeResolver',
                'DisputeCreated',
                `Dispute #${disputeId} opened on Sub #${subId} by ${initiator.slice(0, 8)}...`,
                ev?.log?.transactionHash ?? '',
              );
            },
          );
          void dispute.on(
            'DisputeResolved',
            (
              disputeId: bigint,
              subId: bigint,
              awarded: boolean,
              _amt: bigint,
              _rh: string,
              ev: { log?: { transactionHash?: string } },
            ) => {
              pushEvent(
                'DisputeResolver',
                'DisputeResolved',
                `Dispute #${disputeId} (Sub #${subId}) resolved: ${awarded ? 'Awarded' : 'Rejected'}`,
                ev?.log?.transactionHash ?? '',
              );
            },
          );
          cleanups.push(() => void dispute.removeAllListeners());
        }
      } catch {
        // Provider or contracts may not be deployed on current chain
      }
    };

    void attachAll();

    return () => {
      cancelled = true;
      cleanups.forEach((fn) => fn());
    };
  }, [chainId]);

  return { events };
}
