import { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';

interface FieldWrapperProps {
  label: string;
  id: string;
  error?: string;
  hint?: string;
}

export function Input({
  label,
  id,
  error,
  hint,
  className = '',
  ...props
}: FieldWrapperProps & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-medium text-[#F8FAFC]">
        {label}
      </label>
      <input
        id={id}
        className={`w-full rounded-lg border bg-[#11111B] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder-[#A1A1AA]/60 transition-colors focus:outline-none focus:ring-2 ${
          error
            ? 'border-[#EF4444]/60 focus:ring-[#EF4444]/40'
            : 'border-white/10 focus:border-[#8B5CF6]/60 focus:ring-[#8B5CF6]/30'
        } ${className}`}
        {...props}
      />
      {error ? (
        <p className="text-xs text-[#EF4444]">{error}</p>
      ) : hint ? (
        <p className="text-xs text-[#A1A1AA]">{hint}</p>
      ) : null}
    </div>
  );
}

export function Textarea({
  label,
  id,
  error,
  hint,
  className = '',
  ...props
}: FieldWrapperProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-medium text-[#F8FAFC]">
        {label}
      </label>
      <textarea
        id={id}
        className={`w-full rounded-lg border bg-[#11111B] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder-[#A1A1AA]/60 transition-colors focus:outline-none focus:ring-2 ${
          error
            ? 'border-[#EF4444]/60 focus:ring-[#EF4444]/40'
            : 'border-white/10 focus:border-[#8B5CF6]/60 focus:ring-[#8B5CF6]/30'
        } ${className}`}
        {...props}
      />
      {error ? (
        <p className="text-xs text-[#EF4444]">{error}</p>
      ) : hint ? (
        <p className="text-xs text-[#A1A1AA]">{hint}</p>
      ) : null}
    </div>
  );
}

export function Select({
  label,
  id,
  error,
  children,
  className = '',
  ...props
}: FieldWrapperProps & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-medium text-[#F8FAFC]">
        {label}
      </label>
      <select
        id={id}
        className={`w-full rounded-lg border bg-[#11111B] px-3.5 py-2.5 text-sm text-[#F8FAFC] transition-colors focus:outline-none focus:ring-2 ${
          error
            ? 'border-[#EF4444]/60 focus:ring-[#EF4444]/40'
            : 'border-white/10 focus:border-[#8B5CF6]/60 focus:ring-[#8B5CF6]/30'
        } ${className}`}
        {...props}
      >
        {children}
      </select>
      {error ? <p className="text-xs text-[#EF4444]">{error}</p> : null}
    </div>
  );
}
