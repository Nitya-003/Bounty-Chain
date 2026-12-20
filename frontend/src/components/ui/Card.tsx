import { ReactNode } from 'react';

interface CardProps {
  children: ReactNode;
  className?: string;
  glow?: boolean;
}

export function Card({ children, className = '', glow = false }: CardProps) {
  return (
    <div
      className={`rounded-xl border border-white/10 bg-[#171724]/90 p-5 shadow-lg ${
        glow ? 'shadow-[0_0_32px_rgba(139,92,246,0.12)] border-[#8B5CF6]/30' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}
