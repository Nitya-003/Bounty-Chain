export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'BountyChain REST API',
    version: '1.0.0',
    description:
      'Decentralized cybersecurity bug bounty backend API with encrypted off-chain vulnerability storage, RBAC JWT & wallet authentication, and Ethers.js smart contract verification.',
  },
  servers: [{ url: '/api/v1', description: 'API v1 Base Path' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  tags: [
    { name: 'Health', description: 'Service, DB, storage, and blockchain readiness' },
    { name: 'Auth', description: 'Registration, login, wallet signatures, and JWT rotation' },
    { name: 'Keys', description: 'Authenticated RSA-OAEP public key registration & exchange' },
    { name: 'Organizations', description: 'Organization profile & dashboard metrics' },
    { name: 'Bounties', description: 'Bug bounty campaign lifecycle & search' },
    { name: 'Submissions', description: 'Encrypted vulnerability report submission & triage' },
    {
      name: 'Rewards',
      description: 'Escrow telemetry, reward history, and on-chain tx verification',
    },
    { name: 'Reputation', description: 'Researcher rankings & achievement profiles' },
    { name: 'Disputes', description: 'Arbitration escalation & resolution' },
    { name: 'Notifications', description: 'User event notifications' },
  ],
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Get API, MongoDB, encryption, IPFS, and contract status',
        responses: { '200': { description: 'Structured health check response' } },
      },
    },
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a researcher or organization account',
        responses: {
          '201': { description: 'Account created with access & refresh tokens' },
          '409': { description: 'Email or handle already registered' },
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Authenticate with email & password',
        responses: { '200': { description: 'JWT access and refresh tokens' } },
      },
    },
    '/auth/wallet/challenge': {
      post: {
        tags: ['Auth'],
        summary: 'Issue a single-use cryptographic signing nonce for a wallet address',
        responses: { '200': { description: 'Signing challenge message' } },
      },
    },
    '/auth/wallet/verify': {
      post: {
        tags: ['Auth'],
        summary: 'Verify signed wallet message and issue JWT session tokens',
        responses: { '200': { description: 'Authenticated wallet session' } },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate refresh token and issue a fresh token pair',
        responses: { '200': { description: 'Fresh access & refresh tokens' } },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        security: [{ bearerAuth: [] }],
        summary: 'Get current authenticated user profile',
        responses: { '200': { description: 'Current user profile' } },
      },
      patch: {
        tags: ['Auth'],
        security: [{ bearerAuth: [] }],
        summary: 'Update current authenticated user profile',
        responses: { '200': { description: 'Updated profile' } },
      },
    },
    '/organizations': {
      post: {
        tags: ['Organizations'],
        security: [{ bearerAuth: [] }],
        summary: 'Create an organization profile',
        responses: { '201': { description: 'Organization created' } },
      },
    },
    '/organizations/dashboard': {
      get: {
        tags: ['Organizations'],
        security: [{ bearerAuth: [] }],
        summary: 'Retrieve organization metrics, escrow, and pending reports',
        responses: { '200': { description: 'Organization dashboard telemetry' } },
      },
    },
    '/bounties': {
      get: {
        tags: ['Bounties'],
        summary: 'Search, filter, sort, and paginate bounty programs',
        responses: { '200': { description: 'Paginated bounty list' } },
      },
      post: {
        tags: ['Bounties'],
        security: [{ bearerAuth: [] }],
        summary: 'Create a new bounty campaign (organization role)',
        responses: { '201': { description: 'Bounty created' } },
      },
    },
    '/bounties/{id}': {
      get: {
        tags: ['Bounties'],
        summary: 'Retrieve individual bounty details',
        responses: { '200': { description: 'Bounty detail' }, '404': { description: 'Not found' } },
      },
      patch: {
        tags: ['Bounties'],
        security: [{ bearerAuth: [] }],
        summary: 'Update eligible fields on an active/paused bounty',
        responses: { '200': { description: 'Bounty updated' } },
      },
    },
    '/submissions': {
      post: {
        tags: ['Submissions'],
        security: [{ bearerAuth: [] }],
        summary: 'Submit an AES-256-GCM encrypted vulnerability report (with optional attachments)',
        responses: { '201': { description: 'Encrypted report persisted' } },
      },
    },
    '/submissions/my': {
      get: {
        tags: ['Submissions'],
        security: [{ bearerAuth: [] }],
        summary: 'List submissions created by the authenticated researcher',
        responses: { '200': { description: 'Researcher submission metadata' } },
      },
    },
    '/submissions/organization': {
      get: {
        tags: ['Submissions'],
        security: [{ bearerAuth: [] }],
        summary: 'List submissions targeting the authenticated organization',
        responses: { '200': { description: 'Organization submission metadata' } },
      },
    },
    '/keys/register': {
      post: {
        tags: ['Keys'],
        security: [{ bearerAuth: [] }],
        summary: 'Register RSA-OAEP public encryption key with optional wallet-signed binding',
        responses: { '200': { description: 'Public key & SHA-256 fingerprint registered' } },
      },
    },
    '/keys/bounty/{bountyId}': {
      get: {
        tags: ['Keys'],
        summary: 'Retrieve target organization public encryption key & wallet binding proof',
        responses: { '200': { description: 'Recipient SPKI public key PEM' } },
      },
    },
    '/submissions/{id}/encrypted': {
      get: {
        tags: ['Submissions'],
        security: [{ bearerAuth: [] }],
        summary:
          'Retrieve client-encrypted report envelope (strictly researcher owner or org owner)',
        responses: {
          '200': { description: 'Opaque encrypted envelope for client-side decryption' },
          '403': { description: 'Forbidden (logged as SUBMISSION_ACCESS_DENIED)' },
        },
      },
    },
    '/submissions/{id}/access-logs': {
      get: {
        tags: ['Submissions'],
        security: [{ bearerAuth: [] }],
        summary: 'Retrieve audit access logs for a vulnerability submission',
        responses: { '200': { description: 'Audit log entries' } },
      },
    },
    '/submissions/{id}/retention': {
      patch: {
        tags: ['Submissions'],
        security: [{ bearerAuth: [] }],
        summary: 'Update report retention policy, archive, or securely purge encrypted payload',
        responses: { '200': { description: 'Retention policy updated' } },
      },
    },
    '/submissions/{id}/review': {
      patch: {
        tags: ['Submissions'],
        security: [{ bearerAuth: [] }],
        summary: 'Triage, accept, or reject a vulnerability submission',
        responses: { '200': { description: 'Updated submission review state' } },
      },
    },
    '/submissions/{id}/milestones/{index}': {
      patch: {
        tags: ['Submissions'],
        security: [{ bearerAuth: [] }],
        summary: 'Update milestone payment release state',
        responses: { '200': { description: 'Milestone updated' } },
      },
    },
    '/rewards': {
      get: {
        tags: ['Rewards'],
        security: [{ bearerAuth: [] }],
        summary: 'Retrieve reward payout history',
        responses: { '200': { description: 'Reward records' } },
      },
    },
    '/rewards/escrow/{bountyId}': {
      get: {
        tags: ['Rewards'],
        summary: 'Retrieve DB and live on-chain BountyEscrow balances for a bounty',
        responses: { '200': { description: 'Escrow telemetry' } },
      },
    },
    '/rewards/verify-tx': {
      post: {
        tags: ['Rewards'],
        security: [{ bearerAuth: [] }],
        summary: 'Verify an Ethereum txHash directly via RPC receipt & contract events',
        responses: { '200': { description: 'Verified Transaction record' } },
      },
    },
    '/rewards/transactions': {
      get: {
        tags: ['Rewards'],
        security: [{ bearerAuth: [] }],
        summary: 'Retrieve verified blockchain transaction history',
        responses: { '200': { description: 'Transaction records' } },
      },
    },
    '/reputation/rankings': {
      get: {
        tags: ['Reputation'],
        summary: 'Retrieve paginated researcher reputation leaderboard',
        responses: { '200': { description: 'Ranked researcher stats' } },
      },
    },
    '/reputation/{identifier}': {
      get: {
        tags: ['Reputation'],
        summary: 'Retrieve researcher reputation by wallet address or userId',
        responses: { '200': { description: 'Reputation profile' } },
      },
    },
    '/disputes': {
      get: {
        tags: ['Disputes'],
        security: [{ bearerAuth: [] }],
        summary: 'List disputes relevant to the authenticated user',
        responses: { '200': { description: 'Dispute records' } },
      },
      post: {
        tags: ['Disputes'],
        security: [{ bearerAuth: [] }],
        summary: 'Raise a dispute on an eligible submission',
        responses: { '201': { description: 'Dispute opened' } },
      },
    },
    '/disputes/{id}/resolve': {
      patch: {
        tags: ['Disputes'],
        security: [{ bearerAuth: [] }],
        summary: 'Arbitrate and resolve an active dispute (admin role)',
        responses: { '200': { description: 'Dispute resolved' } },
      },
    },
    '/notifications': {
      get: {
        tags: ['Notifications'],
        security: [{ bearerAuth: [] }],
        summary: 'List notifications for authenticated user',
        responses: { '200': { description: 'Notification list' } },
      },
    },
  },
} as const;
