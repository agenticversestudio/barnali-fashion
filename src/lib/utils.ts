import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** "1 client" / "2 clients" as ONE string (a single text node, never split across spans). */
export function plural(n: number, singular: string, pluralForm?: string): string {
  return `${n} ${n === 1 ? singular : (pluralForm ?? singular + "s")}`;
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDate(dateString: string): string {
  if (!dateString) return "-";
  // "YYYY-MM-DD" is a calendar date: build it from its parts so it never shifts by the device's UTC offset
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);
  const date = ymd ? new Date(+ymd[1], +ymd[2] - 1, +ymd[3]) : new Date(dateString);
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Readable message from anything thrown (an ApiError, an Error, or something odd), with a fallback. */
export function errMsg(e: unknown, fallback: string): string {
  const m = (e as { message?: unknown } | null | undefined)?.message;
  return typeof m === "string" && m ? m : fallback;
}
