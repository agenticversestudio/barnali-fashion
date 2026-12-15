import React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

type Tone = "gold" | "plum" | "amber" | "rose" | "violet" | "emerald" | "sky" | "coral";

const TONES: Record<Tone, { chip: string; darkChip: string; darkWash: string; bar: string; glow: string; value: string; hint: string }> = {
  gold: { chip: "bg-[#FEF3C7] text-[#D97706]", darkChip: "[html[data-theme='dark']_&]:bg-gradient-to-br [html[data-theme='dark']_&]:from-[#F59E0B]/25 [html[data-theme='dark']_&]:to-[#F97316]/15 [html[data-theme='dark']_&]:text-[#FBBF24] [html[data-theme='dark']_&]:border-[#F59E0B]/30", darkWash: "[html[data-theme='dark']_&]:bg-gradient-to-br [html[data-theme='dark']_&]:from-[#F59E0B]/[0.06] [html[data-theme='dark']_&]:to-transparent", bar: "from-[#F59E0B] to-[#F97316]", glow: "[html[data-theme='dark']_&]:shadow-[0_0_12px_rgba(245,158,11,0.45)]", value: "text-[#18141E]", hint: "text-[#D97706]" },
  plum: { chip: "bg-[#FFE4E6] text-[#E11D48]", darkChip: "[html[data-theme='dark']_&]:bg-gradient-to-br [html[data-theme='dark']_&]:from-[#3B82F6]/25 [html[data-theme='dark']_&]:to-[#6366F1]/15 [html[data-theme='dark']_&]:text-[#60A5FA] [html[data-theme='dark']_&]:border-[#3B82F6]/30", darkWash: "[html[data-theme='dark']_&]:bg-gradient-to-br [html[data-theme='dark']_&]:from-[#3B82F6]/[0.07] [html[data-theme='dark']_&]:to-transparent", bar: "from-[#3B82F6] to-[#6366F1]", glow: "[html[data-theme='dark']_&]:shadow-[0_0_12px_rgba(59,130,246,0.5)]", value: "text-[#18141E]", hint: "text-[#E11D48]" },
  amber: { chip: "bg-[#FEF3C7] text-[#D97706]", darkChip: "[html[data-theme='dark']_&]:bg-gradient-to-br [html[data-theme='dark']_&]:from-[#F59E0B]/25 [html[data-theme='dark']_&]:to-[#F97316]/15 [html[data-theme='dark']_&]:text-[#FBBF24] [html[data-theme='dark']_&]:border-[#F59E0B]/30", darkWash: "[html[data-theme='dark']_&]:bg-gradient-to-br [html[data-theme='dark']_&]:from-[#F59E0B]/[0.06] [html[data-theme='dark']_&]:to-transparent", bar: "from-[#F59E0B] to-[#F97316]", glow: "[html[data-theme='dark']_&]:shadow-[0_0_12px_rgba(245,158,11,0.45)]", value: "text-[#18141E]", hint: "text-[#D97706]" },
  rose: { chip: "bg-[#FFEDD5] text-[#EA580C]", darkChip: "[html[data-theme='dark']_&]:bg-gradient-to-br [html[data-theme='dark']_&]:from-[#F97316]/25 [html[data-theme='dark']_&]:to-[#FB7185]/15 [html[data-theme='dark']_&]:text-[#FB7185] [html[data-theme='dark']_&]:border-[#FB7185]/30", darkWash: "[html[data-theme='dark']_&]:bg-gradient-to-br [html[data-theme='dark']_&]:from-[#F97316]/[0.06] [html[data-theme='dark']_&]:to-transparent", bar: "from-[#F97316] to-[#FB7185]", glow: "[html[data-theme='dark']_&]:shadow-[0_0_12px_rgba(251,113,133,0.45)]", value: "text-[#EA580C]", hint: "text-[#EA580C]" },
  violet: { chip: "bg-[#E0E7FF] text-[#4F46E5]", darkChip: "[html[data-theme='dark']_&]:bg-gradient-to-br [html[data-theme='dark']_&]:from-[#6366F1]/25 [html[data-theme='dark']_&]:to-[#8B5CF6]/15 [html[data-theme='dark']_&]:text-[#A5B4FC] [html[data-theme='dark']_&]:border-[#6366F1]/30", darkWash: "[html[data-theme='dark']_&]:bg-gradient-to-br [html[data-theme='dark']_&]:from-[#6366F1]/[0.07] [html[data-theme='dark']_&]:to-transparent", bar: "from-[#6366F1] to-[#8B5CF6]", glow: "[html[data-theme='dark']_&]:shadow-[0_0_12px_rgba(99,102,241,0.5)]", value: "text-[#18141E]", hint: "text-[#4F46E5]" },
  emerald: { chip: "bg-[#D1FAE5] text-[#059669]", darkChip: "[html[data-theme='dark']_&]:bg-gradient-to-br [html[data-theme='dark']_&]:from-[#2563EB]/25 [html[data-theme='dark']_&]:to-[#22D3EE]/15 [html[data-theme='dark']_&]:text-[#22D3EE] [html[data-theme='dark']_&]:border-[#22D3EE]/30", darkWash: "[html[data-theme='dark']_&]:bg-gradient-to-br [html[data-theme='dark']_&]:from-[#2563EB]/[0.07] [html[data-theme='dark']_&]:to-transparent", bar: "from-[#2563EB] to-[#22D3EE]", glow: "[html[data-theme='dark']_&]:shadow-[0_0_12px_rgba(34,211,238,0.45)]", value: "text-[#18141E]", hint: "text-[#059669]" },
  sky: { chip: "bg-[#E0F2FE] text-[#0284C7]", darkChip: "[html[data-theme='dark']_&]:bg-gradient-to-br [html[data-theme='dark']_&]:from-[#06B6D4]/25 [html[data-theme='dark']_&]:to-[#38BDF8]/15 [html[data-theme='dark']_&]:text-[#38BDF8] [html[data-theme='dark']_&]:border-[#38BDF8]/30", darkWash: "[html[data-theme='dark']_&]:bg-gradient-to-br [html[data-theme='dark']_&]:from-[#0EA5E9]/[0.07] [html[data-theme='dark']_&]:to-transparent", bar: "from-[#06B6D4] to-[#38BDF8]", glow: "[html[data-theme='dark']_&]:shadow-[0_0_12px_rgba(56,189,248,0.5)]", value: "text-[#18141E]", hint: "text-[#0284C7]" },
  coral: { chip: "bg-[#FFEDD5] text-[#EA580C]", darkChip: "[html[data-theme='dark']_&]:bg-gradient-to-br [html[data-theme='dark']_&]:from-[#06B6D4]/25 [html[data-theme='dark']_&]:to-[#38BDF8]/15 [html[data-theme='dark']_&]:text-[#38BDF8] [html[data-theme='dark']_&]:border-[#38BDF8]/30", darkWash: "[html[data-theme='dark']_&]:bg-gradient-to-br [html[data-theme='dark']_&]:from-[#06B6D4]/[0.07] [html[data-theme='dark']_&]:to-transparent", bar: "from-[#06B6D4] to-[#38BDF8]", glow: "[html[data-theme='dark']_&]:shadow-[0_0_12px_rgba(56,189,248,0.5)]", value: "text-[#EA580C]", hint: "text-[#EA580C]" },
};

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: Tone;
  href?: string;
  className?: string;
}

/** Luminous KPI tile: gradient-tinted icon badge, crisp tabular number, glowing gradient accent bar. */
export function StatCard({ label, value, hint, icon: Icon, tone = "gold", href, className }: StatCardProps) {
  const t = TONES[tone] || TONES.gold;
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold tracking-wide text-ink-soft leading-tight">{label}</span>
        {Icon && (
          <span
            className={cn(
              "w-8 h-8 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 border border-transparent",
              t.chip,
              t.darkChip
            )}
          >
            <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
          </span>
        )}
      </div>
      <div className={cn("text-2xl sm:text-[32px] mt-2.5 kpi-num whitespace-nowrap", t.value, "[html[data-theme='dark']_&]:text-[#F8FAFC]")}>{value}</div>
      {hint && <span className={cn("text-[11px] font-medium mt-2 block leading-snug", t.hint, "[html[data-theme='dark']_&]:text-[#94A3B8]")}>{hint}</span>}
      <div className={cn("mt-3 h-[3px] w-14 rounded-full bg-gradient-to-r opacity-85", t.bar, t.glow)} aria-hidden="true" />
    </>
  );
  const cls = cn(
    "surface p-3.5 sm:p-5 block rounded-[20px] h-full",
    t.darkWash,
    href && "surface-interactive",
    className
  );
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
