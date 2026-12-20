import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from 'lucide-react';
import { ReactNode, useCallback, useState } from 'react';
import { ToastContext, ToastItem, ToastTone } from './toastContext';

const toneStyles: Record<ToastTone, { border: string; icon: ReactNode }> = {
  success: {
    border: 'border-[#22C55E]/40 bg-[#171724]/95',
    icon: <CheckCircle2 className="h-4 w-4 text-[#22C55E]" />,
  },
  error: {
    border: 'border-[#EF4444]/40 bg-[#171724]/95',
    icon: <AlertCircle className="h-4 w-4 text-[#EF4444]" />,
  },
  warning: {
    border: 'border-[#F59E0B]/40 bg-[#171724]/95',
    icon: <AlertTriangle className="h-4 w-4 text-[#F59E0B]" />,
  },
  info: {
    border: 'border-[#8B5CF6]/40 bg-[#171724]/95',
    icon: <Info className="h-4 w-4 text-[#A78BFA]" />,
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const addToast = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => {
        removeToast(id);
      }, 4500);
    },
    [removeToast],
  );

  return (
    <ToastContext.Provider value={{ addToast, removeToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
      >
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.2 }}
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-2xl backdrop-blur-md ${toneStyles[toast.tone].border}`}
            >
              <div className="mt-0.5 shrink-0">{toneStyles[toast.tone].icon}</div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#F8FAFC]">{toast.title}</p>
                {toast.description ? (
                  <p className="mt-0.5 text-xs text-[#A1A1AA]">{toast.description}</p>
                ) : null}
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => removeToast(toast.id)}
                className="rounded p-0.5 text-[#A1A1AA] hover:bg-white/10 hover:text-[#F8FAFC]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
