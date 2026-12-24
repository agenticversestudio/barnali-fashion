"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { FileClock, Loader2, Trash2, ArrowRight } from "lucide-react";
import { draftsApi } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { errMsg } from "@/lib/utils";
import type { BookingDraftDto } from "@/types/api";
import { EmptyState } from "@/components/ui/EmptyState";

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default function DraftsPage() {
  const { isAdmin } = useAuth();
  const [drafts, setDrafts] = useState<BookingDraftDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setDrafts(await draftsApi.list());
      setError(null);
    } catch (e) {
      setError(errMsg(e, "Could not load drafts."));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const remove = async (id: string) => {
    try {
      await draftsApi.delete(id);
      setConfirmId(null);
      await load();
    } catch (e) {
      setError(errMsg(e, "Could not delete the draft."));
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <div className="flex items-center gap-2 text-xs text-gold-dark font-semibold uppercase tracking-wider mb-1">
          <FileClock className="w-4 h-4 text-plum" />
          <span>Unfinished bookings</span>
        </div>
        <h1 className="text-2xl page-title">Drafts</h1>
        <p className="text-xs text-ink-soft mt-0.5">
          {isAdmin
            ? "Bookings your staff started and saved. Open one to check the rates, change anything and save the booking."
            : "Bookings you started and saved. Open one to carry on. A draft is not a booking: it holds no costume. Drafts are removed after 14 days."}
        </p>
      </div>

      {error && <div role="alert" className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs">{error}</div>}

      {loading ? (
        <div className="p-12 text-center text-xs text-ink-soft"><Loader2 className="w-6 h-6 animate-spin text-plum mx-auto mb-2" />Loading drafts...</div>
      ) : drafts.length === 0 ? (
        <EmptyState title="No drafts." className="py-12" />
      ) : (
        <ul className="space-y-2">
          {drafts.map((d) => (
            <li key={d.id} className="bg-surface border border-line-soft rounded-2xl p-3.5 flex items-center justify-between gap-3 shadow-xs">
              <div className="min-w-0">
                <div className="font-bold text-ink text-sm truncate">{d.title}</div>
                <div className="text-[11px] text-ink-soft mt-0.5">
                  {isAdmin && <>By <b>{d.ownerName}</b> · </>}Saved {when(d.updatedAt)}
                  {d.updatedByName !== d.ownerName && <> · last changed by {d.updatedByName}</>}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {confirmId === d.id ? (
                  <>
                    <button type="button" onClick={() => remove(d.id)} className="min-h-11 px-3 rounded-xl bg-rose-700 text-white text-xs font-semibold cursor-pointer">Delete draft</button>
                    <button type="button" onClick={() => setConfirmId(null)} className="min-h-11 px-3 rounded-xl border border-line text-xs font-semibold text-ink-soft cursor-pointer">Keep</button>
                  </>
                ) : (
                  <>
                    <button type="button" onClick={() => setConfirmId(d.id)} aria-label={`Delete draft ${d.title}`} className="min-h-11 min-w-11 rounded-xl border border-line text-ink-soft hover:text-rose-700 flex items-center justify-center cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <Link href={`/crm/bookings/new?draft=${d.id}`} className="min-h-11 px-4 rounded-xl bg-plum text-white text-xs font-bold flex items-center gap-1.5">
                      Open <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
