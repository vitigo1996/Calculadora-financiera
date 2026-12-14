// =============================================================
// Carrusel de Análisis: tres tarjetas que se deslizan a los lados
//  1. Análisis de finanzas: indicadores del mes y consejos
//  2. Gastos por categoría (barras horizontales, mes en curso)
//  3. Proporción del portafolio (torta isométrica)
// El carrusel es infinito: se puede deslizar sin fin hacia ambos lados.
// =============================================================
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Lightbulb, XCircle } from 'lucide-react';
import { useFinance } from '../../../context/FinanceContext';
import { formatCurrency } from '../../../services/financeCalculations';
import { getMonthCategorySpending } from '../../../services/analyticsService';
import { analyzeFinances, InsightTone, BudgetRule, INSIGHT_SECTIONS } from '../../../services/financialAdvisorService';
import { CustomSelect } from '../../../components/ui/CustomSelect';
import { Pie3D } from './Pie3D';
import { getIconComponent } from '../../../components/ui/IconPicker';

const SLIDES = ['Análisis de finanzas', 'Gastos del mes por categoría', 'Portafolio'];

// Estilo de cada tipo de consejo: ícono y colores
const TONE_STYLE: Record<InsightTone, { icon: React.ComponentType<{ className?: string }>; box: string; iconCls: string }> = {
  bad: { icon: XCircle, box: 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60', iconCls: 'text-rose-600 dark:text-rose-400' },
  warn: { icon: AlertTriangle, box: 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/60', iconCls: 'text-amber-600 dark:text-amber-400' },
  tip: { icon: Lightbulb, box: 'bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-900/60', iconCls: 'text-blue-600 dark:text-blue-400' },
  good: { icon: CheckCircle2, box: 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60', iconCls: 'text-emerald-600 dark:text-emerald-400' },
};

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
  const categories = useMemo(() => getMonthCategorySpending(data, now, false), [data, now.toDateString()]); // eslint-disable-line react-hooks/exhaustive-deps
  const port = summary.portafolio;

  const money = (v: number) => (hideBalances ? '••••••' : formatCurrency(v, baseCurrency));

  // Barras: hasta 8 categorías con más gasto; el ancho es relativo a la mayor
  const bars = useMemo(() => categories.slice(0, 8), [categories]);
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

  // ---------- Análisis de finanzas: indicadores y consejos ----------
  // Tipo de presupuesto para el análisis (preferencia guardada en el dispositivo)
  const [budgetRule, setBudgetRule] = useState<BudgetRule>(() => {
    try { return (localStorage.getItem('analisis_regla') as BudgetRule) || 'ninguno'; } catch { return 'ninguno'; }
  });
  const changeRule = (r: BudgetRule) => {
    setBudgetRule(r);
    try { localStorage.setItem('analisis_regla', r); } catch { /* sin almacenamiento */ }
  };

  const analysis = useMemo(
    () => analyzeFinances(data, money, now),
    [data, hideBalances, baseCurrency, now.toDateString()] // eslint-disable-line react-hooks/exhaustive-deps
  );
  // Barra de la regla 50/30/20: valor real contra la meta
  const ruleBar = (label: string, value: number, meta: number, color: string, overIsBad: boolean) => {
    const fuera = overIsBad ? value > meta * 1.1 : value < meta * 0.85;
    return (
      <div>
        <div className="flex justify-between text-[11px]">
          <span className="font-bold text-slate-700 dark:text-slate-200">{label}</span>
          <span className={`font-mono font-bold ${fuera ? 'text-rose-600 dark:text-rose-400' : 'text-slate-600 dark:text-slate-300'}`}>
            {Math.round(value)}% <span className="font-sans font-semibold text-slate-400">/ {meta}%</span>
          </span>
        </div>
        <div className="relative mt-1 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div className="h-full rounded-full" style={{ width: `${Math.min(100, value)}%`, backgroundColor: color }} />
          {/* Marca de la meta */}
          <div className="absolute top-0 h-full w-0.5 bg-slate-900/60 dark:bg-white/70" style={{ left: `${meta}%` }} />
        </div>
      </div>
    );
  };

  const slideFinanzas = (
    <>
      {/* Periodo analizado: mes anterior hasta el día 14; mes actual desde el 15 */}
      <p className="text-[11px] text-slate-500 dark:text-slate-400 -mt-1">
        Periodo: <span className="font-bold text-slate-700 dark:text-slate-200">{analysis.periodLabel}</span>
      </p>

      {/* Regla de presupuesto elegida (por ahora solo 50/30/20) */}
      {budgetRule === '50-30-20' && (
        analysis.regla ? (
          <div className={`rounded-2xl border p-3 space-y-2 ${TONE_STYLE[analysis.regla.tone].box}`}>
            <p className="text-xs font-extrabold text-slate-900 dark:text-white">Regla 50/30/20</p>
            {ruleBar('Necesidades', analysis.regla.necesidades, 50, '#3b82f6', true)}
            {ruleBar('Gustos', analysis.regla.gustos, 30, '#f59e0b', true)}
            {ruleBar('Ahorro e inversión', analysis.regla.ahorro, 20, '#10b981', false)}
            <p className="text-[11px] leading-snug text-slate-600 dark:text-slate-300">{analysis.regla.resumen}</p>
          </div>
        ) : (
          <p className="text-[11px] text-slate-400">La regla 50/30/20 necesita ingresos registrados en el periodo.</p>
        )
      )}

      {/* Observaciones agrupadas por sección */}
      {analysis.insights.length === 0 ? (
        empty('Registra ingresos y gastos para ver el análisis de tu dinero.')
      ) : (
        <div className="space-y-3">
          {INSIGHT_SECTIONS.map(section => {
            const items = analysis.insights.filter(i => i.section === section);
            if (items.length === 0) return null;
            return (
              <div key={section} className="space-y-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500">{section}</p>
                {items.map(ins => {
                  const st = TONE_STYLE[ins.tone];
                  const Icon = st.icon;
                  return (
                    <div key={ins.id} className={`rounded-2xl border p-3 flex gap-2.5 ${st.box}`}>
                      <Icon className={`w-5 h-5 flex-shrink-0 mt-0.5 ${st.iconCls}`} />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-slate-900 dark:text-white">{ins.title}</p>
                        <p className="text-[11px] leading-snug text-slate-600 dark:text-slate-300 mt-0.5">{ins.text}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </>
  );

  // ---------- Gastos por categoría (lista de barras horizontales) ----------
  const slideCategorias = (
    <>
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
                  <span className="font-mono font-bold text-slate-700 dark:text-slate-200 flex-shrink-0">
                    {money(c.total)} <span className="text-[10px] font-sans font-semibold text-slate-400">{c.percentage.toFixed(0)}%</span>
                  </span>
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
        {/* Selector del tipo de presupuesto (solo en Análisis de finanzas) */}
        {active === 0 && (
          <CustomSelect
            value={budgetRule}
            onChange={changeRule}
            fullWidth={false}
            size="sm"
            title="Tipo de presupuesto"
            options={[
              { value: 'ninguno', label: 'Sin regla' },
              { value: '50-30-20', label: '50/30/20' },
            ]}
          />
        )}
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
