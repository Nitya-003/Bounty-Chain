import { NextFunction, Request, Response } from 'express';
import { describe, expect, it } from 'vitest';
import { requireRole } from '../src/middleware/auth';
import { sanitizeObjectInPlace } from '../src/middleware/sanitize';
import { sanitizeFilename } from '../src/middleware/upload';
import { verifyAndSyncTransaction } from '../src/services/blockchain.service';

describe('Security Middleware & Guards', () => {
  it('strips MongoDB operator injection keys and null bytes during request sanitization', () => {
    const malicious = {
      email: 'user@sec.io\0',
      $gt: '',
      nested: {
        $where: 'sleep(5000)',
        'profile.admin': true,
        safe: 'ok',
      },
    };

    sanitizeObjectInPlace(malicious);

    expect(malicious).not.toHaveProperty('$gt');
    expect(malicious.email).toBe('user@sec.io');
    expect(malicious.nested).not.toHaveProperty('$where');
    expect(malicious.nested).not.toHaveProperty('profile.admin');
    expect(malicious.nested.safe).toBe('ok');
  });

  it('enforces RBAC role restrictions via requireRole', () => {
    const guard = requireRole('organization', 'admin');

    let capturedError: unknown;
    const next: NextFunction = (err?: unknown) => {
      capturedError = err;
    };

    const researcherReq = {
      auth: { userId: '1', role: 'researcher', handle: 'hunter' },
    } as unknown as Request;

    guard(researcherReq, {} as Response, next);
    expect(capturedError).toBeInstanceOf(Error);
    expect((capturedError as { statusCode?: number }).statusCode).toBe(403);

    capturedError = undefined;
    const orgReq = {
      auth: { userId: '2', role: 'organization', handle: 'aegis' },
    } as unknown as Request;

    guard(orgReq, {} as Response, next);
    expect(capturedError).toBeUndefined();
  });

  it('sanitizes uploaded filenames against path traversal', () => {
    expect(sanitizeFilename('../../../../etc/passwd')).toBe('passwd');
    expect(sanitizeFilename('poc<script>.json')).toBe('poc_script_.json');
  });

  it('rejects malformed transaction hashes before RPC calls', async () => {
    await expect(verifyAndSyncTransaction('0xnot-a-valid-hash')).rejects.toThrow(
      'Invalid Ethereum transaction hash',
    );
  });
});
