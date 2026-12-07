import React from "react";
import { cn } from "@/lib/utils";
import { GarmentStatus, BookingStatus } from "@/types";

interface StatusBadgeProps {
  status: GarmentStatus | BookingStatus | string;
  className?: string;
  showDot?: boolean;
}

export function StatusBadge({ status, className, showDot = true }: StatusBadgeProps) {
  let colorStyle = "bg-[#F3F0F7] text-[#5B5566] border-[#E8E2F0] font-medium";
  let dotColor = "bg-[#8C8499]";
  let displayLabel = status.replace(/_/g, " ");

  switch (status) {
    case "AVAILABLE":
    case "COMPLETED":
    case "FULLY_REFUNDED":
    case "PAID":
      colorStyle = "bg-emerald-50/95 text-emerald-700 border-emerald-200 font-semibold";
      dotColor = "bg-emerald-600";
      displayLabel = status === "AVAILABLE" ? "Available" : status === "COMPLETED" ? "Completed" : status.replace(/_/g, " ");
      break;

    case "BOOKED":
    case "CONFIRMED":
    case "RESERVED":
    case "PICKUP_PENDING":
    case "TRIAL":
    case "PENDING":
    case "HELD":
      colorStyle = "bg-amber-50/95 text-amber-800 border-amber-200 font-semibold";
      dotColor = "bg-amber-600";
      displayLabel = status === "BOOKED" ? "Booked" : status === "HELD" ? "Deposit held" : status.replace(/_/g, " ");
      break;

    case "OUT_ON_RENT":
    case "RENTED":
      colorStyle = "bg-indigo-50/95 text-indigo-700 border-indigo-200 font-semibold";
      dotColor = "bg-indigo-600";
      displayLabel = "Out on rent";
      break;

    case "OVERDUE":
    case "BALANCE_DUE":
    case "DAMAGED":
    case "DAMAGED_REPAIR":
    case "UNDER_REPAIR":
    case "REPAIR_PENDING":
    case "CANCELLED":
      colorStyle = "bg-rose-50/95 text-rose-800 border-rose-200 font-semibold";
      dotColor = "bg-rose-600";
      displayLabel = status === "DAMAGED_REPAIR" || status === "UNDER_REPAIR" ? "In repair" : status.replace(/_/g, " ");
      break;

    case "RETURNED_CLEANING":
    case "RETURN_RECEIVED":
    case "IN_LAUNDRY":
    case "INSPECTION_PENDING":
    case "IN_CARE":
    case "ALTERATION":
      colorStyle = "bg-sky-50/95 text-sky-800 border-sky-200 font-semibold";
      dotColor = "bg-sky-600";
      displayLabel = status === "RETURNED_CLEANING" ? "Cleaning pending" : status === "IN_CARE" ? "In Care" : status.replace(/_/g, " ");
      break;

    case "UNAVAILABLE":
    case "RETIRED":
      colorStyle = "bg-zinc-100/95 text-zinc-600 border-zinc-200 font-medium";
      dotColor = "bg-zinc-400";
      displayLabel = "Unavailable";
      break;

    default:
      colorStyle = "bg-zinc-100/95 text-zinc-600 border-zinc-200 font-medium";
      dotColor = "bg-zinc-400";
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border tracking-tight whitespace-nowrap leading-none shadow-2xs",
        colorStyle,
        className
      )}
    >
      {showDot && <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", dotColor)} />}
      <span>{displayLabel}</span>
    </span>
  );
}