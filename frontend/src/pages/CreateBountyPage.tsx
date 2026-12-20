import { Eye, Plus, ShieldCheck, X } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { PageTransition } from '../components/layout/PageTransition';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input, Select, Textarea } from '../components/ui/FormControls';
import { Modal } from '../components/ui/Modal';
import { areContractsConfigured } from '../config/contracts';
import { useAuth } from '../context/authContext';
import { useData } from '../context/dataContext';
import { useToast } from '../context/toastContext';
import { useTransaction } from '../context/transactionContext';
import { useWallet } from '../hooks/useWallet';
import { useRouter } from '../router/routerContext';
import { createBountyOnChain, depositEscrowOnChain } from '../services/contracts';
import { sha256Hex } from '../utils/hash';
import type {
  DifficultyLevel,
  SeverityLevel,
  SeverityRewardTier,
  VulnerabilityCategory,
} from '../types';

const ALL_CATEGORIES: VulnerabilityCategory[] = [
  'Smart Contracts',
  'DeFi / Protocol',
  'Web & API',
  'Infrastructure',
  'Cryptography',
  'Mobile',
];

export function CreateBountyPage() {
  const { user } = useAuth();
  const { address, isSupportedNetwork } = useWallet();
  const { createBounty } = useData();
  const { executeTransaction } = useTransaction();
  const { addToast } = useToast();
  const { navigate } = useRouter();
  const contractsReady = areContractsConfigured();

  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [organizationName, setOrganizationName] = useState(
    user?.organizationName ?? user?.handle ?? '',
  );
  const [targetAsset, setTargetAsset] = useState('');
  const [categories, setCategories] = useState<VulnerabilityCategory[]>(['Smart Contracts']);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('Intermediate');
  const [scopeInput, setScopeInput] = useState('');
  const [scopeAssets, setScopeAssets] = useState<string[]>(['contracts/CoreVault.sol']);
  const [outInput, setOutInput] = useState('');
  const [outOfScope, setOutOfScope] = useState<string[]>(['Social engineering and DDoS']);
  const [selectedSeverities, setSelectedSeverities] = useState<SeverityLevel[]>([
    'low',
    'medium',
    'high',
    'critical',
  ]);
  const [minRewardEth, setMinRewardEth] = useState('0.25');
  const [maxRewardEth, setMaxRewardEth] = useState('25');
  const [escrowBalanceEth, setEscrowBalanceEth] = useState('30');
  const [deadline, setDeadline] = useState(() => {
    const dt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    return dt.toISOString().slice(0, 10);
  });
  const [submissionRequirements, setSubmissionRequirements] = useState(
    'Provide a reproducible Foundry/Hardhat PoC or detailed HTTP request trace.',
  );
  const [rulesAndEligibility, setRulesAndEligibility] = useState(
    'Test strictly against designated testnet/staging environments; 90-day coordinated disclosure.',
  );

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [previewOpen, setPreviewOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const toggleCategory = (cat: VulnerabilityCategory) => {
    setCategories((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]));
  };

  const toggleSeverity = (sev: SeverityLevel) => {
    setSelectedSeverities((prev) =>
      prev.includes(sev) ? prev.filter((s) => s !== sev) : [...prev, sev],
    );
  };

  const addScopeItem = () => {
    if (!scopeInput.trim()) return;
    setScopeAssets((prev) => [...prev, scopeInput.trim()]);
    setScopeInput('');
  };

  const addOutOfScopeItem = () => {
    if (!outInput.trim()) return;
    setOutOfScope((prev) => [...prev, outInput.trim()]);
    setOutInput('');
  };

  const buildSeverityTiers = (): SeverityRewardTier[] => {
    const min = Number.parseFloat(minRewardEth) || 0.1;
    const max = Number.parseFloat(maxRewardEth) || 10;
    const weights: Record<SeverityLevel, [number, number]> = {
      low: [min, Math.max(min, Number((max * 0.08).toFixed(2)))],
      medium: [Number((max * 0.1).toFixed(2)), Number((max * 0.25).toFixed(2))],
      high: [Number((max * 0.3).toFixed(2)), Number((max * 0.6).toFixed(2))],
      critical: [Number((max * 0.65).toFixed(2)), max],
    };

    return selectedSeverities.map((severity) => ({
      severity,
      minEth: String(weights[severity][0]),
      maxEth: String(weights[severity][1]),
    }));
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (title.trim().length < 5) next.title = 'Title must be at least 5 characters.';
    if (summary.trim().length < 20) next.summary = 'Description must be at least 20 characters.';
    if (organizationName.trim().length < 2)
      next.organizationName = 'Organization name is required.';
    if (!targetAsset.trim()) next.targetAsset = 'Target website or repository URL is required.';
    if (categories.length === 0) next.categories = 'Select at least one vulnerability category.';
    if (scopeAssets.length === 0) next.scopeAssets = 'Add at least one in-scope asset.';
    if (selectedSeverities.length === 0) next.severities = 'Select at least one severity level.';

    const minNum = Number.parseFloat(minRewardEth);
    const maxNum = Number.parseFloat(maxRewardEth);
    const escrowNum = Number.parseFloat(escrowBalanceEth);
    if (Number.isNaN(minNum) || minNum <= 0) next.minRewardEth = 'Minimum reward must be > 0.';
    if (Number.isNaN(maxNum) || maxNum < minNum)
      next.maxRewardEth = 'Maximum reward must be >= minimum reward.';
    if (Number.isNaN(escrowNum) || escrowNum < maxNum)
      next.escrowBalanceEth = 'Escrow deposit should cover at least the maximum reward.';

    if (!deadline || new Date(deadline).getTime() <= Date.now()) {
      next.deadline = 'Deadline must be a future date.';
    }
    if (submissionRequirements.trim().length < 10)
      next.submissionRequirements = 'Submission requirements are required.';
    if (rulesAndEligibility.trim().length < 10)
      next.rulesAndEligibility = 'Rules & eligibility criteria are required.';

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleOpenPreview = (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) {
      addToast({
        tone: 'error',
        title: 'Validation errors',
        description: 'Please fix the highlighted fields before previewing.',
      });
      return;
    }
    setPreviewOpen(true);
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      let onChainBountyId: number | undefined;
      let txHash: string | undefined;

      if (contractsReady) {
        if (!address || !isSupportedNetwork) {
          throw new Error(
            'Connect MetaMask on Hardhat Localhost (31337) or Sepolia (11155111) to publish on-chain.',
          );
        }

        const metadataHash = await sha256Hex(
          JSON.stringify({ title: title.trim(), summary: summary.trim(), targetAsset }),
        );
        const scopeHash = await sha256Hex(JSON.stringify({ scopeAssets, outOfScope }));
        const deadlineUnix = Math.floor(new Date(deadline).getTime() / 1000);

        const creationTx = await executeTransaction(
          'Create Bounty Campaign (BountyFactory)',
          (cb) =>
            createBountyOnChain(
              {
                title: title.trim(),
                metadataHash,
                scopeHash,
                maxRewardEth,
                deadlineUnix,
              },
              cb,
            ),
        );

        onChainBountyId = creationTx.onChainBountyId;
        txHash = creationTx.txHash;

        if (onChainBountyId && Number.parseFloat(escrowBalanceEth) > 0) {
          const depositTx = await executeTransaction(
            `Deposit ${escrowBalanceEth} ETH into Escrow`,
            (cb) => depositEscrowOnChain(onChainBountyId!, escrowBalanceEth, cb),
          );
          txHash = depositTx.txHash;
        }
      }

      const created = await createBounty({
        onChainBountyId,
        txHash,
        title: title.trim(),
        summary: summary.trim(),
        organizationName: organizationName.trim(),
        organizationAddress:
          address ?? user?.walletAddress ?? '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
        targetAsset: targetAsset.trim(),
        categories,
        difficulty,
        scopeAssets,
        outOfScope,
        severityLevels: buildSeverityTiers(),
        minRewardEth,
        maxRewardEth,
        escrowBalanceEth: contractsReady ? escrowBalanceEth : '0',
        deadline: new Date(deadline).toISOString(),
        submissionRequirements: submissionRequirements.trim(),
        rulesAndEligibility: rulesAndEligibility.trim(),
      });

      addToast({
        tone: 'success',
        title: 'Bounty Campaign Published',
        description: onChainBountyId
          ? `On-chain Bounty #${onChainBountyId} funded & indexed.`
          : `${created.title} registered in off-chain catalog.`,
      });
      setPreviewOpen(false);
      navigate(`/bounties/${created._id}`);
    } catch (err) {
      addToast({
        tone: 'error',
        title: 'Publication failed',
        description: err instanceof Error ? err.message : 'Unable to publish bounty program.',
      });
    } finally {
      setPublishing(false);
    }
  };

  return (
    <PageTransition>
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <Badge tone="accent">Escrow Program Builder</Badge>
          <h1 className="mt-2 font-[var(--font-display)] text-2xl font-bold text-[#F8FAFC] sm:text-3xl">
            Create Bug Bounty Campaign
          </h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            Define scope assets, severity tiers, and escrow funding before previewing and
            publishing.
          </p>
        </div>

        <form onSubmit={handleOpenPreview} className="space-y-6">
          <Card className="space-y-4">
            <h2 className="font-[var(--font-display)] text-base font-semibold text-[#F8FAFC]">
              1. Program Overview
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="bounty-title"
                label="Bounty Title"
                placeholder="e.g. Core Liquidity Bridge Security Audit"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                error={errors.title}
              />
              <Input
                id="bounty-org"
                label="Organization Name"
                placeholder="e.g. Aegis Protocol"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                error={errors.organizationName}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="bounty-target"
                label="Target Website or Repository Asset"
                placeholder="https://github.com/org/contracts"
                value={targetAsset}
                onChange={(e) => setTargetAsset(e.target.value)}
                error={errors.targetAsset}
              />
              <Select
                id="bounty-difficulty"
                label="Program Difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
                <option value="Expert">Expert</option>
              </Select>
            </div>

            <Textarea
              id="bounty-summary"
              label="Program Description"
              rows={3}
              placeholder="Explain architecture, security priorities, and critical invariants..."
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              error={errors.summary}
            />

            <div className="space-y-2">
              <span className="block text-xs font-medium text-[#F8FAFC]">
                Vulnerability Categories
              </span>
              <div className="flex flex-wrap gap-2">
                {ALL_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      categories.includes(cat)
                        ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#F8FAFC]'
                        : 'border-white/10 bg-[#11111B] text-[#A1A1AA]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              {errors.categories ? (
                <p className="text-xs text-[#EF4444]">{errors.categories}</p>
              ) : null}
            </div>
          </Card>

          <Card className="space-y-4">
            <h2 className="font-[var(--font-display)] text-base font-semibold text-[#F8FAFC]">
              2. Scope &amp; Out-of-Scope Assets
            </h2>

            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-2">
                <label htmlFor="scope-input" className="block text-xs font-medium text-[#F8FAFC]">
                  In-Scope Assets
                </label>
                <div className="flex gap-2">
                  <input
                    id="scope-input"
                    value={scopeInput}
                    onChange={(e) => setScopeInput(e.target.value)}
                    placeholder="contracts/Vault.sol or *.api.domain"
                    className="flex-1 rounded-lg border border-white/10 bg-[#11111B] px-3 py-2 text-xs text-[#F8FAFC] focus:border-[#8B5CF6] focus:outline-none"
                  />
                  <Button type="button" variant="secondary" size="sm" onClick={addScopeItem}>
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {scopeAssets.map((item) => (
                    <span
                      key={item}
                      className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#11111B] px-2.5 py-1 font-[var(--font-mono)] text-xs text-[#F8FAFC]"
                    >
                      {item}
                      <button
                        type="button"
                        aria-label={`Remove ${item}`}
                        onClick={() =>
                          setScopeAssets((prev) => prev.filter((asset) => asset !== item))
                        }
                        className="text-[#A1A1AA] hover:text-[#EF4444]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
                {errors.scopeAssets ? (
                  <p className="text-xs text-[#EF4444]">{errors.scopeAssets}</p>
                ) : null}
              </div>

              <div className="space-y-2">
                <label htmlFor="out-input" className="block text-xs font-medium text-[#F8FAFC]">
                  Out-of-Scope Exclusions
                </label>
                <div className="flex gap-2">
                  <input
                    id="out-input"
                    value={outInput}
                    onChange={(e) => setOutInput(e.target.value)}
                    placeholder="e.g. Volumetric DDoS, Phishing"
                    className="flex-1 rounded-lg border border-white/10 bg-[#11111B] px-3 py-2 text-xs text-[#F8FAFC] focus:border-[#8B5CF6] focus:outline-none"
                  />
                  <Button type="button" variant="secondary" size="sm" onClick={addOutOfScopeItem}>
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {outOfScope.map((item) => (
                    <span
                      key={item}
                      className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#11111B] px-2.5 py-1 text-xs text-[#A1A1AA]"
                    >
                      {item}
                      <button
                        type="button"
                        aria-label={`Remove ${item}`}
                        onClick={() =>
                          setOutOfScope((prev) => prev.filter((excl) => excl !== item))
                        }
                        className="text-[#A1A1AA] hover:text-[#EF4444]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </Card>

          <Card className="space-y-4">
            <h2 className="font-[var(--font-display)] text-base font-semibold text-[#F8FAFC]">
              3. Rewards, Escrow &amp; Rules
            </h2>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-[#F8FAFC]">Severity Levels</span>
              <div className="flex flex-wrap gap-2">
                {(['low', 'medium', 'high', 'critical'] as const).map((sev) => (
                  <button
                    key={sev}
                    type="button"
                    onClick={() => toggleSeverity(sev)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                      selectedSeverities.includes(sev)
                        ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#F8FAFC]'
                        : 'border-white/10 bg-[#11111B] text-[#A1A1AA]'
                    }`}
                  >
                    {sev}
                  </button>
                ))}
              </div>
              {errors.severities ? (
                <p className="text-xs text-[#EF4444]">{errors.severities}</p>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-4">
              <Input
                id="min-reward"
                label="Min Reward (ETH)"
                type="number"
                step="0.01"
                value={minRewardEth}
                onChange={(e) => setMinRewardEth(e.target.value)}
                error={errors.minRewardEth}
              />
              <Input
                id="max-reward"
                label="Max Reward (ETH)"
                type="number"
                step="0.01"
                value={maxRewardEth}
                onChange={(e) => setMaxRewardEth(e.target.value)}
                error={errors.maxRewardEth}
              />
              <Input
                id="escrow-deposit"
                label="Initial Escrow (ETH)"
                type="number"
                step="0.01"
                value={escrowBalanceEth}
                onChange={(e) => setEscrowBalanceEth(e.target.value)}
                error={errors.escrowBalanceEth}
              />
              <Input
                id="bounty-deadline"
                label="Deadline"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                error={errors.deadline}
              />
            </div>

            <Textarea
              id="submission-req"
              label="Submission Requirements"
              rows={2}
              value={submissionRequirements}
              onChange={(e) => setSubmissionRequirements(e.target.value)}
              error={errors.submissionRequirements}
            />

            <Textarea
              id="rules-elig"
              label="Rules &amp; Eligibility Criteria"
              rows={2}
              value={rulesAndEligibility}
              onChange={(e) => setRulesAndEligibility(e.target.value)}
              error={errors.rulesAndEligibility}
            />
          </Card>

          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => navigate('/organization')}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" leftIcon={<Eye className="h-4 w-4" />}>
              Preview Before Publication
            </Button>
          </div>
        </form>

        {/* Preview Modal */}
        <Modal
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
          title="Preview Bounty Campaign"
          subtitle="Verify scope, severity tiers, and escrow parameters before publishing"
        >
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-[#8B5CF6]/30 bg-[#11111B] p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[#A78BFA]">{organizationName}</span>
                  <h3 className="mt-0.5 font-[var(--font-display)] text-lg font-bold text-[#F8FAFC]">
                    {title}
                  </h3>
                </div>
                <Badge tone="accent">{difficulty}</Badge>
              </div>
              <p className="mt-2 leading-relaxed text-[#A1A1AA]">{summary}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {categories.map((c) => (
                  <Badge key={c}>{c}</Badge>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 rounded-xl border border-white/10 bg-[#11111B] p-3.5">
              <div>
                <p className="text-[#A1A1AA]">Reward Range</p>
                <p className="mt-0.5 font-[var(--font-mono)] font-semibold text-[#22C55E]">
                  {minRewardEth} – {maxRewardEth} ETH
                </p>
              </div>
              <div>
                <p className="text-[#A1A1AA]">Initial Escrow</p>
                <p className="mt-0.5 font-[var(--font-mono)] text-[#F8FAFC]">
                  {escrowBalanceEth} ETH
                </p>
              </div>
              <div>
                <p className="text-[#A1A1AA]">Deadline</p>
                <p className="mt-0.5 font-[var(--font-mono)] text-[#F8FAFC]">{deadline}</p>
              </div>
            </div>

            <div>
              <p className="font-semibold text-[#F8FAFC]">In-Scope Assets ({scopeAssets.length})</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {scopeAssets.map((a) => (
                  <Badge key={a} tone="neutral">
                    {a}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2.5 border-t border-white/10 pt-4">
              <Button variant="secondary" onClick={() => setPreviewOpen(false)}>
                Edit Details
              </Button>
              <Button
                variant="primary"
                isLoading={publishing}
                onClick={() => void handlePublish()}
                leftIcon={<ShieldCheck className="h-4 w-4" />}
              >
                Confirm &amp; Publish
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    </PageTransition>
  );
}
