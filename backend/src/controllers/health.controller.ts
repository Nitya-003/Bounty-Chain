import { Request, Response } from 'express';
import { env } from '../config/env';
import { getDatabaseStatus } from '../db/mongoose';
import { isIpfsConfigured } from '../services/ipfs.service';

export function getHealth(_req: Request, res: Response): void {
  const db = getDatabaseStatus();

  res.status(200).json({
    success: true,
    data: {
      service: 'bountychain-backend',
      environment: env.NODE_ENV,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      database: db,
      storage: {
        ipfsConfigured: isIpfsConfigured(),
        encryptionModel: 'hybrid-aes256gcm-rsaoaep',
        vaultConfigured: Boolean(env.VAULT_STORAGE_DIR),
      },
      blockchain: {
        chainId: env.CHAIN_ID,
        factoryContractConfigured: Boolean(env.BOUNTY_FACTORY_ADDRESS),
        escrowContractConfigured: Boolean(env.BOUNTY_ESCROW_ADDRESS),
        registryContractConfigured: Boolean(env.SUBMISSION_REGISTRY_ADDRESS),
        reputationContractConfigured: Boolean(env.REPUTATION_CONTRACT_ADDRESS),
        disputeContractConfigured: Boolean(env.DISPUTE_RESOLVER_ADDRESS),
      },
    },
  });
}
