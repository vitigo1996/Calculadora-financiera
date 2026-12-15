// =============================================================
// Carrusel de Análisis: tres tarjetas que se deslizan a los lados
//  1. Análisis de finanzas: ingresos, gastos y ahorro del mes, con un diagnóstico y recomendaciones
//  2. Gastos del mes: las 5 categorías con más gasto (barras horizontales)
// Las dos primeras permiten cambiar entre el mes actual y el mes anterior.
//  3. Proporción del portafolio (torta isométrica)
// El carrusel es infinito: se puede deslizar sin fin hacia ambos lados.
// =============================================================
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFinance } from '../../../context/FinanceContext';
import { formatCurrency } from '../../../services/financeCalculations';
import { analyzeFinances, buildInsights, AnalysisMonth, Insight, getAnalysisPeriod } from '../../../services/financialAdvisorService';
import { Pie3D } from './Pie3D';
import { Wallet, PiggyBank, Landmark, Gauge, Coins, AlertTriangle, Home, Tv } from 'lucide-react';
import { getIconComponent } from '../../../components/ui/IconPicker';

const SLIDES = ['Análisis de finanzas', 'Gastos del mes', 'Portafolio'];

interface Props {
  totalDisponible: number; // Saldo total de billeteras en moneda base
}

export const AnalysisCarousel: React.FC<Props> = ({ totalDisponible }) => {
  const { data, summary, baseCurrency, hideBalances } = useFinance();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [selectedSlice, setSelectedSlice] = useState<number | null>(null); // Porción tocada en la torta

  // Se recalcula con la fecha actual cada vez que cambian los datos
  const now = new Date();
  const [month, setMonth] = useState<AnalysisMonth>('actual'); // Mes analizado: actual o anterior
  const analysis = useMemo(
    () => analyzeFinances(data, now, month),
    [data, month, now.toDateString()] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const categories = analysis.categorias;
  const port = summary.portafolio;

  const money = (v: number) => (hideBalances ? '••••••' : formatCurrency(v, baseCurrency));

  // Barras: las 5 categorías con más gasto del mes elegido (compras con tarjeta por su valor total, sin pagos a tarjetas); el ancho es relativo a la mayor
  const bars = categories.slice(0, 5);
  const maxBar = bars[0]?.total || 1;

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

  // ---------- Selector de mes (actual / anterior), compartido por Finanzas y Gastos del mes ----------
  const monthSwitch = (
    <div className="-mt-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl flex gap-1 border border-slate-200 dark:border-slate-700/60">
      {(['anterior', 'actual'] as AnalysisMonth[]).map(m => (
        <button
          key={m}
          type="button"
          onClick={() => setMonth(m)}
          className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-colors ${
            month === m ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          {getAnalysisPeriod(now, m).label}
          <span className={`ml-1 text-[10px] font-semibold ${month === m ? 'text-blue-100' : 'text-slate-400'}`}>
            {m === 'actual' ? 'actual' : 'anterior'}
          </span>
        </button>
      ))}
    </div>
  );

  // ---------- Análisis de finanzas: resumen y diagnóstico del mes ----------
  const a = analysis;
  const insights = buildInsights(a, money);
  const ICONS: Record<Insight['key'], React.ComponentType<{ className?: string }>> = {
    gastos: Wallet, ritmo: Gauge, ahorro: PiggyBank, deudas: Landmark, vivienda: Home, suscripciones: Tv, hormiga: Coins, mayor: AlertTriangle,
  };
  const TONE: Record<Insight['tone'], { icon: string; value: string }> = {
    good: { icon: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400', value: 'text-emerald-600 dark:text-emerald-400' },
    warn: { icon: 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400', value: 'text-amber-600 dark:text-amber-400' },
    bad: { icon: 'bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400', value: 'text-rose-600 dark:text-rose-400' },
    info: { icon: 'bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400', value: 'text-slate-800 dark:text-slate-100' },
  };

  // ----- Mapa de calor: el color de cada punto va de verde (bien) a amarillo y rojo (alerta) -----
  // Tono según el nivel 0…1; los puntos sin datos para evaluar quedan en azul.
  const hue = (score: number | null) => (score == null ? 217 : score <= 0.5 ? 150 - (score / 0.5) * 105 : 45 - ((score - 0.5) / 0.5) * 45);
  const heatVars = (score: number | null) => {
    const h = hue(score);
    const k = score ?? 0.15; // intensidad: más fuerte cuanto peor
    return {
      '--h-solid': `hsl(${h} 72% 44%)`,
      '--h-soft-l': `hsl(${h} 85% 95%)`,
      '--h-soft-d': `hsl(${h} 45% 14%)`,
      '--h-grad-l': `linear-gradient(90deg, hsl(${h} 85% 50% / 0.22), hsl(${h} 85% 50% / 0) 85%)`,
      '--h-grad-d': `linear-gradient(90deg, hsl(${h} 85% 50% / 0.28), hsl(${h} 85% 50% / 0) 85%)`,
      '--h-int-l': `hsl(${h} 85% 50% / ${0.07 + 0.25 * k})`,
      '--h-int-d': `hsl(${h} 85% 50% / ${0.1 + 0.3 * k})`,
    } as React.CSSProperties;
  };
  // Estilo: A = fondo suave, B = barra lateral con degradado, C = intensidad de calor, D = mosaico
  // (temporal: ?heat= permite comparar las opciones antes de elegir una)
  const heatStyle = ((new URLSearchParams(window.location.search).get('heat') || 'A') as 'A' | 'B' | 'C' | 'D');

  const insightBody = (it: Insight, light = false) => (
    <>
      <div className={light ? '' : 'flex items-baseline justify-between gap-2'}>
        <p className={`text-xs font-bold ${light ? 'text-white' : 'text-slate-800 dark:text-white'}`}>{it.title}</p>
        <span className={`font-mono font-bold flex-shrink-0 ${light ? 'block text-sm text-white' : `text-xs ${TONE[it.tone].value}`}`}>{it.value}</span>
      </div>
      <p className={`text-[11px] leading-snug mt-0.5 ${light ? 'text-white/90' : 'text-slate-600 dark:text-slate-300'}`}>{it.text}</p>
    </>
  );

  const renderInsights = () => {
    if (heatStyle === 'D') {
      return (
        <div className="grid grid-cols-2 gap-2">
          {insights.map(it => {
            const Icon = ICONS[it.key];
            return (
              <div key={it.key} style={heatVars(it.score)} className={`rounded-2xl p-2.5 bg-[var(--h-solid)] ${it.key === 'gastos' || it.key === 'ritmo' ? 'col-span-2' : ''}`}>
                <Icon className="w-4 h-4 text-white/90 mb-1" />
                {insightBody(it, true)}
              </div>
            );
          })}
        </div>
      );
    }
    const bg =
      heatStyle === 'A' ? 'bg-[var(--h-soft-l)] dark:bg-[var(--h-soft-d)]'
      : heatStyle === 'B' ? 'border-l-4 border-[var(--h-solid)] [background:var(--h-grad-l)] dark:[background:var(--h-grad-d)]'
      : 'bg-[var(--h-int-l)] dark:bg-[var(--h-int-d)]';
    return (
      <div className="space-y-2">
        {insights.map(it => {
          const Icon = ICONS[it.key];
          return (
            <div key={it.key} style={heatVars(it.score)} className={`flex gap-3 p-2.5 rounded-2xl ${bg}`}>
              <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 bg-[var(--h-solid)] text-white">
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">{insightBody(it)}</div>
            </div>
          );
        })}
      </div>
    );
  };

  const slideFinanzas = (
    <>
      {monthSwitch}

      {/* Resumen del mes: lo que entró y lo que se gastó */}
      <div className="grid grid-cols-2 gap-2 text-center rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 py-2.5 px-1">
        {[
          { label: 'Ingresos', value: a.ingresos, color: 'text-emerald-600 dark:text-emerald-400' },
          { label: 'Gastos', value: a.gastos, color: 'text-rose-600 dark:text-rose-400' },
        ].map(x => (
          <div key={x.label} className="min-w-0">
            <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">{x.label}</p>
            <p className={`text-[15px] font-extrabold font-mono tracking-tighter truncate ${x.color}`}>{money(x.value)}</p>
          </div>
        ))}
      </div>

      {/* Diagnóstico: cada punto con su dato, una recomendación corta y un fondo según su estado */}
      {renderInsights()}
    </>
  );

  // ---------- Gastos por categoría (lista de barras horizontales) ----------
  const slideCategorias = (
    <>
      {monthSwitch}
      {bars.length === 0 ? (
        empty('Aún no hay gastos en este mes.')
      ) : (
        <div className="space-y-3">
          {bars.map(c => (
            <div key={c.id} className="flex items-center gap-2.5">
              {/* Ícono de la categoría */}
              <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center flex-shrink-0">
                {React.createElement(getIconComponent(c.id), { className: 'w-4 h-4' })}
              </div>
              <div className="flex-1 min-w-0">
                {/* Nombre y valor */}
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-800 dark:text-white truncate">{c.label}</span>
                  <span className="font-mono font-bold text-slate-700 dark:text-slate-200 flex-shrink-0">{money(c.total)}</span>
                </div>
                {/* Barra proporcional a la categoría con más gasto */}
                <div className="mt-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full rounded-full bg-blue-600 dark:bg-blue-500" style={{ width: `${Math.max(3, (c.total / maxBar) * 100)}%` }} />
                </div>
              </div>
            </div>
          ))}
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

  const slides = [slideFinanzas, slideCategorias, slidePortafolio];
  const track = [slides[N - 1], ...slides, slides[0]];

  return (
    <div>
      {/* Título de la tarjeta visible */}
      <div className="px-4 pt-3 flex items-center justify-between gap-2 min-h-[30px]">
        <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide truncate">
          {SLIDES[active]}
        </p>
      </div>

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
