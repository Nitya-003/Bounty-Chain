import { verifyMessage } from 'ethers';
import { KeyRound, Lock, Paperclip, ShieldCheck } from 'lucide-react';
import { ChangeEvent, FormEvent, useState } from 'react';
import { areContractsConfigured } from '../../config/contracts';
import { useAuth } from '../../context/authContext';
import { useData } from '../../context/dataContext';
import { useKeyVault } from '../../context/keyVaultContext';
import { useToast } from '../../context/toastContext';
import { useTransaction } from '../../context/transactionContext';
import { useWallet } from '../../hooks/useWallet';
import { api } from '../../services/api';
import { registerSubmissionOnChain } from '../../services/contracts';
import {
  generateEncryptedKeyBackup,
  sealReportClientSide,
  sha256Bytes32,
  validateAndEncodeAttachments,
} from '../../services/reportCrypto';
import type { BountyProgram, SeverityLevel, VulnerabilityCategory } from '../../types';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Input, Select, Textarea } from '../ui/FormControls';
import { Modal } from '../ui/Modal';

const CATEGORIES: VulnerabilityCategory[] = [
  'Smart Contracts',
  'DeFi / Protocol',
  'Web & API',
  'Infrastructure',
  'Cryptography',
  'Mobile',
];

export function SubmitReportModal({
  open,
  onClose,
  bounty,
}: {
  open: boolean;
  onClose: () => void;
  bounty: BountyProgram;
}) {
  const { user } = useAuth();
  const { address, isSupportedNetwork, signPersonalMessage } = useWallet();
  const { submitReport, dataSourceMode } = useData();
  const { publicKeyPem, isUnlocked, generateAndLockKeys, unlockKeys, backup } = useKeyVault();
  const { executeTransaction } = useTransaction();
  const { addToast } = useToast();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(bounty.categories[0] ?? 'Smart Contracts');
  const [severity, setSeverity] = useState<SeverityLevel>('high');
  const [affectedAsset, setAffectedAsset] = useState(bounty.scopeAssets[0] ?? bounty.targetAsset);
  const [description, setDescription] = useState('');
  const [reproductionSteps, setReproductionSteps] = useState('');
  const [impact, setImpact] = useState('');
  const [remediation, setRemediation] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [retentionDays, setRetentionDays] = useState('365');
  const [pinToIpfs, setPinToIpfs] = useState(false);
  const [passphrase, setPassphrase] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const validate = (): boolean => {
    const nextErrors: Record<string, string> = {};
    if (title.trim().length < 5) nextErrors.title = 'Title must be at least 5 characters.';
    if (!affectedAsset.trim()) nextErrors.affectedAsset = 'Specify the affected asset.';
    if (description.trim().length < 20)
      nextErrors.description = 'Description must be at least 20 characters.';
    if (reproductionSteps.trim().length < 10)
      nextErrors.reproductionSteps = 'Provide reproduction steps (min 10 characters).';
    if (impact.trim().length < 10)
      nextErrors.impact = 'Describe impact assessment (min 10 characters).';
    if (remediation.trim().length < 10)
      nextErrors.remediation = 'Provide suggested remediation (min 10 characters).';
    if (!publicKeyPem && passphrase.length < 8) {
      nextErrors.passphrase =
        'Enter an 8+ character passphrase to generate your E2EE keypair before encrypting.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files ? Array.from(e.target.files) : [];
    setFiles(selected.slice(0, 3));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    try {
      const researcherAddr =
        address ?? user?.walletAddress ?? '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';

      // Ensure researcher has an encryption public key
      let researcherPubPem = publicKeyPem;
      if (!researcherPubPem) {
        const created = await generateAndLockKeys(
          passphrase,
          address ? signPersonalMessage : undefined,
          address,
        );
        researcherPubPem = created.publicKeyPem;
      } else if (!isUnlocked && backup && passphrase) {
        await unlockKeys(passphrase);
      }

      // Fetch organization's registered public encryption key and verify key binding signature
      let orgPubPem: string;
      try {
        const orgKeyRes = await api.getRecipientPublicKey(bounty._id);
        if (
          orgKeyRes.organizationAddress.toLowerCase() !== bounty.organizationAddress.toLowerCase()
        ) {
          throw new Error('Recipient key address mismatch; aborting E2EE encryption.');
        }
        if (orgKeyRes.bindingSignature) {
          const expectedMsg = `Bind BountyChain RSA-OAEP Public Key\nFingerprint: ${orgKeyRes.fingerprint}\nWallet: ${bounty.organizationAddress.toLowerCase()}`;
          const recovered = verifyMessage(expectedMsg, orgKeyRes.bindingSignature).toLowerCase();
          if (recovered !== bounty.organizationAddress.toLowerCase()) {
            throw new Error(
              'Organization RSA-OAEP key binding signature verification failed. Refusing untrusted key.',
            );
          }
        }
        orgPubPem = orgKeyRes.publicKeyPem;
      } catch (err) {
        if (dataSourceMode !== 'development-fallback') {
          throw err instanceof Error && err.message.includes('Refusing untrusted key')
            ? err
            : new Error(
                'Target organization has not registered a verified encryption public key. Plaintext submission is blocked.',
              );
        }
        // Offline dev catalog preview fallback only
        const devOrgKey = await generateEncryptedKeyBackup('dev-session-ephemeral');
        orgPubPem = devOrgKey.backup.publicKeyPem;
      }

      const attachments = await validateAndEncodeAttachments(files);

      // Client-side AES-256-GCM + RSA-OAEP-256 Hybrid Envelope Encryption BEFORE upload
      const { envelope, reportHash } = await sealReportClientSide({
        report: {
          title: title.trim(),
          category,
          severity,
          affectedAsset: affectedAsset.trim(),
          description: description.trim(),
          reproductionSteps: reproductionSteps.trim(),
          impact: impact.trim(),
          remediation: remediation.trim(),
          attachments,
        },
        bountyId: bounty._id,
        researcherAddress: researcherAddr,
        organizationPublicKeyPem: orgPubPem,
        researcherPublicKeyPem: researcherPubPem,
      });

      let onChainSubmissionId: number | undefined;
      if (areContractsConfigured() && bounty.onChainProgramId) {
        if (!address || !isSupportedNetwork) {
          throw new Error(
            'Connect MetaMask on Hardhat Localhost or Sepolia to commit your report hash on-chain.',
          );
        }

        const metadataHash = await sha256Bytes32(
          JSON.stringify({ bountyId: bounty._id, category, severity, researcherAddr }),
        );

        const txResult = await executeTransaction('Commit Report Hash (SubmissionRegistry)', (cb) =>
          registerSubmissionOnChain(
            {
              onChainBountyId: bounty.onChainProgramId!,
              metadataHash,
              reportHash,
              severity,
            },
            cb,
          ),
        );
        onChainSubmissionId = txResult.onChainSubmissionId;
      }

      await submitReport({
        bounty,
        researcherHandle: user?.handle ?? 'anon_hunter',
        researcherAddress: researcherAddr,
        category,
        severity,
        reportHash,
        attachmentsCount: attachments.length,
        retentionDays: Number(retentionDays) || 365,
        encryptedEnvelope: envelope,
        pinToIpfs,
        onChainSubmissionId,
        localDecryptedPreview: {
          title: title.trim(),
          affectedAsset: affectedAsset.trim(),
          description: description.trim(),
          reproductionSteps: reproductionSteps.trim(),
          impact: impact.trim(),
          remediation: remediation.trim(),
        },
      });

      addToast({
        tone: 'success',
        title: 'Client-Encrypted Report Submitted',
        description: `Sealed with per-report AES-256-GCM DEK. Digest ${reportHash.slice(0, 14)}...`,
      });

      setTitle('');
      setDescription('');
      setReproductionSteps('');
      setImpact('');
      setRemediation('');
      setFiles([]);
      setPassphrase('');
      onClose();
    } catch (err) {
      addToast({
        tone: 'error',
        title: 'Encrypted submission failed',
        description: err instanceof Error ? err.message : 'Unable to seal and submit report.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Submit End-to-End Encrypted Vulnerability Report"
      subtitle={`Target: ${bounty.organizationName} — ${bounty.title}`}
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="flex items-start justify-between gap-3 rounded-xl border border-[#8B5CF6]/30 bg-[#8B5CF6]/10 p-3.5 text-xs text-[#A78BFA]">
          <div className="flex items-start gap-2.5">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Encrypted client-side in your browser using a unique AES-256-GCM Data Encryption Key
              wrapped via RSA-OAEP-256. Plaintext never leaves your device.
            </span>
          </div>
          <Badge tone={publicKeyPem ? 'success' : 'warning'} className="shrink-0">
            {publicKeyPem ? 'Key Ready' : 'Key Setup'}
          </Badge>
        </div>

        <Input
          id="report-title"
          label="Vulnerability Title"
          placeholder="e.g. Unchecked external call allows vault reentrancy"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={errors.title}
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <Select
            id="report-category"
            label="Vulnerability Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </Select>

          <Select
            id="report-severity"
            label="Severity"
            value={severity}
            onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </Select>

          <Input
            id="report-asset"
            label="Affected Asset"
            value={affectedAsset}
            onChange={(e) => setAffectedAsset(e.target.value)}
            error={errors.affectedAsset}
          />
        </div>

        <Textarea
          id="report-description"
          label="Technical Description"
          rows={3}
          placeholder="Root cause analysis, vulnerable function or endpoint..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          error={errors.description}
        />

        <Textarea
          id="report-repro"
          label="Reproduction Steps / PoC"
          rows={3}
          placeholder="Step-by-step instructions or Foundry/Hardhat reproduction..."
          value={reproductionSteps}
          onChange={(e) => setReproductionSteps(e.target.value)}
          error={errors.reproductionSteps}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Textarea
            id="report-impact"
            label="Impact Assessment"
            rows={2}
            placeholder="Potential loss of funds, privilege escalation, or data exposure..."
            value={impact}
            onChange={(e) => setImpact(e.target.value)}
            error={errors.impact}
          />

          <Textarea
            id="report-remediation"
            label="Suggested Remediation"
            rows={2}
            placeholder="Recommended patch, ReentrancyGuard, or invariant check..."
            value={remediation}
            onChange={(e) => setRemediation(e.target.value)}
            error={errors.remediation}
          />
        </div>

        {/* Supporting Attachments */}
        <div className="space-y-1.5 rounded-xl border border-white/10 bg-[#11111B] p-3.5">
          <label
            htmlFor="report-attachments"
            className="flex items-center gap-2 text-xs font-medium text-[#F8FAFC]"
          >
            <Paperclip className="h-3.5 w-3.5 text-[#A78BFA]" />
            Supporting Attachments (Max 3 files, 5 MB each — encrypted inside payload)
          </label>
          <input
            id="report-attachments"
            type="file"
            multiple
            accept=".txt,.md,.json,.pdf,.png,.jpg,.jpeg,.zip"
            onChange={handleFileChange}
            className="block w-full text-xs text-[#A1A1AA] file:mr-3 file:rounded-lg file:border file:border-white/10 file:bg-[#171724] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[#F8FAFC]"
          />
          {files.length > 0 ? (
            <p className="text-[11px] text-[#22C55E]">
              Selected: {files.map((f) => `${f.name} (${Math.ceil(f.size / 1024)} KB)`).join(', ')}
            </p>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            id="report-retention"
            label="Retention Policy"
            value={retentionDays}
            onChange={(e) => setRetentionDays(e.target.value)}
          >
            <option value="90">90 days encrypted retention</option>
            <option value="180">180 days encrypted retention</option>
            <option value="365">365 days encrypted retention</option>
          </Select>

          {!publicKeyPem ? (
            <Input
              id="report-key-passphrase"
              label="E2EE Keypair Passphrase"
              type="password"
              placeholder="Create passphrase to wrap your private key"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              error={errors.passphrase}
            />
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#11111B] px-3 py-2 text-xs text-[#A1A1AA]">
              <KeyRound className="h-4 w-4 text-[#22C55E]" />
              <span>Your RSA-OAEP public key will also wrap a copy for your own access.</span>
            </div>
          )}
        </div>

        <label className="flex items-center gap-2.5 text-xs text-[#A1A1AA]">
          <input
            type="checkbox"
            checked={pinToIpfs}
            onChange={(e) => setPinToIpfs(e.target.checked)}
            className="h-4 w-4 rounded border-white/20 bg-[#11111B] accent-[#8B5CF6]"
          />
          <span>
            Pin opaque encrypted envelope to IPFS (uses anonymous reference label, zero report
            metadata)
          </span>
        </label>

        <div className="flex justify-end gap-2.5 border-t border-white/10 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={submitting}
            leftIcon={<ShieldCheck className="h-4 w-4" />}
          >
            Encrypt Client-Side &amp; Submit
          </Button>
        </div>
      </form>
    </Modal>
  );
}
