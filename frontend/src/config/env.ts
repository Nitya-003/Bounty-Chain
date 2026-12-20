export const frontendEnv = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  targetChainId: Number(import.meta.env.VITE_TARGET_CHAIN_ID || 31337),
  bountyFactoryAddress: (import.meta.env.VITE_BOUNTY_FACTORY_ADDRESS || '').trim(),
  bountyEscrowAddress: (import.meta.env.VITE_BOUNTY_ESCROW_ADDRESS || '').trim(),
  submissionRegistryAddress: (import.meta.env.VITE_SUBMISSION_REGISTRY_ADDRESS || '').trim(),
  reputationContractAddress: (import.meta.env.VITE_REPUTATION_CONTRACT_ADDRESS || '').trim(),
  disputeResolverAddress: (import.meta.env.VITE_DISPUTE_RESOLVER_ADDRESS || '').trim(),
} as const;
