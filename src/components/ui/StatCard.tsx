import React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

type Tone = "gold" | "plum" | "amber" | "rose" | "violet" | "emerald" | "sky" | "coral";

const TONES: Record<Tone, { chip: string; darkChip: string; bar: string; value: string; hint: string }> = {
  gold: { chip: "bg-[#FEF3C7] text-[#D97706]", darkChip: "[html[data-theme='dark']_&]:bg-[#F59E0B]/16 [html[data-theme='dark']_&]:text-[#FBBF24] [html[data-theme='dark']_&]:border-[#F59E0B]/25", bar: "from-[#F59E0B] to-[#FBBF24]", value: "text-[#18141E]", hint: "text-[#D97706]" },
  plum: { chip: "bg-[#FFE4E6] text-[#E11D48]", darkChip: "[html[data-theme='dark']_&]:bg-[#F97316]/16 [html[data-theme='dark']_&]:text-[#FB923C] [html[data-theme='dark']_&]:border-[#F97316]/25", bar: "from-[#F97316] to-[#FB7185]", value: "text-[#18141E]", hint: "text-[#E11D48]" },
  amber: { chip: "bg-[#FEF3C7] text-[#D97706]", darkChip: "[html[data-theme='dark']_&]:bg-[#F59E0B]/16 [html[data-theme='dark']_&]:text-[#FBBF24] [html[data-theme='dark']_&]:border-[#F59E0B]/25", bar: "from-[#F59E0B] to-[#FBBF24]", value: "text-[#18141E]", hint: "text-[#D97706]" },
  rose: { chip: "bg-[#FFEDD5] text-[#EA580C]", darkChip: "[html[data-theme='dark']_&]:bg-[#F43F5E]/16 [html[data-theme='dark']_&]:text-[#FB7185] [html[data-theme='dark']_&]:border-[#F43F5E]/25", bar: "from-[#F97316] to-[#FB7185]", value: "text-[#EA580C]", hint: "text-[#EA580C]" },
  violet: { chip: "bg-[#E0E7FF] text-[#4F46E5]", darkChip: "[html[data-theme='dark']_&]:bg-[#8B5CF6]/16 [html[data-theme='dark']_&]:text-[#C084FC] [html[data-theme='dark']_&]:border-[#8B5CF6]/25", bar: "from-[#8B5CF6] to-[#EC4899]", value: "text-[#18141E]", hint: "text-[#4F46E5]" },
  emerald: { chip: "bg-[#D1FAE5] text-[#059669]", darkChip: "[html[data-theme='dark']_&]:bg-[#10B981]/16 [html[data-theme='dark']_&]:text-[#34D399] [html[data-theme='dark']_&]:border-[#10B981]/25", bar: "from-[#10B981] to-[#34D399]", value: "text-[#18141E]", hint: "text-[#059669]" },
  sky: { chip: "bg-[#E0F2FE] text-[#0284C7]", darkChip: "[html[data-theme='dark']_&]:bg-[#0EA5E9]/16 [html[data-theme='dark']_&]:text-[#38BDF8] [html[data-theme='dark']_&]:border-[#0EA5E9]/25", bar: "from-[#0EA5E9] to-[#38BDF8]", value: "text-[#18141E]", hint: "text-[#0284C7]" },
  coral: { chip: "bg-[#FFEDD5] text-[#EA580C]", darkChip: "[html[data-theme='dark']_&]:bg-[#0EA5E9]/16 [html[data-theme='dark']_&]:text-[#38BDF8] [html[data-theme='dark']_&]:border-[#0EA5E9]/25", bar: "from-[#0EA5E9] to-[#38BDF8]", value: "text-[#EA580C]", hint: "text-[#EA580C]" },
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

/** Luminous KPI tile: pastel/glossy icon badge, crisp tabular number, subtle multicolor bottom bar. */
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
      <div className={cn("text-2xl sm:text-[32px] mt-2.5 kpi-num whitespace-nowrap", t.value, "[html[data-theme='dark']_&]:text-[#F4F8F8]")}>{value}</div>
      {hint && <span className={cn("text-[11px] font-medium mt-2 block leading-snug", t.hint, "[html[data-theme='dark']_&]:text-[#9FB0B3]")}>{hint}</span>}
      <div className={cn("mt-3 h-[2.5px] w-10 rounded-full bg-gradient-to-r opacity-75 [html[data-theme='dark']_&]:opacity-90", t.bar)} aria-hidden="true" />
    </>
  );
  const cls = cn(
    "surface p-3.5 sm:p-5 block rounded-[20px] h-full",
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
