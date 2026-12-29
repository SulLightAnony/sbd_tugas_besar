import React from 'react';
import { AlertTriangle, CheckCircle2, Database, Info, X } from 'lucide-react';
import { useToast } from '../context/ToastContext';

const STYLE_MAP = {
  success: {
    container: 'bg-white border-emerald-300 text-slate-900',
    accent: 'bg-emerald-500',
    icon: <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />,
    title: 'text-emerald-800',
  },
  info: {
    container: 'bg-white border-blue-300 text-slate-900',
    accent: 'bg-blue-600',
    icon: <Info className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />,
    title: 'text-blue-800',
  },
  error: {
    container: 'bg-[#fef2f2] border-[#fecaca] text-[#991b1b]',
    accent: 'bg-[#ef4444]',
    icon: <AlertTriangle className="h-5 w-5 text-[#dc2626] shrink-0 mt-0.5" />,
    title: 'text-[#991b1b]',
  },
};

export default function ToastContainer() {
  const { toasts, removeToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-4 right-4 z-[1090] flex flex-col gap-2.5 w-full max-w-md pointer-events-none px-4 sm:px-0"
      aria-live="assertive"
    >
      {toasts.map((toast) => {
        const styles = STYLE_MAP[toast.type] || STYLE_MAP.info;
        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto relative overflow-hidden rounded-2xl border shadow-lg pl-4 pr-3 py-3.5 transition-all ${styles.container}`}
          >
            <span className={`absolute inset-y-0 left-0 w-1.5 ${styles.accent}`} aria-hidden="true" />
            <div className="flex items-start gap-3 pl-1">
              {styles.icon}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <p className={`text-sm font-bold ${styles.title}`}>{toast.title}</p>
                  {toast.type === 'error' && toast.pgCode && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                      <Database className="h-3 w-3" />
                      {toast.pgCode}
                    </span>
                  )}
                  {toast.type === 'error' && toast.constraint && (
                    <span className="inline-flex items-center rounded-full bg-white border border-red-300 px-2 py-0.5 font-mono text-[10px] font-semibold text-red-800 break-all">
                      {toast.constraint}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm leading-snug break-words">{toast.message}</p>
                {toast.detail && (
                  <p className="mt-1.5 rounded-lg bg-white/80 border border-red-200 px-2.5 py-1 font-mono text-[11px] text-red-900 break-words">
                    {toast.detail}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                className="rounded-full p-1 text-slate-400 hover:bg-black/5 hover:text-slate-800 transition-colors"
                aria-label="Tutup notifikasi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
