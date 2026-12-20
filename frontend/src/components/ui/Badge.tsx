import { ReactNode } from 'react';

type BadgeTone = 'accent' | 'success' | 'warning' | 'error' | 'neutral';

const toneMap: Record<BadgeTone, string> = {
  accent: 'bg-[#8B5CF6]/15 text-[#A78BFA] border-[#8B5CF6]/30',
  success: 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30',
  warning: 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30',
  error: 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30',
  neutral: 'bg-white/5 text-[#A1A1AA] border-white/10',
};

export function Badge({
  tone = 'neutral',
  children,
  className = '',
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${toneMap[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
