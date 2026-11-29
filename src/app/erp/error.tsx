"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw, Home } from "lucide-react";

export default function ErpError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("ERP Unhandled Error Boundary:", error);
  }, [error]);

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-4 select-none">
      <div className="max-w-md w-full bg-white rounded-3xl border border-[#EBE6F0] p-8 text-center shadow-xl space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto shadow-2xs">
          <AlertTriangle className="w-7 h-7" />
        </div>

        <div className="space-y-1.5">
          <h2 className="font-serif font-bold text-xl text-[#18141E]">Something went wrong</h2>
          <p className="text-xs text-[#5B5566] leading-relaxed">
            An unexpected error occurred while loading this view. You can retry the operation or return to the main dashboard.
          </p>
        </div>

        {error.message && (
          <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl text-[11px] font-mono text-stone-700 text-left truncate">
            {error.message}
          </div>
        )}

        <div className="flex items-center gap-3 pt-2">
          <button
            onClick={() => reset()}
            className="flex-1 min-h-11 rounded-xl bg-gradient-to-r from-[#BE123C] to-[#7C3AED] hover:opacity-95 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-all"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Try Again</span>
          </button>
          <Link
            href="/erp/dashboard"
            className="flex-1 min-h-11 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-700 font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
          >
            <Home className="w-4 h-4 text-stone-500" />
            <span>Dashboard</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
