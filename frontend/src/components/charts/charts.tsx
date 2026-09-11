"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoneyCompact, formatNumber } from "@/lib/format";
import { CHART_SERIES } from "@/components/ui/tone";

type Datum = Record<string, string | number>;

const AXIS = { fontSize: 12, fill: "#64748b" };
const GRID = "#e2e8f0";

function valueFormatter(kind: "money" | "number" | "percent") {
  return (value: unknown) => {
    const numeric = typeof value === "number" ? value : Number(value);

    if (kind === "money") return formatMoneyCompact(numeric);
    if (kind === "percent") return `${numeric.toFixed(0)}%`;

    return formatNumber(numeric);
  };
}

export interface SeriesDef {
  key: string;
  label: string;
  color?: string;
}

export function BarChartBasic({
  data,
  xKey,
  series,
  height = 280,
  valueKind = "number",
  stacked = false,
  horizontal = false,
}: {
  data: Datum[];
  xKey: string;
  series: SeriesDef[];
  height?: number;
  valueKind?: "money" | "number" | "percent";
  stacked?: boolean;
  horizontal?: boolean;
}) {
  const format = valueFormatter(valueKind);

  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={{ top: 8, right: 12, left: horizontal ? 8 : 0, bottom: 0 }}>
          <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={horizontal} horizontal={!horizontal} />
          {horizontal ? (
            <>
              <XAxis type="number" tick={AXIS} tickFormatter={format} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey={xKey} tick={AXIS} width={130} axisLine={false} tickLine={false} />
            </>
          ) : (
            <>
              <XAxis dataKey={xKey} tick={AXIS} axisLine={false} tickLine={false} />
              <YAxis tick={AXIS} tickFormatter={format} axisLine={false} tickLine={false} width={64} />
            </>
          )}
          <Tooltip formatter={(value) => format(value)} cursor={{ fill: "#f1f5f9" }} contentStyle={{ borderRadius: 12, borderColor: "#e2e8f0", fontSize: 12 }} />
          {series.length > 1 ? <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" /> : null}
          {series.map((item, index) => (
            <Bar key={item.key} dataKey={item.key} name={item.label} fill={item.color ?? CHART_SERIES[index % CHART_SERIES.length]} radius={stacked ? 0 : [4, 4, 0, 0]} stackId={stacked ? "stack" : undefined} maxBarSize={44} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AreaChartBasic({
  data,
  xKey,
  series,
  height = 280,
  valueKind = "number",
}: {
  data: Datum[];
  xKey: string;
  series: SeriesDef[];
  height?: number;
  valueKind?: "money" | "number" | "percent";
}) {
  const format = valueFormatter(valueKind);

  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <defs>
            {series.map((item, index) => {
              const color = item.color ?? CHART_SERIES[index % CHART_SERIES.length];

              return (
                <linearGradient key={item.key} id={`fill-${item.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={color} stopOpacity={0.02} />
                </linearGradient>
              );
            })}
          </defs>
          <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey={xKey} tick={AXIS} axisLine={false} tickLine={false} />
          <YAxis tick={AXIS} tickFormatter={format} axisLine={false} tickLine={false} width={64} />
          <Tooltip formatter={(value) => format(value)} contentStyle={{ borderRadius: 12, borderColor: "#e2e8f0", fontSize: 12 }} />
          {series.length > 1 ? <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" /> : null}
          {series.map((item, index) => {
            const color = item.color ?? CHART_SERIES[index % CHART_SERIES.length];

            return <Area key={item.key} type="monotone" dataKey={item.key} name={item.label} stroke={color} strokeWidth={2} fill={`url(#fill-${item.key})`} />;
          })}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DonutChart({
  data,
  height = 240,
  valueKind = "number",
  centerLabel,
  centerValue,
}: {
  data: Array<{ name: string; value: number; color?: string }>;
  height?: number;
  valueKind?: "money" | "number" | "percent";
  centerLabel?: string;
  centerValue?: string;
}) {
  const format = valueFormatter(valueKind);

  return (
    <div style={{ height }} className="relative w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="88%" paddingAngle={2} stroke="none">
            {data.map((entry, index) => (
              <Cell key={entry.name} fill={entry.color ?? CHART_SERIES[index % CHART_SERIES.length]} />
            ))}
          </Pie>
          <Tooltip formatter={(value) => format(value)} contentStyle={{ borderRadius: 12, borderColor: "#e2e8f0", fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
      {centerValue ? (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-semibold text-slate-900 tabular-nums">{centerValue}</span>
          {centerLabel ? <span className="text-xs text-slate-500">{centerLabel}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

export function ChartLegend({ items }: { items: Array<{ label: string; value?: string; color?: string }> }) {
  return (
    <ul className="space-y-2 text-sm">
      {items.map((item, index) => (
        <li key={item.label} className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-slate-600">
            <span className="size-2.5 rounded-full" style={{ backgroundColor: item.color ?? CHART_SERIES[index % CHART_SERIES.length] }} />
            {item.label}
          </span>
          {item.value ? <span className="font-medium text-slate-900 tabular-nums">{item.value}</span> : null}
        </li>
      ))}
    </ul>
  );
}
