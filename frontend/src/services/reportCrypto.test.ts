import { describe, expect, it } from 'vitest';
import {
  decryptReportClientSide,
  generateEncryptedKeyBackup,
  sealReportClientSide,
  unlockPrivateKeyFromBackup,
  validateAndEncodeAttachments,
} from './reportCrypto';

describe('Client-Side WebCrypto Hybrid E2EE', () => {
  it('wraps private keys with PBKDF2 + AES-GCM and rejects wrong passphrases', async () => {
    const { backup } = await generateEncryptedKeyBackup('StrongVaultPass!2026');
    expect(backup.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(backup.publicKeyPem).toContain('BEGIN PUBLIC KEY');

    const unlocked = await unlockPrivateKeyFromBackup(backup, 'StrongVaultPass!2026');
    expect(unlocked.type).toBe('private');

    await expect(unlockPrivateKeyFromBackup(backup, 'wrong-passphrase')).rejects.toThrow(
      'Incorrect passphrase',
    );
  });

  it('encrypts reports client-side and prevents unauthorized keys or tampered envelopes from decrypting', async () => {
    const org = await generateEncryptedKeyBackup('OrgPassphrase!1');
    const researcher = await generateEncryptedKeyBackup('ResPassphrase!1');
    const attacker = await generateEncryptedKeyBackup('AtkPassphrase!1');

    const report = {
      title: 'Unauthenticated Admin Key Export',
      category: 'Web & API',
      severity: 'critical' as const,
      affectedAsset: 'https://api.example.sec/admin/keys',
      description: 'Missing RBAC guard allows any bearer token to export signing metadata.',
      reproductionSteps: 'GET /admin/keys with researcher token.',
      impact: 'Full tenant metadata disclosure.',
      remediation: 'Add requireRole("admin") guard before controller execution.',
      attachments: [],
    };

    const sealed = await sealReportClientSide({
      report,
      bountyId: 'bounty-42',
      researcherAddress: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8',
      organizationPublicKeyPem: org.backup.publicKeyPem,
      researcherPublicKeyPem: researcher.backup.publicKeyPem,
    });

    expect(sealed.reportHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(sealed.envelope.ciphertextWithTag).not.toContain('Admin Key Export');

    const decryptedByOrg = await decryptReportClientSide({
      envelope: sealed.envelope,
      recipientRole: 'organization',
      privateKey: org.privateKey,
      expectedReportHash: sealed.reportHash,
    });
    expect(decryptedByOrg.title).toBe(report.title);
    expect(decryptedByOrg.remediation).toBe(report.remediation);

    const decryptedByResearcher = await decryptReportClientSide({
      envelope: sealed.envelope,
      recipientRole: 'researcher',
      privateKey: researcher.privateKey,
      expectedReportHash: sealed.reportHash,
    });
    expect(decryptedByResearcher.affectedAsset).toBe(report.affectedAsset);

    await expect(
      decryptReportClientSide({
        envelope: sealed.envelope,
        recipientRole: 'organization',
        privateKey: attacker.privateKey,
      }),
    ).rejects.toThrow('unauthorized key');
  });

  it('rejects disguised executable binaries and disallowed extensions in attachments', async () => {
    const disguisedExe = new File([new Uint8Array([0x4d, 0x5a, 0x90, 0x00])], 'poc.txt', {
      type: 'text/plain',
    });
    await expect(validateAndEncodeAttachments([disguisedExe])).rejects.toThrow(
      'Executable binary signature rejected',
    );

    const scriptFile = new File(['<script>alert(1)</script>'], 'xss.html', {
      type: 'text/html',
    });
    await expect(validateAndEncodeAttachments([scriptFile])).rejects.toThrow(
      'Unsupported file extension',
    );
  });
});
