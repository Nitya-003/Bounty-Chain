import { Wallet, verifyMessage } from 'ethers';
import { describe, expect, it } from 'vitest';
import {
  hashRefreshToken,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from '../src/services/token.service';

describe('JWT & Wallet Signature Auth Services', () => {
  it('signs and verifies access and refresh tokens with proper token type enforcement', () => {
    const access = signAccessToken({
      userId: '65f0a1b2c3d4e5f6a7b8c9d0',
      role: 'researcher',
      handle: '0xSpecter',
    });
    const refresh = signRefreshToken('65f0a1b2c3d4e5f6a7b8c9d0');

    const decodedAccess = verifyAccessToken(access);
    expect(decodedAccess.sub).toBe('65f0a1b2c3d4e5f6a7b8c9d0');
    expect(decodedAccess.role).toBe('researcher');
    expect(decodedAccess.type).toBe('access');

    const decodedRefresh = verifyRefreshToken(refresh);
    expect(decodedRefresh.sub).toBe('65f0a1b2c3d4e5f6a7b8c9d0');
    expect(decodedRefresh.type).toBe('refresh');

    expect(() => verifyAccessToken(refresh)).toThrow();
    expect(() => verifyRefreshToken(access)).toThrow();
    expect(hashRefreshToken(refresh)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('verifies EIP-191 personal_sign wallet challenges accurately', async () => {
    const wallet = Wallet.createRandom();
    const challenge = `Sign this message to authenticate with BountyChain.\nWallet: ${wallet.address.toLowerCase()}\nNonce: abc123`;
    const signature = await wallet.signMessage(challenge);

    const recovered = verifyMessage(challenge, signature);
    expect(recovered.toLowerCase()).toBe(wallet.address.toLowerCase());
  });
});
