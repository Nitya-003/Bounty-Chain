import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { signAccessToken } from '../src/services/token.service';

describe('Backend REST API & OpenAPI Surface', () => {
  const app = createApp();

  it('GET /api/v1/health returns structured service and contract status', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.service).toBe('bountychain-backend');
    expect(res.body.data.blockchain).toHaveProperty('factoryContractConfigured');
    expect(res.body.data.blockchain).toHaveProperty('escrowContractConfigured');
    expect(res.body.data.blockchain).toHaveProperty('disputeContractConfigured');
  });

  it('GET /api/v1/openapi.json serves OpenAPI 3.0.3 documentation', async () => {
    const res = await request(app).get('/api/v1/openapi.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.0.3');
    expect(res.body.paths).toHaveProperty('/auth/register');
    expect(res.body.paths).toHaveProperty('/bounties');
    expect(res.body.paths).toHaveProperty('/submissions');
    expect(res.body.paths).toHaveProperty('/rewards/verify-tx');
  });

  it('enforces authentication on protected routes including encrypted submission access', async () => {
    const protectedEndpoints = [
      { method: 'get' as const, path: '/api/v1/auth/me' },
      { method: 'get' as const, path: '/api/v1/organizations/dashboard' },
      { method: 'get' as const, path: '/api/v1/submissions/my' },
      { method: 'get' as const, path: '/api/v1/submissions/65f0a1b2c3d4e5f6a7b8c9d0/encrypted' },
      { method: 'get' as const, path: '/api/v1/submissions/65f0a1b2c3d4e5f6a7b8c9d0/access-logs' },
      { method: 'post' as const, path: '/api/v1/keys/register' },
      { method: 'get' as const, path: '/api/v1/rewards' },
      { method: 'get' as const, path: '/api/v1/disputes' },
      { method: 'get' as const, path: '/api/v1/notifications' },
    ];

    for (const ep of protectedEndpoints) {
      const res = await request(app)[ep.method](ep.path);
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    }
  });

  it('enforces Zod request validation across auth and bounty endpoints', async () => {
    const orgToken = signAccessToken({
      userId: '65f0a1b2c3d4e5f6a7b8c9d0',
      role: 'organization',
      handle: 'aegis',
    });

    const invalidRegister = await request(app).post('/api/v1/auth/register').send({
      email: 'not-an-email',
      password: '123',
      handle: 'a',
    });
    expect(invalidRegister.status).toBe(400);
    expect(invalidRegister.body.error.message).toBe('Request validation failed');

    const invalidWallet = await request(app).post('/api/v1/auth/wallet/challenge').send({
      walletAddress: '0x123',
    });
    expect(invalidWallet.status).toBe(400);

    const invalidQuery = await request(app).get('/api/v1/bounties?status=invalid_status');
    expect(invalidQuery.status).toBe(400);

    // Authenticated route checks MongoDB user state cleanly (503 when MongoDB is not running)
    const txWithOfflineDb = await request(app)
      .post('/api/v1/rewards/verify-tx')
      .set('Authorization', `Bearer ${orgToken}`)
      .send({ txHash: 'bad-hash' });
    expect(txWithOfflineDb.status).toBe(503);
  });

  it('returns 404 for unknown routes via centralized error handler', async () => {
    const res = await request(app).get('/api/v1/non-existent');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.message).toContain('Route not found');
  });
});
