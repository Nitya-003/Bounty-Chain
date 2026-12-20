import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/bountychain'),
  JWT_ACCESS_SECRET: z.string().optional().or(z.literal('')),
  JWT_REFRESH_SECRET: z.string().optional().or(z.literal('')),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  VAULT_STORAGE_DIR: z.string().default(path.resolve(process.cwd(), 'storage', 'vault')),
  IPFS_API_URL: z.string().url().optional().or(z.literal('')),
  IPFS_GATEWAY_URL: z.string().url().default('https://ipfs.io/ipfs'),
  PINATA_JWT: z.string().optional().or(z.literal('')),
  CHAIN_RPC_URL: z.string().default('http://127.0.0.1:8545'),
  CHAIN_ID: z.coerce.number().int().positive().default(31337),
  BOUNTY_FACTORY_ADDRESS: z.string().optional().or(z.literal('')),
  BOUNTY_ESCROW_ADDRESS: z.string().optional().or(z.literal('')),
  SUBMISSION_REGISTRY_ADDRESS: z.string().optional().or(z.literal('')),
  REPUTATION_CONTRACT_ADDRESS: z.string().optional().or(z.literal('')),
  DISPUTE_RESOLVER_ADDRESS: z.string().optional().or(z.literal('')),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const raw = parsed.data;

if (
  raw.NODE_ENV === 'production' &&
  (!raw.JWT_ACCESS_SECRET ||
    raw.JWT_ACCESS_SECRET.length < 32 ||
    !raw.JWT_REFRESH_SECRET ||
    raw.JWT_REFRESH_SECRET.length < 32)
) {
  console.error('Production requires JWT_ACCESS_SECRET and JWT_REFRESH_SECRET (>= 32 chars).');
  process.exit(1);
}

const ephemeralAccessSecret = crypto.randomBytes(32).toString('hex');
const ephemeralRefreshSecret = crypto.randomBytes(32).toString('hex');

export const env = {
  ...raw,
  JWT_ACCESS_SECRET: raw.JWT_ACCESS_SECRET || ephemeralAccessSecret,
  JWT_REFRESH_SECRET: raw.JWT_REFRESH_SECRET || ephemeralRefreshSecret,
};
