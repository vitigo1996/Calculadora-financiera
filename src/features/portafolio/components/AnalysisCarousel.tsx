// =============================================================
// Carrusel de Análisis: tres tarjetas que se deslizan a los lados
//  1. Tendencia del saldo en billeteras (último mes)
//  2. Gastos por categoría (araña/radar, 7 principales, últimos 30 días)
//  3. Proporción del portafolio (torta isométrica)
// El carrusel es infinito: se puede deslizar sin fin hacia ambos lados.
// =============================================================
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
  ResponsiveContainer, Tooltip
} from 'recharts';
import { Wallet } from 'lucide-react';
import { useFinance } from '../../../context/FinanceContext';
import { formatCurrency } from '../../../services/financeCalculations';
import { getCategorySpending, getBalanceTrend, BalancePoint } from '../../../services/analyticsService';
import { Pie3D } from './Pie3D';
import { getIconComponent } from '../../../components/ui/IconPicker';

const SLIDES = ['Saldo en billeteras · último mes', 'Gastos por categoría', 'Portafolio'];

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
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null); // Categoría tocada en el radar
  const [selectedSlice, setSelectedSlice] = useState<number | null>(null); // Porción tocada en la torta

  // Se recalcula con la fecha actual cada vez que cambian los datos
  const now = new Date();
  const trend = useMemo(() => getBalanceTrend(data, totalDisponible, now, 30), [data, totalDisponible, now.toDateString()]); // eslint-disable-line react-hooks/exhaustive-deps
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

  // Radar con las 7 categorías con más gasto; se completa a 3 ejes si hay menos
  const radarData = useMemo(() => {
    const d = categories.slice(0, 7).map(c => ({ id: c.id, label: c.label, total: c.total }));
    while (d.length > 0 && d.length < 3) d.push({ id: '', label: '', total: 0 });
    return d;
  }, [categories]);
  const selectedCat = radarData.find(c => c.id && c.id === selectedCategory) || null;
  // Alterna la categoría seleccionada (por id)
  const toggleCategory = (id: string) => id && setSelectedCategory(selectedCategory === id ? null : id);

  // ----- Desplazamiento infinito -----
  // La pista tiene un clon a cada extremo; al llegar a un clon se salta
  // sin animación a la tarjeta real equivalente.
  const N = SLIDES.length;
  const settleTimer = useRef<number | undefined>(undefined);

  // Coloca la pista en una posición sin animación
  const jumpTo = (pos: number) => {
    const el = scrollRef.current;
    if (!el) return;
    el.style.scrollSnapType = 'none';
    el.scrollLeft = pos * el.clientWidth;
    // Se restaura el ajuste en el siguiente cuadro
    requestAnimationFrame(() => { el.style.scrollSnapType = ''; });
  };

  // Al montar (y al cambiar el tamaño) se ubica en la primera tarjeta real
  useLayoutEffect(() => {
    jumpTo(1);
    const onResize = () => jumpTo(activeRef.current + 1);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const activeRef = useRef(0);
  const onScroll = () => {
    const el = scrollRef.current;
    if (!el || el.clientWidth === 0) return;
    const pos = Math.round(el.scrollLeft / el.clientWidth);
    const real = (pos - 1 + N) % N;
    activeRef.current = real;
    setActive(real);
    // Cuando el deslizamiento termina sobre un clon, salta a la tarjeta real
    window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => {
      const p = Math.round(el.scrollLeft / el.clientWidth);
      if (p === 0) jumpTo(N);
      else if (p === N + 1) jumpTo(1);
    }, 120);
  };

  // Salta a una tarjeta al tocar su punto
  const goTo = (i: number) => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ left: (i + 1) * el.clientWidth, behavior: 'smooth' });
  };

  const empty = (text: string) => (
    <div className="h-48 flex items-center justify-center text-center text-xs text-slate-400 dark:text-slate-500 px-6">{text}</div>
  );

  // ---------- Tendencia del saldo en billeteras ----------
  const slideSaldo = (
    <>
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
    </>
  );

  // ---------- Gastos por categoría (gráfica de araña) ----------
  const slideCategorias = (
    <>
      {categories.length === 0 ? (
        empty('Sin gastos en los últimos 30 días.')
      ) : (
        <div>
          {/* Valor de la categoría tocada */}
          <div className="h-9 flex items-center justify-center">
            {selectedCat ? (
              <div className="flex items-center gap-2 rounded-full bg-blue-600 text-white px-3 py-1.5 text-xs font-bold shadow-sm animate-fadeIn">
                {React.createElement(getIconComponent(selectedCat.id), { className: 'w-4 h-4' })}
                <span>{selectedCat.label}</span>
                <span className="font-mono">{money(selectedCat.total)}</span>
              </div>
            ) : (
              <span className="text-[11px] text-slate-400 dark:text-slate-500">Toca una categoría para ver cuánto gastaste</span>
            )}
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} outerRadius="68%">
                <PolarGrid stroke="#94a3b855" />
                {/* Nombres de categoría: al tocarlos se muestra su valor */}
                <PolarAngleAxis
                  dataKey="label"
                  tick={(props: { x: number; y: number; textAnchor: 'start' | 'middle' | 'end'; payload: { value: string; index: number } }) => {
                    const { x, y, textAnchor, payload } = props;
                    const item = radarData[payload.index];
                    if (!item || !item.id) return <g />;
                    const isSel = item.id === selectedCategory;
                    return (
                      <text
                        x={x}
                        y={y}
                        textAnchor={textAnchor}
                        dominantBaseline="central"
                        fontSize={11}
                        fontWeight={800}
                        fill={isSel ? '#3b82f6' : '#94a3b8'}
                        style={{ cursor: 'pointer' }}
                        onClick={() => toggleCategory(item.id)}
                      >
                        {payload.value}
                      </text>
                    );
                  }}
                />
                {/* Regla: escala de valores entre los dos primeros ejes para no tapar nombres */}
                <PolarRadiusAxis
                  angle={90 - 180 / radarData.length}
                  orientation="middle"
                  tickCount={5}
                  tickFormatter={(v: number) => (v > 0 ? short(v) : '')}
                  tick={{ fontSize: 9, fill: '#94a3b8', fontWeight: 700 }}
                  axisLine={{ stroke: '#64748b88' }}
                  domain={[0, 'auto']}
                />
                {/* Área de gasto; cada vértice también se puede tocar */}
                <Radar
                  dataKey="total"
                  name="Gasto"
                  stroke="#2563eb"
                  strokeWidth={2}
                  fill="#2563eb"
                  fillOpacity={0.35}
                  isAnimationActive={false}
                  dot={(props: { cx: number; cy: number; index: number }) => {
                    const item = radarData[props.index];
                    if (!item || !item.id) return <g key={props.index} />;
                    const isSel = item.id === selectedCategory;
                    return (
                      <circle
                        key={props.index}
                        cx={props.cx}
                        cy={props.cy}
                        r={isSel ? 6 : 4}
                        fill={isSel ? '#f59e0b' : '#2563eb'}
                        stroke="#ffffff"
                        strokeWidth={1.5}
                        style={{ cursor: 'pointer' }}
                        onClick={() => toggleCategory(item.id)}
                      />
                    );
                  }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </>
  );

  // ---------- Proporción del portafolio (torta isométrica) ----------
  const slidePortafolio = (
    <>
      {port.items.length === 0 ? (
        empty('Agrega activos en Portafolio para ver su proporción.')
      ) : (
        <>
          <Pie3D
            slices={port.items.map((it: { label: string; valorCOP: number; color: string }) => ({ label: it.label, value: it.valorCOP, color: it.color }))}
            selected={selectedSlice}
            onSelect={setSelectedSlice}
          />
          <p className="text-center text-[11px] text-slate-500 dark:text-slate-400 -mt-1">
            Total <span className="font-bold font-mono text-slate-900 dark:text-white">{money(port.totalPortafolio)}</span>
          </p>
          <div className="space-y-1.5">
            {port.items.map((item: { id?: string; color: string; label: string; valorCOP: number; percentage: number }, i: number) => (
              <button
                type="button"
                key={item.id || i}
                onClick={() => setSelectedSlice(selectedSlice === i ? null : i)}
                className={`w-full flex items-center justify-between text-xs rounded-xl px-2 py-1.5 transition-colors ${selectedSlice === i ? 'bg-slate-100 dark:bg-slate-800' : ''}`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-3 h-3 rounded-md flex-shrink-0" style={{ backgroundColor: item.color }} />
                  <span className="font-bold text-slate-800 dark:text-white truncate">{item.label}</span>
                </span>
                <span className="font-mono text-slate-600 dark:text-slate-300 flex-shrink-0">
                  {money(item.valorCOP)} · {item.percentage.toFixed(1)}%
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );

  const slides = [slideSaldo, slideCategorias, slidePortafolio];
  const track = [slides[N - 1], ...slides, slides[0]];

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
        className="flex overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {/* Pista: [clon de la última, ...tarjetas, clon de la primera] para deslizar sin fin */}
        {track.map((slide, i) => (
          <section key={i} className="w-full flex-shrink-0 snap-center snap-always p-4 space-y-3">
            {slide}
          </section>
        ))}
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
