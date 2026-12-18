import React from "react";
import { AlertCircle, RefreshCw } from "lucide-react";

/** Shown instead of an (misleading) empty list when a load fails. Always offers a retry. */
export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="surface flex flex-col items-center text-center px-6 py-10 gap-3 border border-rose-200">
      <AlertCircle className="w-7 h-7 text-rose-600" />
      <p className="text-sm font-semibold text-ink">Could not load this page</p>
      <p className="text-xs text-ink-soft max-w-sm">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="min-h-11 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
      >
        <RefreshCw className="w-4 h-4" /> Try again
      </button>
    </div>
  );
}

export const loadErrorMessage = (e: unknown, fallback = "Something went wrong while loading.") =>
  e instanceof Error && e.message ? e.message : fallback;
