import React, { useState } from 'react';

export interface ChartSlice {
  label: string;
  value: number;
  color: string;
}

export const DonutChart: React.FC<{
  title: string;
  subtitle?: string;
  slices: ChartSlice[];
  centerLabel?: string;
}> = ({ title, subtitle, slices, centerLabel }) => {
  const [hovered, setHovered] = useState<number | null>(null);
  const total = slices.reduce((acc, s) => acc + s.value, 0);

  const size = 160;
  const stroke = 24;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulative = 0;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
      <div>
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>

      <div className="my-4 flex flex-col sm:flex-row items-center gap-6">
        <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="#f1f5f9"
              strokeWidth={stroke}
            />
            {total > 0 &&
              slices.map((s, idx) => {
                if (s.value <= 0) return null;
                const pct = s.value / total;
                const dash = pct * circumference;
                const offset = -cumulative * circumference;
                cumulative += pct;
                const isHover = hovered === idx;
                return (
                  <circle
                    key={s.label}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={isHover ? stroke + 4 : stroke}
                    strokeDasharray={`${dash} ${circumference}`}
                    strokeDashoffset={offset}
                    className="transition-all duration-150 cursor-pointer"
                    onMouseEnter={() => setHovered(idx)}
                    onMouseLeave={() => setHovered(null)}
                  />
                );
              })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">
              {hovered !== null && slices[hovered] ? slices[hovered].value : total}
            </span>
            <span className="text-[11px] text-slate-500 px-2 truncate max-w-[100px]">
              {hovered !== null && slices[hovered]
                ? slices[hovered].label
                : centerLabel ?? 'Total'}
            </span>
          </div>
        </div>

        <div className="flex-1 w-full space-y-2">
          {slices.map((s, idx) => {
            const pct = total > 0 ? Math.round((s.value / total) * 100) : 0;
            return (
              <div
                key={s.label}
                onMouseEnter={() => setHovered(idx)}
                onMouseLeave={() => setHovered(null)}
                className={`flex items-center justify-between text-xs px-2 py-1 rounded transition-colors cursor-default ${
                  hovered === idx ? 'bg-slate-100' : ''
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: s.color }}
                  />
                  <span className="text-slate-700 truncate">{s.label}</span>
                </div>
                <span className="font-mono tabular-nums text-slate-900 font-medium shrink-0 ml-2">
                  {s.value} ({pct}%)
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export interface BarItem {
  label: string;
  value: number;
  secondaryValue?: number;
  color?: string;
}

export const HorizontalBarChart: React.FC<{
  title: string;
  subtitle?: string;
  items: BarItem[];
  valueFormatter?: (v: number) => string;
  barColor?: string;
}> = ({
  title,
  subtitle,
  items,
  valueFormatter = (v) => String(v),
  barColor = '#15803d',
}) => {
  const max = Math.max(1, ...items.map((i) => i.value));

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {items.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-500">
          Sem registros para o período selecionado.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const pct = Math.round((item.value / max) * 100);
            return (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-700 font-medium truncate pr-2">{item.label}</span>
                  <span className="font-mono tabular-nums text-slate-900 font-semibold shrink-0">
                    {valueFormatter(item.value)}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded overflow-hidden">
                  <div
                    className="h-full rounded transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: item.color ?? barColor,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export interface TrendPoint {
  label: string;
  primary: number;
  secondary?: number;
}

export const VerticalTrendChart: React.FC<{
  title: string;
  subtitle?: string;
  points: TrendPoint[];
  primaryLabel: string;
  secondaryLabel?: string;
  primaryColor?: string;
  secondaryColor?: string;
}> = ({
  title,
  subtitle,
  points,
  primaryLabel,
  secondaryLabel,
  primaryColor = '#15803d',
  secondaryColor = '#0f172a',
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const max = Math.max(
    1,
    ...points.map((p) => Math.max(p.primary, p.secondary ?? 0))
  );

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: primaryColor }} />
            {primaryLabel}
          </span>
          {secondaryLabel && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-sm"
                style={{ backgroundColor: secondaryColor }}
              />
              {secondaryLabel}
            </span>
          )}
        </div>
      </div>

      {points.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-500">
          Nenhum dado registrado no período selecionado.
        </div>
      ) : (
        <div className="relative">
          <div className="flex items-end gap-2 h-44 pt-4 pb-2 border-b border-slate-200 overflow-x-auto">
            {points.map((pt, idx) => {
              const h1 = Math.max(4, Math.round((pt.primary / max) * 140));
              const h2 =
                pt.secondary !== undefined
                  ? Math.max(4, Math.round((pt.secondary / max) * 140))
                  : 0;
              return (
                <div
                  key={pt.label}
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                  className="flex-1 min-w-[36px] flex flex-col items-center justify-end h-full group relative"
                >
                  {hoverIdx === idx && (
                    <div className="absolute -top-2 z-10 bg-slate-900 text-white text-[11px] px-2 py-1 rounded shadow whitespace-nowrap pointer-events-none font-mono tabular-nums">
                      {pt.label}: {pt.primary}
                      {pt.secondary !== undefined ? ` / ${pt.secondary}` : ''}
                    </div>
                  )}
                  <div className="flex items-end gap-1">
                    <div
                      className="w-3.5 sm:w-4 rounded-t transition-all duration-200"
                      style={{ height: `${pt.primary === 0 ? 2 : h1}px`, backgroundColor: primaryColor }}
                    />
                    {pt.secondary !== undefined && (
                      <div
                        className="w-3.5 sm:w-4 rounded-t transition-all duration-200"
                        style={{
                          height: `${pt.secondary === 0 ? 2 : h2}px`,
                          backgroundColor: secondaryColor,
                        }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex items-center gap-2 pt-2 overflow-x-auto">
            {points.map((pt) => (
              <div
                key={pt.label}
                className="flex-1 min-w-[36px] text-center text-[11px] text-slate-500 font-mono truncate"
              >
                {pt.label}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
