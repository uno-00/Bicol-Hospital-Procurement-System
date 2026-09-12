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
import { CHART_COLORS, CHART_SERIES } from "@/components/ui/tone";

type Datum = Record<string, string | number>;

const AXIS = { fontSize: 12, fill: "#64748b" };
const GRID = "#eef2f6";

/** Shared tooltip look: white card, hairline border, soft shadow. */
const TOOLTIP = {
  contentStyle: { borderRadius: 10, border: "1px solid #e2e8f0", boxShadow: "0 12px 28px -16px rgb(15 23 42 / 0.35)", fontSize: 12, padding: "8px 10px" },
  labelStyle: { color: "#0f172a", fontWeight: 600, marginBottom: 2 },
  itemStyle: { color: "#334155", padding: 0 },
};

/** Series draw in once, quickly and without bounce. */
const MOTION = { animationDuration: 450, animationBegin: 80, animationEasing: "ease-out" as const };

/** A lone series is neutral slate; colour is for telling series apart. */
function seriesColor(count: number, index: number): string {
  return count === 1 ? CHART_COLORS.series : CHART_SERIES[index % CHART_SERIES.length];
}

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
          <CartesianGrid stroke={GRID} vertical={horizontal} horizontal={!horizontal} />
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
          <Tooltip formatter={(value) => format(value)} cursor={{ fill: "#f1f5f9" }} {...TOOLTIP} />
          {series.length > 1 ? <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} iconType="circle" iconSize={8} /> : null}
          {series.map((item, index) => (
            <Bar
              key={item.key}
              dataKey={item.key}
              name={item.label}
              fill={item.color ?? seriesColor(series.length, index)}
              radius={stacked ? 0 : horizontal ? [0, 3, 3, 0] : [3, 3, 0, 0]}
              stackId={stacked ? "stack" : undefined}
              maxBarSize={40}
              {...MOTION}
            />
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
              const color = item.color ?? seriesColor(series.length, index);

              return (
                <linearGradient key={item.key} id={`fill-${item.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.18} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              );
            })}
          </defs>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey={xKey} tick={AXIS} axisLine={false} tickLine={false} />
          <YAxis tick={AXIS} tickFormatter={format} axisLine={false} tickLine={false} width={64} />
          <Tooltip formatter={(value) => format(value)} {...TOOLTIP} />
          {series.length > 1 ? <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} iconType="circle" iconSize={8} /> : null}
          {series.map((item, index) => {
            const color = item.color ?? seriesColor(series.length, index);

            return <Area key={item.key} type="monotone" dataKey={item.key} name={item.label} stroke={color} strokeWidth={1.75} fill={`url(#fill-${item.key})`} {...MOTION} />;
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
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="66%" outerRadius="88%" paddingAngle={1.5} stroke="none" {...MOTION}>
            {data.map((entry, index) => (
              <Cell key={entry.name} fill={entry.color ?? CHART_SERIES[index % CHART_SERIES.length]} />
            ))}
          </Pie>
          <Tooltip formatter={(value) => format(value)} {...TOOLTIP} />
        </PieChart>
      </ResponsiveContainer>
      {centerValue ? (
        <div className="pointer-events-none absolute inset-0 flex animate-fade-in flex-col items-center justify-center">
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
            <span className="size-2 rounded-full" style={{ backgroundColor: item.color ?? CHART_SERIES[index % CHART_SERIES.length] }} />
            {item.label}
          </span>
          {item.value ? <span className="font-medium text-slate-900 tabular-nums">{item.value}</span> : null}
        </li>
      ))}
    </ul>
  );
}
