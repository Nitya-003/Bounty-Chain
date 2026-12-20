type StatusTone = 'success' | 'warning' | 'error' | 'neutral';

const dotColor: Record<StatusTone, string> = {
  success: 'bg-[#22C55E] shadow-[0_0_8px_#22C55E]',
  warning: 'bg-[#F59E0B] shadow-[0_0_8px_#F59E0B]',
  error: 'bg-[#EF4444] shadow-[0_0_8px_#EF4444]',
  neutral: 'bg-[#A1A1AA]',
};

export function StatusIndicator({ label, tone }: { label: string; tone: StatusTone }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium text-[#A1A1AA]">
      <span className={`h-2 w-2 rounded-full ${dotColor[tone]}`} />
      <span>{label}</span>
    </span>
  );
}
