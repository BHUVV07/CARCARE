import React from "react";
import { cn } from "@/lib/utils";

export function TorqueGridLogo({
  collapsed = false,
  className,
}: {
  collapsed?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2.5 select-none", className)}>
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#1C2026] to-[#0D0F12] border border-white/10 shadow-md">
        <svg viewBox="0 0 36 36" className="h-6 w-6" fill="none" aria-hidden="true">
          <circle cx="18" cy="18" r="13" stroke="#E10600" strokeWidth="2.6" strokeDasharray="58 14" />
          <circle cx="18" cy="18" r="5" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M18 5V11M18 25V31M5 18H11M25 18H31" stroke="#94A3B8" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </div>
      {!collapsed && (
        <div className="flex flex-col leading-none">
          <span className="text-base font-bold tracking-tight">
            TORQUE<span className="text-primary">GRID</span>
          </span>
          <span className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
            Workshop OS
          </span>
        </div>
      )}
    </div>
  );
}
