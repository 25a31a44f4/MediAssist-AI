"use client";

import React, { useState } from "react";
import { formatINR } from "@/lib/utils";

interface BarSeriesItem {
  label: string;
  primary: number;
  secondary?: number;
}

export function WeeklyPatientChart({
  data,
  primaryLabel = "Outpatient Visits",
  secondaryLabel = "Demo AI Assisted",
}: {
  data: BarSeriesItem[];
  primaryLabel?: string;
  secondaryLabel?: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxVal = Math.max(
    10,
    ...data.map((d) => Math.max(d.primary, d.secondary ?? 0))
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#44537A]">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5 font-medium text-[#182342]">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#5C70A4]" />
            {primaryLabel}
          </span>
          <span className="flex items-center gap-1.5 font-medium text-[#182342]">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#FFCDCD] border border-[#E89C9C]" />
            {secondaryLabel}
          </span>
        </div>
        {hoveredIdx !== null && data[hoveredIdx] && (
          <span className="font-mono-num text-xs font-semibold text-[#182342]">
            {data[hoveredIdx].label}: {data[hoveredIdx].primary} /{" "}
            {data[hoveredIdx].secondary ?? 0}
          </span>
        )}
      </div>

      <div className="grid grid-cols-7 gap-2 items-end h-44 pt-4 px-1">
        {data.map((item, idx) => {
          const h1 = Math.round((item.primary / maxVal) * 100);
          const h2 = Math.round(((item.secondary ?? 0) / maxVal) * 100);
          return (
            <div
              key={item.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="flex flex-col items-center gap-1.5 h-full justify-end group cursor-pointer"
            >
              <div className="w-full flex items-end justify-center gap-1 h-32">
                <div
                  style={{ height: `${Math.max(10, h1)}%` }}
                  className="w-3 sm:w-4 rounded-t-md bg-gradient-to-t from-[#5C70A4] to-[#7D91C4] transition-opacity group-hover:opacity-90"
                  title={`${primaryLabel}: ${item.primary}`}
                />
                {item.secondary !== undefined && (
                  <div
                    style={{ height: `${Math.max(10, h2)}%` }}
                    className="w-3 sm:w-4 rounded-t-md bg-gradient-to-t from-[#E89C9C] to-[#FFCDCD] border border-[#E89C9C]/60 transition-opacity group-hover:opacity-90"
                    title={`${secondaryLabel}: ${item.secondary}`}
                  />
                )}
              </div>
              <span className="font-mono-num text-[11px] font-medium text-[#44537A]">
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SkyfallLineChart({
  points,
  unitPrefix = "",
}: {
  points: { label: string; value: number }[];
  unitPrefix?: string;
}) {
  const width = 520;
  const height = 170;
  const padX = 44;
  const padY = 20;
  const maxVal = Math.max(1, ...points.map((p) => p.value));

  const coords = points.map((p, idx) => {
    const x =
      padX + (idx / Math.max(1, points.length - 1)) * (width - padX * 2);
    const y =
      height - padY - (p.value / maxVal) * (height - padY * 2);
    return { x, y, ...p };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x} ${c.y}`)
    .join(" ");

  const areaPath = `${linePath} L ${coords[coords.length - 1]?.x ?? width} ${
    height - padY
  } L ${coords[0]?.x ?? padX} ${height - padY} Z`;

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-44 overflow-visible"
        role="img"
        aria-label="Cream Skyfall analytics trend chart"
      >
        <defs>
          <linearGradient id="skyfallAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFCDCD" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#5C70A4" stopOpacity="0.06" />
          </linearGradient>
        </defs>

        {[0.25, 0.5, 0.75, 1].map((t) => {
          const y = height - padY - t * (height - padY * 2);
          return (
            <line
              key={t}
              x1={padX}
              y1={y}
              x2={width - padX}
              y2={y}
              stroke="rgba(92,112,164,0.16)"
              strokeDasharray="4 4"
            />
          );
        })}

        <path d={areaPath} fill="url(#skyfallAreaGrad)" />
        <path
          d={linePath}
          fill="none"
          stroke="#5C70A4"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {coords.map((c) => (
          <g key={c.label}>
            <circle
              cx={c.x}
              cy={c.y}
              r="5"
              fill="#FFCDCD"
              stroke="#5C70A4"
              strokeWidth="2.5"
            />
            <text
              x={c.x}
              y={c.y - 10}
              textAnchor="middle"
              className="fill-[#182342] text-[10px] font-semibold"
            >
              {unitPrefix === "₹" ? formatINR(c.value) : `${unitPrefix}${c.value}`}
            </text>
            <text
              x={c.x}
              y={height - 3}
              textAnchor="middle"
              className="fill-[#44537A] text-[10px]"
            >
              {c.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function SegmentedShareBar({
  segments,
}: {
  segments: { label: string; value: number; tone: "blue" | "pink" | "navy" }[];
}) {
  const total = Math.max(
    1,
    segments.reduce((acc, s) => acc + s.value, 0)
  );

  const toneClass: Record<"blue" | "pink" | "navy", string> = {
    blue: "bg-[#5C70A4]",
    pink: "bg-[#FFCDCD] border border-[#E89C9C]",
    navy: "bg-[#2C3B63]",
  };

  return (
    <div className="space-y-3">
      <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-white/70 p-0.5 border border-[#5C70A4]/15">
        {segments.map((seg) => (
          <div
            key={seg.label}
            style={{ width: `${(seg.value / total) * 100}%` }}
            className={`h-full first:rounded-l-full last:rounded-r-full ${toneClass[seg.tone]}`}
            title={`${seg.label}: ${seg.value}`}
          />
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {segments.map((seg) => (
          <div
            key={seg.label}
            className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-white/60"
          >
            <span className="flex items-center gap-1.5 text-[#44537A] font-medium">
              <span
                className={`inline-block h-2.5 w-2.5 rounded-xs ${toneClass[seg.tone]}`}
              />
              {seg.label}
            </span>
            <span className="font-mono-num font-bold text-[#182342]">
              {seg.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
