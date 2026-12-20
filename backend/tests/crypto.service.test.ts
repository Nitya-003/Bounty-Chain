import { describe, expect, it } from 'vitest';
import {
  computeReportDigestBytes32,
  generateRsaOaepKeyPair,
  sealReportWithEnvelopeEncryption,
  unsealReportWithPrivateKey,
} from '../src/services/crypto.service';
import {
  purgeEncryptedEnvelopeFromVault,
  readEncryptedEnvelopeFromVault,
  storeEncryptedEnvelopeInVault,
} from '../src/services/vault.service';

describe('Hybrid E2EE Envelope Crypto & Vault Storage', () => {
  it('seals reports with per-report DEKs and allows only authorized organization and researcher to unseal', () => {
    const orgKeys = generateRsaOaepKeyPair();
    const researcherKeys = generateRsaOaepKeyPair();
    const unauthorizedKeys = generateRsaOaepKeyPair();

    const plaintext = JSON.stringify({
      title: 'Signature Malleability in BridgeVerifier',
      category: 'Cryptography',
      severity: 'critical',
      affectedAsset: 'contracts/BridgeVerifier.sol',
      description: 'ecrecover allows s-value malleability without OpenZeppelin ECDSA check.',
      reproductionSteps: 'Flip s to secp256k1.n - s and replay.',
      impact: 'Allows duplicate claim submission.',
      remediation: 'Use OpenZeppelin ECDSA.recover.',
      attachments: [],
    });

    const envelopeA = sealReportWithEnvelopeEncryption({
      plaintextJson: plaintext,
      aadContext: { bountyId: 'bounty-1', researcherAddress: '0xabc' },
      organizationPublicKeyPem: orgKeys.publicKeyPem,
      researcherPublicKeyPem: researcherKeys.publicKeyPem,
    });

    const envelopeB = sealReportWithEnvelopeEncryption({
      plaintextJson: plaintext,
      aadContext: { bountyId: 'bounty-1', researcherAddress: '0xabc' },
      organizationPublicKeyPem: orgKeys.publicKeyPem,
      researcherPublicKeyPem: researcherKeys.publicKeyPem,
    });

    // Each submission uses an independent random DEK & IV
    expect(envelopeA.iv).not.toBe(envelopeB.iv);
    expect(envelopeA.ciphertextWithTag).not.toBe(envelopeB.ciphertextWithTag);
    expect(envelopeA.ciphertextWithTag).not.toContain('BridgeVerifier');

    // Authorized recipients decrypt cleanly
    expect(
      unsealReportWithPrivateKey({
        envelope: envelopeA,
        recipientRole: 'organization',
        privateKeyPem: orgKeys.privateKeyPem,
      }),
    ).toBe(plaintext);

    expect(
      unsealReportWithPrivateKey({
        envelope: envelopeA,
        recipientRole: 'researcher',
        privateKeyPem: researcherKeys.privateKeyPem,
      }),
    ).toBe(plaintext);

    // Unauthorized party cannot unwrap DEK
    expect(() =>
      unsealReportWithPrivateKey({
        envelope: envelopeA,
        recipientRole: 'organization',
        privateKeyPem: unauthorizedKeys.privateKeyPem,
      }),
    ).toThrow('Private key failed to unwrap report encryption key');
  });

  it('rejects tampered ciphertext and transplanted AAD via GCM tag verification', () => {
    const orgKeys = generateRsaOaepKeyPair();
    const researcherKeys = generateRsaOaepKeyPair();

    const envelope = sealReportWithEnvelopeEncryption({
      plaintextJson: '{"secret":"exploit"}',
      aadContext: { bountyId: 'bounty-1', researcherAddress: '0xabc' },
      organizationPublicKeyPem: orgKeys.publicKeyPem,
      researcherPublicKeyPem: researcherKeys.publicKeyPem,
    });

    const tamperedCiphertext = {
      ...envelope,
      ciphertextWithTag: Buffer.from('0123456789abcdef0123456789abcdef').toString('base64'),
    };
    expect(() =>
      unsealReportWithPrivateKey({
        envelope: tamperedCiphertext,
        recipientRole: 'organization',
        privateKeyPem: orgKeys.privateKeyPem,
      }),
    ).toThrow('Authenticated decryption failed');

    const tamperedAad = {
      ...envelope,
      aad: Buffer.from(JSON.stringify({ bountyId: 'bounty-OTHER' })).toString('base64'),
    };
    expect(() =>
      unsealReportWithPrivateKey({
        envelope: tamperedAad,
        recipientRole: 'organization',
        privateKeyPem: orgKeys.privateKeyPem,
      }),
    ).toThrow('Authenticated decryption failed');
  });

  it('stores, reads, blocks path traversal, and securely purges encrypted envelopes in vault', async () => {
    const orgKeys = generateRsaOaepKeyPair();
    const researcherKeys = generateRsaOaepKeyPair();
    const envelope = sealReportWithEnvelopeEncryption({
      plaintextJson: '{"title":"Vault Integrity Test"}',
      aadContext: { bountyId: 'b-vault' },
      organizationPublicKeyPem: orgKeys.publicKeyPem,
      researcherPublicKeyPem: researcherKeys.publicKeyPem,
    });

    const stored = await storeEncryptedEnvelopeInVault(envelope);
    expect(stored.encryptedEnvelopeHash).toMatch(/^0x[0-9a-f]{64}$/);

    const loaded = await readEncryptedEnvelopeFromVault(stored.vaultObjectKey);
    expect(loaded.ciphertextWithTag).toBe(envelope.ciphertextWithTag);

    await expect(readEncryptedEnvelopeFromVault('../../package.json')).rejects.toThrow(
      'Invalid encrypted vault reference',
    );

    await purgeEncryptedEnvelopeFromVault(stored.vaultObjectKey);
    await expect(readEncryptedEnvelopeFromVault(stored.vaultObjectKey)).rejects.toThrow(
      'missing or has been purged',
    );
  });

  it('produces deterministic 32-byte 0x-prefixed SHA-256 digests', () => {
    const digestA = computeReportDigestBytes32('report-v1');
    const digestB = computeReportDigestBytes32('report-v1');
    expect(digestA).toMatch(/^0x[0-9a-f]{64}$/);
    expect(digestA).toBe(digestB);
  });
});
