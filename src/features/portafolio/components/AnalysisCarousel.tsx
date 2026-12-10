// =============================================================
// Carrusel de Análisis: tres tarjetas que se deslizan a los lados
//  1. Tendencia del saldo en billeteras (últimos 3 meses)
//  2. Gastos por categoría (radar, últimos 30 días)
//  3. Proporción del portafolio (torta)
// =============================================================
import React, { useMemo, useRef, useState } from 'react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  RadarChart, PolarGrid, PolarAngleAxis, Radar,
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip
} from 'recharts';
import { ArrowDownCircle, ArrowUpCircle, Wallet } from 'lucide-react';
import { useFinance } from '../../../context/FinanceContext';
import { formatCurrency } from '../../../services/financeCalculations';
import { getCategorySpending, getBalanceTrend, BalancePoint } from '../../../services/analyticsService';
import { getIconComponent } from '../../../components/ui/IconPicker';

// Colores de las categorías (lista y radar)
const CATEGORY_COLORS = ['#2563eb', '#059669', '#d97706', '#9333ea', '#0284c7', '#f43f5e', '#65a30d', '#db2777'];

// Estilo común de los tooltips de recharts
const TOOLTIP_STYLE = {
  contentStyle: { backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '14px', padding: '8px 12px' },
  itemStyle: { fontSize: '12px', fontWeight: 'bold' },
  labelStyle: { color: '#f8fafc', fontSize: '12px', fontWeight: 'bold' },
};

const SLIDES = ['Saldo en billeteras · 3 meses', 'Gastos por categoría', 'Portafolio'];

// Punto sobre la línea: verde si ese día entró más de lo que salió, rojo si salió más
const FlowDot: React.FC<{ cx?: number; cy?: number; payload?: BalancePoint }> = ({ cx, cy, payload }) => {
  if (cx == null || cy == null || !payload) return null;
  const net = payload.entradas - payload.salidas;
  if (payload.entradas === 0 && payload.salidas === 0) return null;
  return <circle cx={cx} cy={cy} r={3.5} fill={net >= 0 ? '#10b981' : '#f43f5e'} stroke="#ffffff" strokeWidth={1} />;
};

// Tooltip del día: saldo y lo que entró / salió
const TrendTooltip: React.FC<{ active?: boolean; payload?: { payload: BalancePoint }[]; money: (v: number) => string }> = ({ active, payload, money }) => {
  if (!active || !payload || !payload.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-[11px] space-y-0.5">
      <p className="font-bold text-white">{p.label}</p>
      <p className="text-blue-300 font-bold">Saldo: {money(p.saldo)}</p>
      {p.entradas > 0 && <p className="text-emerald-400">+ {money(p.entradas)}</p>}
      {p.salidas > 0 && <p className="text-rose-400">− {money(p.salidas)}</p>}
    </div>
  );
};

interface Props {
  totalDisponible: number; // Saldo total de billeteras en moneda base
}

export const AnalysisCarousel: React.FC<Props> = ({ totalDisponible }) => {
  const { data, summary, baseCurrency, hideBalances } = useFinance();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  // Se recalcula con la fecha actual cada vez que cambian los datos
  const now = new Date();
  const trend = useMemo(() => getBalanceTrend(data, totalDisponible, now), [data, totalDisponible, now.toDateString()]); // eslint-disable-line react-hooks/exhaustive-deps
  const categories = useMemo(() => getCategorySpending(data, now), [data, now.toDateString()]); // eslint-disable-line react-hooks/exhaustive-deps
  const port = summary.portafolio;

  const money = (v: number) => (hideBalances ? '••••••' : formatCurrency(v, baseCurrency));
  // Formato corto para ejes: 1.2M, 350k
  const short = (v: number) => {
    if (hideBalances) return '•';
    const a = Math.abs(v);
    if (a >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
    if (a >= 1e3) return `${Math.round(v / 1e3)}k`;
    return `${Math.round(v)}`;
  };

  const totalIngresos = trend.reduce((s, m) => s + m.entradas, 0);
  const totalGastos = trend.reduce((s, m) => s + m.salidas, 0);
  const totalCategorias = categories.reduce((s, c) => s + c.total, 0);
  // El radar necesita al menos 3 ejes; se muestran las 6 categorías principales
  const radarData = categories.slice(0, 6).map(c => ({ label: c.label, total: c.total }));

  // Actualiza el indicador según la tarjeta visible
  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setActive(Math.round(el.scrollLeft / el.clientWidth));
  };
  // Salta a una tarjeta al tocar su punto
  const goTo = (i: number) => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  };

  const empty = (text: string) => (
    <div className="h-48 flex items-center justify-center text-center text-xs text-slate-400 dark:text-slate-500 px-6">{text}</div>
  );

  return (
    <div>
      {/* Título de la tarjeta visible */}
      <p className="px-4 pt-3 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
        {SLIDES[active]}
      </p>

      {/* Contenedor deslizable con ajuste por tarjeta */}
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="flex overflow-x-auto snap-x snap-mandatory scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {/* ---------- 1. Tendencia del saldo ---------- */}
        <section className="w-full flex-shrink-0 snap-center p-4 space-y-3">
          <div className="rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 p-3 flex items-center gap-3">
            <Wallet className="w-5 h-5 text-blue-600 dark:text-blue-400 flex-shrink-0" />
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Total en billeteras hoy</p>
              <p className="text-base font-extrabold text-slate-900 dark:text-white font-mono">{money(totalDisponible)}</p>
            </div>
          </div>

          {/* Línea de tendencia del saldo: sube con entradas y baja con salidas */}
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="saldoFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563eb" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#2563eb" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b833" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} interval={Math.max(0, Math.floor(trend.length / 4) - 1)} minTickGap={12} />
                <YAxis tickFormatter={short} tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} domain={['auto', 'auto']} />
                <Tooltip content={<TrendTooltip money={money} />} />
                <Area type="monotone" dataKey="saldo" stroke="#2563eb" strokeWidth={2.5} fill="url(#saldoFill)" dot={<FlowDot />} activeDot={{ r: 5 }} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          {/* Leyenda de los puntos */}
          <div className="flex justify-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />Entró dinero</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-rose-500" />Salió dinero</span>
          </div>

          {/* Totales de los 3 meses */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 p-2.5 flex items-center gap-2">
              <ArrowDownCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] text-slate-500 dark:text-slate-400">Entradas 3 meses</p>
                <p className="font-bold font-mono text-slate-900 dark:text-white truncate">{money(totalIngresos)}</p>
              </div>
            </div>
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 p-2.5 flex items-center gap-2">
              <ArrowUpCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] text-slate-500 dark:text-slate-400">Salidas 3 meses</p>
                <p className="font-bold font-mono text-slate-900 dark:text-white truncate">{money(totalGastos)}</p>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- 2. Gastos por categoría ---------- */}
        <section className="w-full flex-shrink-0 snap-center p-4 space-y-3">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Últimos 30 días · Total {money(totalCategorias)}
          </p>
          {categories.length === 0 ? (
            empty('Sin gastos en los últimos 30 días.')
          ) : (
            <>
              {radarData.length >= 3 && (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={radarData} outerRadius="70%">
                      <PolarGrid stroke="#94a3b855" />
                      <PolarAngleAxis dataKey="label" tick={{ fontSize: 10, fill: '#94a3b8', fontWeight: 700 }} />
                      <Radar dataKey="total" name="Gasto" stroke="#2563eb" fill="#2563eb" fillOpacity={0.35} />
                      <Tooltip formatter={(v: number | string) => money(Number(v))} {...TOOLTIP_STYLE} />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              )}
              {/* Ranking de categorías */}
              <div className="space-y-2">
                {categories.map((c, i) => {
                  const Icon = getIconComponent(c.id);
                  const color = CATEGORY_COLORS[i % CATEGORY_COLORS.length];
                  return (
                    <div key={c.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 font-bold text-slate-800 dark:text-white min-w-0">
                          <Icon className="w-4 h-4 flex-shrink-0" />
                          <span className="truncate">{c.label}</span>
                        </span>
                        <span className="font-mono text-slate-600 dark:text-slate-300 flex-shrink-0">
                          {money(c.total)} · {c.percentage.toFixed(0)}%
                        </span>
                      </div>
                      <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${Math.max(c.percentage, 2)}%`, backgroundColor: color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* ---------- 3. Proporción del portafolio ---------- */}
        <section className="w-full flex-shrink-0 snap-center p-4 space-y-3">
          {port.items.length === 0 ? (
            empty('Agrega activos en Portafolio para ver su proporción.')
          ) : (
            <>
              <div className="h-52 relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={port.items} cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={3} dataKey="valorCOP" nameKey="label">
                      {port.items.map((entry: { color: string }, index: number) => (
                        <Cell key={index} fill={entry.color} stroke="#ffffff" strokeWidth={1.5} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: number | string) => money(Number(v))} {...TOOLTIP_STYLE} />
                  </PieChart>
                </ResponsiveContainer>
                {/* Total al centro de la torta */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[10px] text-slate-400">Total</span>
                  <span className="text-xs font-extrabold font-mono text-slate-900 dark:text-white">{short(port.totalPortafolio)}</span>
                </div>
              </div>
              <div className="space-y-1.5">
                {port.items.map((item: { id?: string; color: string; label: string; valorCOP: number; percentage: number }, i: number) => (
                  <div key={item.id || i} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="w-3 h-3 rounded-md flex-shrink-0" style={{ backgroundColor: item.color }} />
                      <span className="font-bold text-slate-800 dark:text-white truncate">{item.label}</span>
                    </span>
                    <span className="font-mono text-slate-600 dark:text-slate-300 flex-shrink-0">
                      {money(item.valorCOP)} · {item.percentage.toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Indicador de tarjetas (puntos) */}
      <div className="flex justify-center gap-2 pb-4">
        {SLIDES.map((s, i) => (
          <button
            key={s}
            type="button"
            aria-label={s}
            onClick={() => goTo(i)}
            className={`h-2 rounded-full transition-all ${i === active ? 'w-6 bg-blue-600' : 'w-2 bg-slate-300 dark:bg-slate-700'}`}
          />
        ))}
      </div>
    </div>
  );
};
