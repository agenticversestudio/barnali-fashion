"use client";

import React, { useState } from "react";
import { X, Loader2 } from "lucide-react";
import { garmentsApi } from "@/lib/api";
import { PRODUCT_CATEGORIES } from "@/types";
import type { GarmentDetailDto, UpdateGarmentRequest } from "@/types/api";

const inp = "w-full p-2.5 bg-ivory border border-line rounded-xl text-sm font-medium text-ink";
const lbl = "block text-[11px] font-bold text-ink-soft uppercase mb-1";

/** Owner-only: change a costume's code, name, category, prices and other details. Only sends what actually changed. */
export function EditGarmentModal({ garment, isAdmin, onClose, onSaved }: {
  garment: GarmentDetailDto;
  isAdmin: boolean;
  onClose: () => void;
  onSaved: (newId: string) => void;
}) {
  const [f, setF] = useState({
    code: garment.id,
    name: garment.name,
    category: garment.category,
    size: garment.size,
    colour: garment.colour ?? "",
    fabric: garment.fabric ?? "",
    description: garment.description ?? "",
    condition: garment.condition ?? "",
    notes: garment.notes ?? "",
    rentalPrice: String(garment.rentalPrice),
    securityDeposit: String(garment.securityDeposit),
    purchaseCost: String(garment.purchaseCost ?? 0),
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const body: UpdateGarmentRequest = {};
    const text = (k: "name" | "category" | "size" | "colour" | "fabric" | "description" | "condition" | "notes", cur: string | undefined) => {
      const v = f[k].trim();
      if (v !== (cur ?? "") && v !== "") body[k] = v;
    };
    text("name", garment.name); text("category", garment.category); text("size", garment.size); text("condition", garment.condition);
    // optional details: an emptied box clears the saved value
    const clearable = (k: "colour" | "fabric" | "description" | "notes", cur: string | undefined) => {
      const v = f[k].trim();
      if (v !== (cur ?? "")) body[k] = v;
    };
    clearable("colour", garment.colour); clearable("fabric", garment.fabric); clearable("description", garment.description); clearable("notes", garment.notes);
    const num = (v: string) => Math.round(Number(v));
    if (isAdmin && num(f.rentalPrice) !== garment.rentalPrice) body.rentalPrice = num(f.rentalPrice);
    if (isAdmin && num(f.securityDeposit) !== garment.securityDeposit) body.securityDeposit = num(f.securityDeposit);
    if (isAdmin && garment.purchaseCost !== undefined && num(f.purchaseCost) !== garment.purchaseCost) body.purchaseCost = num(f.purchaseCost);
    const code = f.code.trim().toUpperCase();
    if (isAdmin && code !== garment.id) body.newId = code;
    if (!Object.keys(body).length) { onClose(); return; }
    setSaving(true);
    try {
      const out = await garmentsApi.update(garment.id, body);
      onSaved(out.id);
    } catch (ex) {
      setErr((ex as { message?: string })?.message || "Could not save changes");
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] z-50">
      <div className="bg-surface rounded-2xl max-w-lg w-full p-5 sm:p-6 border border-line shadow-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-line-soft">
          <div>
            <h3 className="font-display font-semibold text-ink text-base">Edit Costume Details</h3>
            <p className="text-[11px] text-ink-soft">Past bookings and photos stay linked, even if you change the code.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="w-10 h-10 -mr-2 rounded-lg flex items-center justify-center text-mute hover:text-ink hover:bg-subtle cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={submit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={lbl}>Costume Code *</label>
              <input className={inp + " num font-bold"} value={f.code} required maxLength={30} disabled={!isAdmin} title={isAdmin ? undefined : "Only the owner can change the code"}
                onChange={(e) => setF((p) => ({ ...p, code: e.target.value.toUpperCase().replace(/[\s_/]+/g, "-").replace(/[^A-Z0-9-]/g, "") }))} />
            </div>
            <div>
              <label className={lbl}>Category *</label>
              <input className={inp} value={f.category} onChange={set("category")} list="edit-garment-cats" required />
              <datalist id="edit-garment-cats">{PRODUCT_CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
            </div>
          </div>
          <div>
            <label className={lbl}>Name / Design *</label>
            <input className={inp} value={f.name} onChange={set("name")} required maxLength={120} />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div><label className={lbl}>Size *</label><input className={inp} value={f.size} onChange={set("size")} required /></div>
            <div><label className={lbl}>Colour</label><input className={inp} value={f.colour} onChange={set("colour")} /></div>
            <div><label className={lbl}>Fabric</label><input className={inp} value={f.fabric} onChange={set("fabric")} /></div>
          </div>
          {isAdmin && <div className={`grid gap-2.5 ${garment.purchaseCost !== undefined ? "grid-cols-3" : "grid-cols-2"}`}>
            <div><label className={lbl}>Rent (₹, for the included days) *</label><input className={inp} type="number" min={1} value={f.rentalPrice} onChange={set("rentalPrice")} required /></div>
            <div><label className={lbl}>Deposit (₹)</label><input className={inp} type="number" min={0} value={f.securityDeposit} onChange={set("securityDeposit")} /></div>
            {garment.purchaseCost !== undefined && (
              <div><label className={lbl}>Purchase cost (₹)</label><input className={inp} type="number" min={0} value={f.purchaseCost} onChange={set("purchaseCost")} /></div>
            )}
          </div>}
          <div><label className={lbl}>Condition</label><input className={inp} value={f.condition} onChange={set("condition")} /></div>
          <div><label className={lbl}>Description</label><textarea className={inp} rows={2} value={f.description} onChange={set("description")} maxLength={1000} /></div>
          <div><label className={lbl}>Notes</label><textarea className={inp} rows={2} value={f.notes} onChange={set("notes")} maxLength={1000} /></div>
          {err && <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-700 text-xs">{err}</div>}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onClose} className="flex-1 min-h-11 rounded-xl border border-line text-sm font-semibold text-ink-soft hover:bg-subtle cursor-pointer">Cancel</button>
            <button type="submit" disabled={saving} className="flex-1 min-h-11 rounded-xl bg-plum hover:bg-plum-dark text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}Save changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
