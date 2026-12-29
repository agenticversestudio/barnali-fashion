"use client";

import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, ImageOff, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PreviewItem {
  garmentId: string;
  name: string;
  rack?: string;
  mainPhotoUrl?: string;
}

const RING: Record<string, string> = {
  CONFIRMED: "ring-1 ring-blue-200",
  OUT_ON_RENT: "ring-1 ring-amber-300",
  COMPLETED: "ring-1 ring-emerald-200",
};

/** Single tile: photo with SKU pill, or dashed "No photo" placeholder. Never a broken img. */
function Tile({ item, ring, className, showSku = true, overlay, onClick }: {
  item: PreviewItem; ring?: string; className?: string; showSku?: boolean; overlay?: string; onClick?: () => void;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const src = item.mainPhotoUrl && failed !== item.mainPhotoUrl ? item.mainPhotoUrl : undefined;
  const base = cn("relative overflow-hidden rounded-xl border border-slate-200 shadow-xs", ring, className);
  const inner = src ? (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={item.name}
        loading="lazy"
        onError={() => setFailed(item.mainPhotoUrl ?? null)}
        className="w-full h-full object-cover object-top"
      />
      {showSku && (
        <span className="absolute inset-x-1 bottom-1 truncate rounded bg-slate-900/75 px-1.5 py-0.5 text-center text-[11px] font-mono text-white">
          {item.garmentId}
        </span>
      )}
    </>
  ) : (
    <div className="w-full h-full border border-dashed border-slate-300 bg-slate-50 text-slate-500 flex flex-col items-center justify-center gap-1 rounded-[inherit]">
      <ImageOff className="w-4 h-4" aria-hidden />
      {showSku && <span className="text-[10px]">No photo</span>}
      {showSku && <span className="text-[10px] font-mono truncate max-w-full px-1">{item.garmentId}</span>}
    </div>
  );
  const content = (
    <>
      {inner}
      {overlay && (
        <span className="absolute inset-0 bg-slate-900/60 text-white text-sm font-semibold flex items-center justify-center">{overlay}</span>
      )}
    </>
  );
  return onClick ? (
    <button type="button" onClick={(e) => { e.stopPropagation(); onClick(); }} aria-label={`View photo of ${item.name}`} className={cn(base, "cursor-pointer")}>{content}</button>
  ) : (
    <div className={base}>{content}</div>
  );
}

function Lightbox({ items, start, onClose }: { items: PreviewItem[]; start: number; onClose: () => void }) {
  const [i, setI] = useState(start);
  const [failed, setFailed] = useState<string | null>(null);
  const n = items.length;
  const cur = items[i];
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") setI((x) => (x - 1 + n) % n);
      if (e.key === "ArrowRight") setI((x) => (x + 1) % n);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [n, onClose]);
  const src = cur.mainPhotoUrl && failed !== cur.mainPhotoUrl ? cur.mainPhotoUrl : undefined;
  return (
    <div className="fixed inset-0 z-[80] bg-black/85 flex flex-col items-center justify-center p-4" onClick={onClose} role="dialog" aria-modal="true">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center cursor-pointer">
        <X className="w-5 h-5" />
      </button>
      <div className="relative max-w-full" onClick={(e) => e.stopPropagation()}>
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={cur.name} onError={() => setFailed(cur.mainPhotoUrl ?? null)} className="max-h-[75dvh] max-w-full rounded-xl object-contain" />
        ) : (
          <div className="w-64 h-80 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-500 flex flex-col items-center justify-center gap-2">
            <ImageOff className="w-8 h-8" /><span className="text-sm">No photo</span>
          </div>
        )}
        {n > 1 && (
          <>
            <button type="button" aria-label="Previous" onClick={() => setI((x) => (x - 1 + n) % n)} className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/80 flex items-center justify-center cursor-pointer"><ChevronLeft className="w-5 h-5" /></button>
            <button type="button" aria-label="Next" onClick={() => setI((x) => (x + 1) % n)} className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/80 flex items-center justify-center cursor-pointer"><ChevronRight className="w-5 h-5" /></button>
          </>
        )}
      </div>
      <div className="mt-3 text-center text-white" onClick={(e) => e.stopPropagation()}>
        <div className="font-mono text-sm">{cur.garmentId}</div>
        <div className="text-sm font-semibold">{cur.name}</div>
        {cur.rack && <div className="text-xs text-white/70">{cur.rack}</div>}
        {n > 1 && <div className="text-[11px] text-white/60 mt-1">{i + 1} / {n}</div>}
      </div>
    </div>
  );
}

/**
 * Reusable booked-costume photo preview.
 * variant "card": 1 big tile, or compact grid of up to 3 with +N on the last tile.
 * variant "thumb": single small 40x48 thumbnail (for list rows). Click opens a lightbox.
 */
export function CostumePhotoPreview({ items, status, variant = "card", index = 0, className, clickable = true }: {
  items: PreviewItem[];
  status?: string;
  variant?: "card" | "thumb";
  /** for variant "thumb": which item of `items` to show */
  index?: number;
  className?: string;
  clickable?: boolean;
}) {
  const [open, setOpen] = useState<number | null>(null);
  if (!items.length) return null;
  const ring = status ? RING[status] : undefined;
  const click = (k: number) => (clickable ? () => setOpen(k) : undefined);

  let body: React.ReactNode;
  if (variant === "thumb") {
    body = <Tile item={items[index] ?? items[0]} ring={ring} showSku={false} className={cn("w-10 h-12 rounded-md shrink-0", className)} onClick={click(index)} />;
  } else if (items.length === 1) {
    body = <Tile item={items[0]} ring={ring} className={cn("w-full aspect-[3/4]", className)} onClick={click(0)} />;
  } else {
    const tiles = items.slice(0, 3);
    const extra = items.length - 3; // last visible tile shows +N when >3
    body = (
      <div className={cn("grid grid-cols-2 gap-1.5 w-full aspect-[3/4]", tiles.length === 3 ? "grid-rows-2" : "grid-rows-1", className)}>
        {tiles.map((it, k) => (
          <Tile
            key={it.garmentId + k}
            item={it}
            ring={ring}
            showSku={false}
            className={cn("h-full w-full", k === 0 && tiles.length === 3 && "row-span-2")}
            overlay={items.length > 3 && k === 2 ? `+${extra}` : undefined}
            onClick={click(k)}
          />
        ))}
      </div>
    );
  }
  return (
    <>
      {body}
      {open !== null && <Lightbox items={items} start={open} onClose={() => setOpen(null)} />}
    </>
  );
}
