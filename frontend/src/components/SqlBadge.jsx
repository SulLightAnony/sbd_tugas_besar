import React from 'react';
import { Database } from 'lucide-react';

export default function SqlBadge({ label }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-mono text-[11px] font-medium text-slate-700 shadow-sm">
      <Database className="h-3 w-3 shrink-0 text-blue-600" aria-hidden="true" />
      {label}
    </span>
  );
}
