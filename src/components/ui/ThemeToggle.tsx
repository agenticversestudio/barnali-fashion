"use client";

import React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { cn } from "@/lib/utils";

interface ThemeToggleProps {
  variant?: "icon" | "pill";
  className?: string;
}

export function ThemeToggle({ variant = "icon", className }: ThemeToggleProps) {
  const { isDark, toggleTheme } = useTheme();

  if (variant === "pill") {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? "Switch to Light mode" : "Switch to Warm Dark mode"}
        title={isDark ? "Switch to Light mode" : "Switch to Warm Dark mode"}
        className={cn(
          "flex items-center justify-between gap-2 w-full px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer",
          "bg-[#F8F6FA] hover:bg-[#EFEAEE] border-[#E8E2F0] text-[#5B5566]",
          className
        )}
      >
        <span className="flex items-center gap-2 min-w-0">
          {isDark ? (
            <Sun className="w-3.5 h-3.5 text-[#DB9561] shrink-0" />
          ) : (
            <Moon className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
          )}
          <span className="truncate">{isDark ? "Warm Dark" : "Light Mode"}</span>
        </span>
        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-white border border-[#E8E2F0] text-[#18141E] shrink-0">
          {isDark ? "Dark" : "Light"}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to Light mode" : "Switch to Warm Dark mode"}
      title={isDark ? "Switch to Light mode" : "Switch to Warm Dark mode"}
      className={cn(
        "w-10 h-10 rounded-full bg-white/90 hover:bg-[#F5F2F8] border border-[#E8E2F0] text-[#5B5566] flex items-center justify-center shadow-xs transition-all cursor-pointer shrink-0",
        className
      )}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-[#DB9561]" />
      ) : (
        <Moon className="w-4 h-4" />
      )}
    </button>
  );
}
