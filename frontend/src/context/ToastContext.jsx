import React, { createContext, useCallback, useContext, useState } from 'react';
import { extractApiError } from '../api/client';

const ToastContext = createContext(null);

let toastSeq = 1;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    ({ type = 'info', title, message, pgCode = null, constraint = null, detail = null, duration = 6000 }) => {
      const id = toastSeq++;
      setToasts((prev) => [...prev.slice(-4), { id, type, title, message, pgCode, constraint, detail }]);
      if (duration > 0) {
        setTimeout(() => removeToast(id), duration);
      }
      return id;
    },
    [removeToast]
  );

  const showSuccess = useCallback(
    (message, title = 'Berhasil') => addToast({ type: 'success', title, message, duration: 4000 }),
    [addToast]
  );

  const showInfo = useCallback(
    (message, title = 'Informasi') => addToast({ type: 'info', title, message, duration: 4500 }),
    [addToast]
  );

  const showPgError = useCallback(
    (err, fallbackTitle = 'PostgreSQL Error') => {
      const parsed = extractApiError(err);
      const isDbError = Boolean(parsed.pgCode || parsed.constraint || parsed.status === 400 || parsed.status === 409);
      return addToast({
        type: 'error',
        title: isDbError ? 'PostgreSQL Error' : fallbackTitle,
        message: parsed.message,
        pgCode: parsed.pgCode,
        constraint: parsed.constraint,
        detail: parsed.detail,
        duration: 9000,
      });
    },
    [addToast]
  );

  return (
    <ToastContext.Provider value={{ toasts, removeToast, addToast, showSuccess, showInfo, showPgError }}>
      {children}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
