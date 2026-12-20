import crypto from 'node:crypto';
import { Interface, parseEther } from 'ethers';
import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import { BOUNTY_ESCROW_ABI, REPUTATION_ABI } from '../src/config/contracts';
import { normalizeAndValidateSiweDomain } from '../src/controllers/auth.controller';
import { assertValidRsaPublicKeyPem } from '../src/controllers/key.controller';
import { getRewardHistory, getTransactions } from '../src/controllers/reward.controller';
import { Bounty } from '../src/models/Bounty';
import { Reward } from '../src/models/Reward';
import { Submission } from '../src/models/Submission';
import {
  buildConfiguredContractRegistry,
  extractVerifiedProtocolEvents,
} from '../src/services/blockchain.service';

describe('Pre-Beta Backend Security Regressions', () => {
  it('ignores logs from spoofed contract addresses and parses all events across multi-contract tx receipts', () => {
    const escrowAddress = '0x1111111111111111111111111111111111111111';
    const reputationAddress = '0x2222222222222222222222222222222222222222';
    const attackerSpoofAddress = '0x9999999999999999999999999999999999999999';

    const escrowIface = new Interface(BOUNTY_ESCROW_ABI);
    const repIface = new Interface(REPUTATION_ABI);

    const researcher = '0x3333333333333333333333333333333333333333';
    const spoofLog = escrowIface.encodeEventLog('EscrowDeposited', [
      1n,
      researcher,
      parseEther('999'),
      parseEther('999'),
    ]);
    const realReleaseLog = escrowIface.encodeEventLog('RewardReleased', [
      1n,
      7n,
      researcher,
      parseEther('2'),
      false,
    ]);
    const realRepLog = repIface.encodeEventLog('ReputationPointsAwarded', [
      researcher,
      7n,
      3,
      100n,
      100n,
    ]);

    const registry = buildConfiguredContractRegistry({
      BOUNTY_ESCROW_ADDRESS: escrowAddress,
      REPUTATION_CONTRACT_ADDRESS: reputationAddress,
    });

    const parsed = extractVerifiedProtocolEvents(
      [
        { address: attackerSpoofAddress, topics: spoofLog.topics, data: spoofLog.data },
        { address: escrowAddress, topics: realReleaseLog.topics, data: realReleaseLog.data },
        { address: reputationAddress, topics: realRepLog.topics, data: realRepLog.data },
      ],
      registry,
    );

    expect(parsed).toHaveLength(2);
    expect(parsed[0].contractName).toBe('BountyEscrow');
    expect(parsed[0].eventName).toBe('RewardReleased');
    expect(parsed[1].contractName).toBe('Reputation');
    expect(parsed[1].eventName).toBe('ReputationPointsAwarded');
  });

  it('rejects non-RSA and weak RSA public keys while accepting >= 2048-bit RSA SPKI keys', () => {
    const ecKey = crypto.generateKeyPairSync('ec', {
      namedCurve: 'prime256v1',
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    expect(() => assertValidRsaPublicKeyPem(ecKey.publicKey)).toThrow('RSA-OAEP');

    const weakRsa = crypto.generateKeyPairSync('rsa', {
      modulusLength: 1024,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    expect(() => assertValidRsaPublicKeyPem(weakRsa.publicKey)).toThrow('2048');

    const strongRsa = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    expect(() => assertValidRsaPublicKeyPem(strongRsa.publicKey)).not.toThrow();
  });

  it('validates SIWE domain allowlist and blocks header injection', () => {
    expect(normalizeAndValidateSiweDomain('localhost:5173')).toBe('localhost:5173');
    expect(() => normalizeAndValidateSiweDomain('localhost:5173\nURI: http://evil.test')).toThrow();
    expect(() => normalizeAndValidateSiweDomain('attacker.invalid')).toThrow();
  });

  it('prevents cross-tenant leakage in getRewardHistory and getTransactions when walletAddress is unset', async () => {
    const readySpy = vi.spyOn(mongoose.connection, 'readyState', 'get').mockReturnValue(1);
    const bountyFindSpy = vi.spyOn(Bounty, 'find').mockReturnValue({
      select: () => ({ lean: async () => [] }),
    } as never);
    const subFindSpy = vi.spyOn(Submission, 'find').mockReturnValue({
      select: () => ({ lean: async () => [] }),
    } as never);
    const rewardFindSpy = vi.spyOn(Reward, 'find');

    const orgReq = {
      auth: { userId: 'org-1', role: 'organization', handle: 'org-no-wallet' },
    } as unknown as Request;
    const rewardPayload: unknown[] = [];
    const rewardRes = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn((body) => rewardPayload.push(body)),
    } as unknown as Response;

    await getRewardHistory(orgReq, rewardRes, vi.fn());
    expect(rewardFindSpy).not.toHaveBeenCalled();
    expect(rewardRes.status).toHaveBeenCalledWith(200);
    expect(rewardPayload[0]).toEqual({ success: true, data: [] });

    const txRes = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    } as unknown as Response;
    await getTransactions(orgReq, txRes, vi.fn());
    expect(txRes.status).toHaveBeenCalledWith(200);
    expect(txRes.json).toHaveBeenCalledWith({ success: true, data: [] });

    readySpy.mockRestore();
    bountyFindSpy.mockRestore();
    subFindSpy.mockRestore();
    rewardFindSpy.mockRestore();
  });
});
