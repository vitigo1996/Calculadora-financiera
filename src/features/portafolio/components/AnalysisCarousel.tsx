// =============================================================
// Carrusel de Análisis: tres tarjetas que se deslizan a los lados
//  1. Análisis de finanzas: gastos sobre el sueldo e indicadores del periodo
//  2. Gastos del mes: las 5 categorías con más gasto, con compras con tarjeta y sin pagos a tarjetas (barras horizontales)
//  3. Proporción del portafolio (torta isométrica)
// El carrusel es infinito: se puede deslizar sin fin hacia ambos lados.
// =============================================================
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFinance } from '../../../context/FinanceContext';
import { formatCurrency } from '../../../services/financeCalculations';
import { getMonthCategorySpending } from '../../../services/analyticsService';
import { analyzeFinances, MONTHS } from '../../../services/financialAdvisorService';
import { Pie3D } from './Pie3D';
import { ArrowDownLeft, PiggyBank, Scale, CalendarDays, TrendingUp, TrendingDown, Trophy, CreditCard, Landmark, Receipt } from 'lucide-react';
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
  const categories = useMemo(() => getMonthCategorySpending(data, now, true), [data, now.toDateString()]); // eslint-disable-line react-hooks/exhaustive-deps
  const port = summary.portafolio;

  const money = (v: number) => (hideBalances ? '••••••' : formatCurrency(v, baseCurrency));

  // Barras: las 5 categorías con más gasto este mes (compras con tarjeta por su valor total, sin pagos a tarjetas); el ancho es relativo a la mayor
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

  // ---------- Análisis de finanzas: resumen del periodo ----------
  const analysis = useMemo(
    () => analyzeFinances(data, now),
    [data, now.toDateString()] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const pct = (v: number) => `${Math.round(v)}%`;
  type Insight = { icon: React.ComponentType<{ className?: string }>; title: string; detail: string; value: string; tone?: 'good' | 'bad' };
  const a = analysis;
  const insights: Insight[] = [];
  insights.push({
    icon: ArrowDownLeft, title: 'Ingresos', value: money(a.ingresos),
    detail: a.pctIngresosGastado != null ? `Gastaste el ${pct(a.pctIngresosGastado)} de lo que entró` : 'Sin ingresos registrados',
  });
  insights.push({
    icon: PiggyBank, title: 'Ahorro e inversión', value: money(a.ahorrado), tone: a.ahorrado > 0 ? 'good' : a.ahorrado < 0 ? 'bad' : undefined,
    detail: a.tasaAhorro != null ? `${pct(a.tasaAhorro)} de tus ingresos (meta sana: 20%)` : 'Transferencias al portafolio',
  });
  insights.push({
    icon: Scale, title: 'Balance', value: money(a.balance), tone: a.balance >= 0 ? 'good' : 'bad',
    detail: a.balance >= 0 ? 'Lo que quedó tras gastos y ahorro' : 'Salió más dinero del que entró',
  });
  insights.push({
    icon: CalendarDays, title: 'Gasto diario', value: money(a.promedioDiario),
    detail: a.proyeccion != null ? `A este ritmo cierras el mes en ${money(a.proyeccion)}` : 'Promedio por día del mes',
  });
  if (a.mesAnterior.variacion != null) {
    const up = a.mesAnterior.variacion > 0;
    insights.push({
      icon: up ? TrendingUp : TrendingDown, title: `Frente a ${a.mesAnterior.label}`, tone: up ? 'bad' : 'good',
      value: `${up ? '+' : ''}${pct(a.mesAnterior.variacion)}`,
      detail: `${a.partial ? 'Mismos días: ' : ''}${money(a.mesAnterior.gastos)} gastados`,
    });
  }
  if (a.topCategoria) {
    insights.push({ icon: Trophy, title: a.topCategoria.label, value: money(a.topCategoria.total), detail: `Tu mayor gasto: ${pct(a.topCategoria.pct)} del total` });
  }
  if (a.tarjetas > 0) {
    insights.push({ icon: CreditCard, title: 'Con tarjeta de crédito', value: money(a.tarjetas), detail: `${pct((a.tarjetas / a.gastos) * 100)} de tus gastos` });
  }
  if (a.pagosDeudas > 0) {
    insights.push({ icon: Landmark, title: 'Pagos a deudas', value: money(a.pagosDeudas), detail: `${pct((a.pagosDeudas / a.gastos) * 100)} de tus gastos` });
  }
  if (a.mayorGasto) {
    insights.push({ icon: Receipt, title: 'Gasto más grande', value: money(a.mayorGasto.amount), detail: a.mayorGasto.name });
  }

  const slideFinanzas = (
    <>
      <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200 -mt-1">{analysis.periodLabel}</p>
      {/* Total de gastos: porcentaje del sueldo bruto configurado que se ha gastado */}
      <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 p-3 space-y-2">
        <div className="flex items-baseline justify-between">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Total de gastos</span>
          {analysis.pctSueldoGastado != null && (
            <span className="text-base font-extrabold text-rose-600 dark:text-rose-400">{Math.round(analysis.pctSueldoGastado)}%</span>
          )}
        </div>
        {analysis.pctSueldoGastado != null ? (
          <>
            <div className="h-3 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-700">
              <div className="h-full rounded-full bg-rose-500" style={{ width: `${Math.min(100, analysis.pctSueldoGastado)}%` }} />
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">del sueldo gastado</p>
          </>
        ) : (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Configura tu sueldo en Ajustes para ver qué porcentaje has gastado.</p>
        )}
      </div>

      {/* Indicadores del periodo: cortos y basados en lo registrado */}
      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {insights.map(it => (
          <div key={it.title} className="flex items-center gap-3 py-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center flex-shrink-0">
              <it.icon className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-slate-800 dark:text-white">{it.title}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{it.detail}</p>
            </div>
            <span className={`text-sm font-mono font-bold flex-shrink-0 ${it.tone === 'good' ? 'text-emerald-600 dark:text-emerald-400' : it.tone === 'bad' ? 'text-rose-600 dark:text-rose-400' : 'text-slate-800 dark:text-slate-100'}`}>
              {it.value}
            </span>
          </div>
        ))}
      </div>
    </>
  );

  // ---------- Gastos por categoría (lista de barras horizontales) ----------
  const slideCategorias = (
    <>
      <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200 -mt-1">{MONTHS[now.getMonth()]}</p>
      {bars.length === 0 ? (
        empty('Aún no hay gastos este mes.')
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
