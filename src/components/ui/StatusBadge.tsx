import React from "react";
import { cn } from "@/lib/utils";
import { GarmentStatus, BookingStatus } from "@/types";

interface StatusBadgeProps {
  status: GarmentStatus | BookingStatus | string;
  className?: string;
  showDot?: boolean;
}

export function StatusBadge({ status, className, showDot = true }: StatusBadgeProps) {
  let colorStyle = "bg-subtle text-ink-soft border-line font-medium";
  let dotColor = "bg-mute";
  let displayLabel = status.replace(/_/g, " ");

  switch (status) {
    case "AVAILABLE":
    case "COMPLETED":
    case "FULLY_REFUNDED":
    case "PAID":
      colorStyle = "bg-emerald-50/95 text-emerald-700 border-emerald-200 [html[data-theme='dark']_&]:bg-[#2563EB]/16 [html[data-theme='dark']_&]:text-[#60A5FA] [html[data-theme='dark']_&]:border-[#3B82F6]/30 font-semibold";
      dotColor = "bg-emerald-600 [html[data-theme='dark']_&]:bg-[#60A5FA]";
      displayLabel = status === "AVAILABLE" ? "Available" : status === "COMPLETED" ? "Completed" : status.replace(/_/g, " ");
      break;

    case "BOOKED":
    case "CONFIRMED":
      // light: Zoom-blue "confirmed"; dark theme keeps its original amber
      colorStyle = "bg-blue-50 text-blue-700 border-blue-200 [html[data-theme='dark']_&]:bg-[#F59E0B]/14 [html[data-theme='dark']_&]:text-[#FBBF24] [html[data-theme='dark']_&]:border-[#F59E0B]/28 font-semibold";
      dotColor = "bg-blue-600 [html[data-theme='dark']_&]:bg-[#FBBF24]";
      displayLabel = status === "BOOKED" ? "Booked" : status.replace(/_/g, " ");
      break;

    case "RESERVED":
    case "PICKUP_PENDING":
    case "TRIAL":
    case "PENDING":
    case "HELD":
      colorStyle = "bg-amber-50/95 text-amber-800 border-amber-200 [html[data-theme='dark']_&]:bg-[#F59E0B]/14 [html[data-theme='dark']_&]:text-[#FBBF24] [html[data-theme='dark']_&]:border-[#F59E0B]/28 font-semibold";
      dotColor = "bg-amber-600 [html[data-theme='dark']_&]:bg-[#FBBF24]";
      displayLabel = status === "HELD" ? "Deposit held" : status.replace(/_/g, " ");
      break;

    case "OUT_ON_RENT":
    case "RENTED":
      colorStyle = "bg-violet-50 text-violet-700 border-violet-200 [html[data-theme='dark']_&]:bg-[#0EA5E9]/14 [html[data-theme='dark']_&]:text-[#38BDF8] [html[data-theme='dark']_&]:border-[#0EA5E9]/28 font-semibold";
      dotColor = "bg-violet-600 [html[data-theme='dark']_&]:bg-[#38BDF8]";
      displayLabel = "Out on rent";
      break;

    case "OVERDUE":
    case "BALANCE_DUE":
    case "DAMAGED":
    case "DAMAGED_REPAIR":
    case "UNDER_REPAIR":
    case "REPAIR_PENDING":
    case "CANCELLED":
      colorStyle = "bg-rose-50/95 text-rose-800 border-rose-200 [html[data-theme='dark']_&]:bg-[#F97316]/16 [html[data-theme='dark']_&]:text-[#FB7185] [html[data-theme='dark']_&]:border-[#F97316]/30 font-semibold";
      dotColor = "bg-rose-600 [html[data-theme='dark']_&]:bg-[#FB7185]";
      displayLabel = status === "DAMAGED_REPAIR" || status === "UNDER_REPAIR" ? "In repair" : status.replace(/_/g, " ");
      break;

    case "RETURNED_CLEANING":
    case "RETURN_RECEIVED":
    case "IN_LAUNDRY":
    case "INSPECTION_PENDING":
    case "IN_CARE":
    case "ALTERATION":
      colorStyle = "bg-teal-50 text-teal-800 border-teal-200 [html[data-theme='dark']_&]:bg-[#8B5CF6]/14 [html[data-theme='dark']_&]:text-[#C084FC] [html[data-theme='dark']_&]:border-[#8B5CF6]/28 font-semibold";
      dotColor = "bg-teal-600 [html[data-theme='dark']_&]:bg-[#C084FC]";
      displayLabel = status === "RETURNED_CLEANING" ? "Cleaning pending" : status === "IN_CARE" ? "In Care" : status.replace(/_/g, " ");
      break;

    case "UNAVAILABLE":
    case "RETIRED":
      colorStyle = "bg-subtle text-mute border-line font-medium";
      dotColor = "bg-mute";
      displayLabel = "Unavailable";
      break;

    default:
      colorStyle = "bg-subtle text-mute border-line font-medium";
      dotColor = "bg-mute";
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