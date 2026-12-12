"use client";

import React from "react";
import { ArrowUpRight } from "lucide-react";

interface StatCardProps {
  label: string;
  value: number | string;
  trend: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick?: () => void;
}

export default function StatCard({
  label,
  value,
  trend,
  icon: Icon,
  onClick,
}: StatCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="skyfall-glass skyfall-card-hover rounded-2xl p-5 text-left flex flex-col justify-between gap-4 w-full"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="skyfall-icon-chip flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-xs">
          <Icon className="h-5 w-5" />
        </div>
        <span className="flex items-center gap-1 text-xs font-medium text-[#5C70A4]">
          <span>{trend}</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </span>
      </div>
      <div>
        <div className="font-mono-num text-3xl font-bold text-[#182342] tracking-tight">
          {value}
        </div>
        <div className="text-xs font-semibold text-[#44537A] mt-1">{label}</div>
      </div>
    </button>
  );
}
