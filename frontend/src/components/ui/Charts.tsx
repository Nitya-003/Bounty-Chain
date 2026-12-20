import { motion } from 'framer-motion';

export interface ChartDatum {
  label: string;
  value: number;
  secondaryValue?: number;
}

export function BarTelemetryChart({
  data,
  unit = 'ETH',
  accentColor = '#8B5CF6',
  secondaryColor = '#22C55E',
}: {
  data: ChartDatum[];
  unit?: string;
  accentColor?: string;
  secondaryColor?: string;
}) {
  const maxVal = Math.max(1, ...data.map((d) => Math.max(d.value, d.secondaryValue ?? 0)));

  return (
    <div className="space-y-3">
      <div className="flex h-44 items-end gap-2.5 pt-4">
        {data.map((item, index) => {
          const primaryHeight = Math.max(8, Math.round((item.value / maxVal) * 100));
          const secondaryHeight =
            item.secondaryValue !== undefined
              ? Math.max(6, Math.round((item.secondaryValue / maxVal) * 100))
              : null;

          return (
            <div key={item.label} className="group flex flex-1 flex-col items-center gap-2">
              <div className="relative flex h-32 w-full items-end justify-center gap-1">
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: `${primaryHeight}%` }}
                  transition={{ duration: 0.45, delay: index * 0.05 }}
                  title={`${item.label}: ${item.value} ${unit}`}
                  style={{ backgroundColor: accentColor }}
                  className="w-full max-w-[22px] rounded-t-md opacity-85 transition-opacity group-hover:opacity-100"
                />
                {secondaryHeight !== null ? (
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${secondaryHeight}%` }}
                    transition={{ duration: 0.45, delay: index * 0.05 + 0.08 }}
                    title={`${item.label} accepted: ${item.secondaryValue}`}
                    style={{ backgroundColor: secondaryColor }}
                    className="w-full max-w-[14px] rounded-t-md opacity-80 transition-opacity group-hover:opacity-100"
                  />
                ) : null}
              </div>
              <span className="font-[var(--font-mono)] text-[10px] text-[#A1A1AA]">
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
