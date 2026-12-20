import { motion } from 'framer-motion';
import { CheckCircle2, Cpu, FileLock2, ShieldCheck } from 'lucide-react';

export function CyberHeroIllustration() {
  return (
    <div className="relative flex items-center justify-center rounded-2xl border border-[#8B5CF6]/25 bg-[#11111B]/90 p-6 shadow-[0_0_50px_rgba(139,92,246,0.14)]">
      <div className="pointer-events-none absolute inset-0 rounded-2xl bg-[radial-gradient(circle_at_center,rgba(139,92,246,0.16),transparent_68%)]" />
      <div className="relative w-full max-w-sm space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#22C55E] shadow-[0_0_8px_#22C55E]" />
            <span className="font-[var(--font-mono)] text-xs text-[#F8FAFC]">
              ESCROW_PROTOCOL::ACTIVE
            </span>
          </div>
          <span className="font-[var(--font-mono)] text-[11px] text-[#A78BFA]">AES-256-GCM</span>
        </div>

        <div className="relative flex items-center justify-center py-5">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
            className="absolute h-40 w-40 rounded-full border border-dashed border-[#8B5CF6]/35"
          />
          <motion.div
            animate={{ rotate: -360 }}
            transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
            className="absolute h-28 w-28 rounded-full border border-[#A78BFA]/30"
          />
          <motion.div
            animate={{ scale: [1, 1.05, 1] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
            className="relative flex h-20 w-20 items-center justify-center rounded-2xl border border-[#8B5CF6]/50 bg-[#171724] shadow-[0_0_30px_rgba(139,92,246,0.35)]"
          >
            <ShieldCheck className="h-10 w-10 text-[#A78BFA]" />
          </motion.div>
        </div>

        <div className="space-y-2.5">
          {[
            {
              icon: <FileLock2 className="h-3.5 w-3.5 text-[#A78BFA]" />,
              label: 'Off-chain encrypted PoC payload',
              status: 'Sealed',
            },
            {
              icon: <Cpu className="h-3.5 w-3.5 text-[#8B5CF6]" />,
              label: 'bytes32 hash committed to SubmissionRegistry',
              status: 'Verified',
            },
            {
              icon: <CheckCircle2 className="h-3.5 w-3.5 text-[#22C55E]" />,
              label: 'Atomic ETH payout & Soulbound reputation',
              status: 'Ready',
            },
          ].map((row, idx) => (
            <motion.div
              key={row.label}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.15 + idx * 0.1 }}
              className="flex items-center justify-between rounded-lg border border-white/10 bg-[#171724]/80 px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2 text-[#A1A1AA]">
                {row.icon}
                <span>{row.label}</span>
              </div>
              <span className="font-[var(--font-mono)] text-[11px] text-[#22C55E]">
                {row.status}
              </span>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}
