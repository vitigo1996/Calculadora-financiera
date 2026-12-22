// =============================================================
// Carrusel de Análisis: tres tarjetas que se deslizan a los lados
//  1. Análisis de finanzas: fila de gráficos (presupuesto 50/30/20, ritmo,
//     ahorro y deudas) con lo registrado; al tocar uno se abre su análisis
//  2. Gastos del mes: las 5 categorías con más gasto (barras horizontales)
//  3. Proporción del portafolio (torta isométrica)
// Las dos primeras permiten cambiar entre el mes actual y el mes anterior.
// El carrusel es infinito: se puede deslizar sin fin hacia ambos lados.
// =============================================================
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFinance } from '../../../context/FinanceContext';
import { formatCurrency } from '../../../services/financeCalculations';
import { analyzeFinances, AnalysisMonth, Status, Seccion, getAnalysisPeriod } from '../../../services/financialAdvisorService';
import { Pie3D } from './Pie3D';
import { CheckCircle2, Circle } from 'lucide-react';
import { getIconComponent } from '../../../components/ui/IconPicker';
import { textoPresupuesto, textoRitmo, textoAhorro, textoDeudas, textoCategorias, textoPortafolio, Frase, Tono } from './textosAnalisis';

const SLIDES = ['Análisis de finanzas', 'Gastos del mes', 'Portafolio'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Título de la tarjeta visible (lo muestra el encabezado de la sección) */
export const tituloTarjeta = (i: number) => (i === 0 ? 'Análisis' : SLIDES[i]);

export const AnalysisCarousel: React.FC<{ onActiva?: (i: number) => void }> = ({ onActiva }) => {
  const { data, summary, baseCurrency, hideBalances } = useFinance();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [selectedSlice, setSelectedSlice] = useState<number | null>(null); // Porción tocada en la torta

  // Se recalcula con la fecha actual cada vez que cambian los datos
  const now = new Date();
  const [month, setMonth] = useState<AnalysisMonth>('actual'); // Mes analizado: actual o anterior
  const [open, setOpen] = useState<'presupuesto' | 'ritmo' | 'ahorro' | 'deudas'>('presupuesto'); // Siempre hay un análisis visible
  const analysis = useMemo(
    () => analyzeFinances(data, now, month),
    [data, month, now.toDateString()] // eslint-disable-line react-hooks/exhaustive-deps
  );
  // El portafolio se analiza siempre con el mes en curso (no tiene selector de mes)
  const analisisActual = useMemo(
    () => (month === 'actual' ? analysis : analyzeFinances(data, now, 'actual')),
    [analysis, data, month, now.toDateString()] // eslint-disable-line react-hooks/exhaustive-deps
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
    onActiva?.(real);
    // Cuando el deslizamiento termina sobre un clon, salta a la tarjeta real
    window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => {
      const p = Math.round(el.scrollLeft / el.clientWidth);
      if (p === 0) jumpTo(N);
      else if (p === N + 1) jumpTo(1);
    }, 120);
  };

  // Alto: el de la tarjeta visible, que crece con su contenido (solo se desplaza la pantalla
  // principal). Como mínimo llena lo que deja la pantalla debajo de la barra de saldos y del
  // título, para que al bajar hasta el final no quede espacio vacío.
  const rootRef = useRef<HTMLDivElement>(null);
  const sectionsRef = useRef<(HTMLElement | null)[]>([]);
  const [minAlto, setMinAlto] = useState(360);
  const [alto, setAlto] = useState<number | undefined>(undefined);
  useLayoutEffect(() => {
    const medir = () => {
      const root = rootRef.current;
      const pista = scrollRef.current;
      const titulo = root?.parentElement?.previousElementSibling as HTMLElement | null;
      if (!root || !pista || !titulo) return;
      const barra = document.querySelector<HTMLElement>('[data-barra-saldos]')?.offsetHeight || 0;
      // Lo que ocupa la página desde el título de la sección hasta el final, sin las tarjetas
      const resto = document.documentElement.scrollHeight - (titulo.getBoundingClientRect().top + window.scrollY) - pista.offsetHeight;
      setMinAlto(Math.max(360, Math.floor(window.innerHeight - barra - resto)));
    };
    medir();
    window.addEventListener('resize', medir);
    return () => window.removeEventListener('resize', medir);
  }, []);
  useEffect(() => {
    const el = sectionsRef.current[active + 1];
    if (!el) return;
    const medir = () => setAlto(el.offsetHeight);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [active]);

  // Salta a una tarjeta al tocar su punto
  const goTo = (i: number) => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ left: (i + 1) * el.clientWidth, behavior: 'smooth' });
  };

  // Texto de análisis al pie de cada gráfico: un emoji por el tono de cada frase y las cifras coloreadas
  const EMOJI: Record<Tono, string> = { bien: '✅', alerta: '⚠️', mal: '🔴', info: '📊', consejo: '💡' };
  const COLOR_CIFRA: Record<string, string> = {
    '+': 'text-emerald-600 dark:text-emerald-400',
    '-': 'text-rose-600 dark:text-rose-400',
    '!': 'text-amber-600 dark:text-amber-400',
    '=': 'text-slate-900 dark:text-white',
  };
  const pintar = (texto: string) => texto.split(/(⟦[+\-!=][^⟧]*⟧)/).map((parte, i) => {
    const m = parte.match(/^⟦([+\-!=])([^⟧]*)⟧$/);
    return m ? <span key={i} className={`font-bold ${COLOR_CIFRA[m[1]]}`}>{m[2]}</span> : parte;
  });
  const nota = (frases: Frase[]) => frases.length === 0 ? null : (
    <div className="pt-2.5 border-t border-slate-200 dark:border-slate-700/60 space-y-2">
      {frases.map((fr, i) => (
        <p key={i} className="flex gap-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
          <span aria-hidden className="flex-shrink-0">{EMOJI[fr.tono]}</span>
          <span>{pintar(fr.texto)}</span>
        </p>
      ))}
    </div>
  );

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

  // ---------- Análisis de finanzas ----------
  const a = analysis;
  const sinBase = a.ingresoBase <= 0;

  const pctLabel = (v: number) =>
    Math.abs(v) >= 1000 ? '>999%' : `${Math.abs(v) >= 10 ? Math.round(v) : v.toLocaleString('es-CO', { maximumFractionDigits: 1 })}%`;

  const STATUS_COLOR: Record<Status, string> = { good: '#10b981', warn: '#f59e0b', bad: '#e11d48', info: '#3b82f6' };
  const STATUS_TEXT: Record<Status, string> = {
    good: 'text-emerald-600 dark:text-emerald-400',
    warn: 'text-amber-600 dark:text-amber-400',
    bad: 'text-rose-600 dark:text-rose-400',
    info: 'text-blue-600 dark:text-blue-400',
  };
  // Grupos del método 50/30/20: el mismo color en el anillo y en el punto de su título
  const GRUPOS: { k: Seccion; label: string; color: string }[] = [
    { k: 'fijos', label: 'Necesidades y gastos fijos', color: '#8b5cf6' },
    { k: 'variables', label: 'Gastos variables', color: '#f59e0b' },
    { k: 'ahorro', label: 'Ahorro e inversión', color: '#10b981' },
  ];
  const R = 30;
  const CIRC = 2 * Math.PI * R;

  // ----- Presupuesto: anillo con la parte de los ingresos del mes en cada grupo -----
  const p = a.presupuesto;
  const escalaAnillo = Math.max(a.ingresoBase, p.total); // El anillo completo son los ingresos (o lo usado, si lo pasa)
  const ringPresupuesto = (size: number) => {
    const grande = size > 60;
    const centro = hideBalances ? '•••' : grande ? money(a.ingresoBase) : compacto(a.ingresoBase);
    let offset = 0;
    return (
      <svg width={size} height={size} viewBox="0 0 74 74" className="text-slate-900 dark:text-white flex-shrink-0">
        <circle cx="37" cy="37" r={R} fill="none" strokeWidth="9" className="stroke-slate-200 dark:stroke-slate-700" />
        {GRUPOS.map(g => {
          const len = escalaAnillo > 0 ? (p.secciones[g.k].monto / escalaAnillo) * CIRC : 0;
          const el = len > 0 ? (
            <circle key={g.k} cx="37" cy="37" r={R} fill="none" stroke={g.color} strokeWidth="9"
              strokeDasharray={`${len} ${CIRC}`} strokeDashoffset={-offset} transform="rotate(-90 37 37)" />
          ) : null;
          offset += len;
          return el;
        })}
        <text x="37" y={grande ? 38 : 41} textAnchor="middle" fontSize={grande ? (centro.length > 10 ? 7.5 : 8.5) : 13} fontWeight="800" fill="currentColor">{centro}</text>
        {grande && <text x="37" y="47" textAnchor="middle" fontSize="6.5" className="fill-slate-500 dark:fill-slate-400">ingresos</text>}
      </svg>
    );
  };

  // ----- Ritmo: ingresos y gastos acumulados día a día -----
  const r = a.ritmo;
  // dias: días que abarca el eje (el mes completo, o solo los transcurridos en la miniatura)
  const lineas = (W: number, H: number, grosor: number, dias: number) => {
    const max = Math.max(1, ...r.ingresosAcum, ...r.gastosAcum);
    const x = (i: number) => (dias > 1 ? (i / (dias - 1)) * W : 0);
    const y = (v: number) => H - (v / max) * (H - grosor);
    const line = (arr: number[]) => arr.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    return (
      <>
        <line x1="0" y1={H} x2={W} y2={H} strokeWidth="1" className="stroke-slate-200 dark:stroke-slate-700" />
        <polyline points={line(r.ingresosAcum)} fill="none" stroke="#10b981" strokeWidth={grosor} strokeLinejoin="round" strokeLinecap="round" />
        <polyline points={line(r.gastosAcum)} fill="none" stroke="#e11d48" strokeWidth={grosor} strokeLinejoin="round" strokeLinecap="round" />
      </>
    );
  };
  // Regla del gráfico de ritmo: valores redondos hasta el máximo acumulado
  const maxRitmo = Math.max(1, ...r.ingresosAcum, ...r.gastosAcum);
  const escalaRitmo = (() => {
    const bruto = maxRitmo / 3;
    const pot = 10 ** Math.floor(Math.log10(bruto));
    const m = bruto / pot;
    const paso = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * pot;
    const out: number[] = [];
    for (let v = paso; v <= maxRitmo * 1.0001; v += paso) out.push(v);
    return out;
  })();
  const compacto = (v: number) => {
    if (hideBalances) return '•••';
    if (v >= 1e6) return `$${(v / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 1 })}M`;
    if (v >= 1e3) return `$${Math.round(v / 1e3)}k`;
    return `$${Math.round(v)}`;
  };
  const EJE = 38;
  const mes = MESES_CORTOS[new Date(now.getFullYear(), now.getMonth() - (month === 'actual' ? 0 : 1), 1).getMonth()];

  // ----- Ahorro: batería vertical que se llena al llegar a la meta (20% de los ingresos del mes) -----
  const h = a.ahorro;
  const carga = h.meta > 0 ? Math.min(100, Math.max(0, (h.pct / h.meta) * 100)) : 0;
  const bateria = (
    <svg width="28" height="46" viewBox="0 0 28 46" className="flex-shrink-0">
      <rect x="9" y="0" width="10" height="5" rx="1.5" className="fill-slate-300 dark:fill-slate-600" />
      <rect x="2" y="5" width="24" height="39" rx="5" fill="none" strokeWidth="3" className="stroke-slate-300 dark:stroke-slate-600" />
      {carga > 0 && <rect x="6" y={9 + (31 * (100 - carga)) / 100} width="16" height={(31 * carga) / 100} rx="2.5" fill={STATUS_COLOR[h.status]} />}
    </svg>
  );
  const bateriaHorizontal = (
    <svg width="64" height="30" viewBox="0 0 64 30" className="flex-shrink-0">
      <rect x="1.5" y="1.5" width="55" height="27" rx="6" fill="none" strokeWidth="3" className="stroke-slate-300 dark:stroke-slate-600" />
      <rect x="58" y="9" width="5" height="12" rx="1.5" className="fill-slate-300 dark:fill-slate-600" />
      {carga > 0 && <rect x="5.5" y="5.5" width={(47 * carga) / 100} height="19" rx="3" fill={STATUS_COLOR[h.status]} />}
    </svg>
  );

  // ----- Deudas: un check por deuda por pagar -----
  const d = a.deudas;
  const checks = d.total === 0 ? (
    <span className="text-sm font-bold text-slate-400 dark:text-slate-500">—</span>
  ) : (
    <div className="flex flex-wrap justify-center gap-1 max-w-[56px]">
      {d.items.slice(0, 6).map((it, i) => it.pagada
        ? <CheckCircle2 key={i} className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
        : <Circle key={i} className="w-4 h-4 text-slate-300 dark:text-slate-600" />)}
      {d.total > 6 && <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">+{d.total - 6}</span>}
    </div>
  );

  // ----- Detalle de cada gráfico -----
  type Panel = 'presupuesto' | 'ritmo' | 'ahorro' | 'deudas';
  const kpi = (label: string, value: string, color = 'text-slate-900 dark:text-white', sub?: string) => (
    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1.5 min-w-0">
      <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`text-xs font-bold font-mono truncate ${color}`}>{value}</p>
      {sub && <p className="text-[10px] text-slate-500 dark:text-slate-400">{sub}</p>}
    </div>
  );

  const paneles: Record<Panel, { title: string; valor?: React.ReactNode; body: () => React.ReactNode }> = {
    presupuesto: {
      title: 'Presupuesto',
      body: () => (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            {ringPresupuesto(104)}
            <div className="flex-1 min-w-0 space-y-3">
              {GRUPOS.map(g => (
                <div key={g.k}>
                  <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-white">
                    <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: g.color }} />
                    <span className="leading-tight">{g.label}</span>
                  </span>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-mono font-bold text-slate-800 dark:text-white">{money(p.secciones[g.k].monto)}</span>
                    <span className="text-xs font-mono font-bold flex-shrink-0">
                      <span className={STATUS_TEXT[p.secciones[g.k].status]}>{sinBase ? '—' : pctLabel(p.secciones[g.k].pct)}</span>
                      <span className="text-slate-400 dark:text-slate-500"> / {p.secciones[g.k].meta}%</span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
          {nota(textoPresupuesto(a, money))}
        </div>
      ),
    },
    ritmo: {
      title: 'Ritmo de gasto',
      body: () => (
        <div className="space-y-2">
          <div className="flex gap-3 text-[10px] font-semibold">
            <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400"><span className="w-2.5 h-0.5 bg-emerald-500" />Ingresos</span>
            <span className="flex items-center gap-1 text-rose-600 dark:text-rose-400"><span className="w-2.5 h-0.5 bg-rose-600" />Gastos</span>
          </div>
          <svg viewBox="0 0 300 110" width="100%" height="110" className="overflow-visible">
            {/* Regla: líneas guía con su valor */}
            {escalaRitmo.map(t => {
              const y = 96 - (t / maxRitmo) * (96 - 2.5);
              return (
                <g key={t}>
                  <line x1={EJE} y1={y} x2="300" y2={y} strokeWidth="1" strokeDasharray="3 3" className="stroke-slate-200 dark:stroke-slate-700" />
                  <text x={EJE - 4} y={y + 3} fontSize="9.5" textAnchor="end" className="fill-slate-500 dark:fill-slate-400">{compacto(t)}</text>
                </g>
              );
            })}
            <text x={EJE - 4} y="99" fontSize="9.5" textAnchor="end" className="fill-slate-500 dark:fill-slate-400">0</text>
            <g transform={`translate(${EJE} 0)`}>{lineas(300 - EJE, 96, 2.5, a.diasMes)}</g>
            <text x={EJE} y="110" fontSize="9" className="fill-slate-500 dark:fill-slate-400">1 {mes}</text>
            <text x="300" y="110" fontSize="9" textAnchor="end" className="fill-slate-500 dark:fill-slate-400">{a.diasMes} {mes}</text>
          </svg>
          <div className="grid grid-cols-2 gap-1.5">
            {kpi('Ingresado', money(r.ingresos), 'text-emerald-600 dark:text-emerald-400')}
            {kpi('Gastado', money(r.gastos), 'text-rose-600 dark:text-rose-400')}
          </div>
          {nota(textoRitmo(a, money))}
        </div>
      ),
    },
    ahorro: {
      title: 'Ahorro e inversión',
      body: () => (
        <div className="space-y-2">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Ahorrado</p>
              <p className={`text-xs font-bold font-mono truncate ${STATUS_TEXT[h.status]}`}>{money(h.neto)}</p>
              {!sinBase && <p className="text-[10px] text-slate-500 dark:text-slate-400">{pctLabel(h.pct)} de tus ingresos del mes · meta {h.meta}%</p>}
            </div>
            {bateriaHorizontal}
          </div>
          {h.cuentas.map((c, i) => (
            <div key={i} className="flex justify-between gap-2 text-xs">
              <span className="text-slate-700 dark:text-slate-200 truncate">{c.name}</span>
              <span className={`font-mono font-semibold flex-shrink-0 ${STATUS_TEXT[c.neto >= 0 ? 'good' : 'bad']}`}>{c.neto > 0 ? '+' : ''}{money(c.neto)}</span>
            </div>
          ))}
          {nota(textoAhorro(a, money))}
        </div>
      ),
    },
    deudas: {
      title: 'Deudas',
      body: () => (
        <div className="space-y-3">
          {d.items.length === 0 ? <p className="text-xs text-slate-500 dark:text-slate-400">No hay deudas por pagar en la sección Deudas.</p> : d.items.map((it, i) => (
            <div key={i}>
              <div className="flex items-center gap-2">
                {it.pagada
                  ? <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
                  : <Circle className="w-4 h-4 flex-shrink-0 text-slate-300 dark:text-slate-600" />}
                <p className="text-xs font-bold text-slate-800 dark:text-white truncate">{it.name}</p>
              </div>
              <div className="mt-1 ml-6 grid grid-cols-3 gap-2 text-[10px]">
                {[
                  { label: 'Deuda', value: money(it.saldo) },
                  { label: 'Abono', value: money(it.pagadoMes) },
                  {
                    // Sin abono en el mes: solo el aviso, sin título ni proyección
                    label: it.cuotasRestantes == null ? '' : 'Terminarías',
                    value: it.cuotasRestantes === 0 ? 'Saldada' : it.cuotasRestantes == null ? 'Sin abono' : it.fin,
                    extra: it.cuotasRestantes ? `en ${it.cuotasRestantes} ${it.cuotasRestantes === 1 ? 'mes' : 'meses'} a este ritmo` : undefined,
                  },
                ].map((x, j) => (
                  <div key={j} className="min-w-0 leading-tight">
                    <p className="text-slate-500 dark:text-slate-400">{x.label || '\u00a0'}</p>
                    <p className="font-mono font-semibold text-slate-800 dark:text-slate-100 truncate">{x.value}</p>
                    {x.extra && <p className="text-slate-500 dark:text-slate-400">{x.extra}</p>}
                  </div>
                ))}
              </div>
            </div>
          ))}
          {nota(textoDeudas(a, money))}
        </div>
      ),
    },
  };

  // ----- Recuadros: solo el gráfico y el título -----
  const tiles: { k: Panel; title: string; visual: React.ReactNode }[] = [
    { k: 'presupuesto', title: 'Presupuesto', visual: ringPresupuesto(48) },
    {
      k: 'ritmo', title: 'Ritmo',
      visual: <svg viewBox="0 0 56 36" width="56" height="36" className="overflow-visible">{lineas(56, 36, 2.5, a.diasTranscurridos)}</svg>,
    },
    { k: 'ahorro', title: 'Ahorro', visual: bateria },
    { k: 'deudas', title: 'Deudas', visual: checks },
  ];

  const slideFinanzas = (
    <>
      {monthSwitch}

      {/* Fila deslizable de gráficos; el tocado muestra su análisis (siempre hay uno activo) */}
      <div className="relative -mx-4 px-4 flex gap-2 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tiles.map(t => (
          <button
            key={t.k}
            type="button"
            onClick={() => setOpen(t.k)}
            aria-pressed={open === t.k}
            className={`w-[84px] flex-shrink-0 rounded-2xl border px-1 pt-2 pb-1.5 flex flex-col items-center transition-colors ${
              open === t.k
                ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
                : 'border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60'
            }`}
          >
            <div className="h-12 flex items-center justify-center">{t.visual}</div>
            <p className="mt-1 text-[10px] font-bold text-slate-800 dark:text-white truncate max-w-full">{t.title}</p>
          </button>
        ))}
      </div>

      {/* Indicador de los gráficos: un punto por cuadro, el alargado es el seleccionado */}
      <div className="flex justify-center gap-2">
        {tiles.map((t, i) => (
          <button
            key={t.k}
            type="button"
            aria-label={t.title}
            onClick={e => {
              setOpen(t.k);
              // Lleva el cuadro a la vista dentro de su fila
              const fila = e.currentTarget.parentElement?.previousElementSibling as HTMLElement | null;
              const cuadro = fila?.children[i] as HTMLElement | undefined;
              if (fila && cuadro) fila.scrollTo({ left: cuadro.offsetLeft - (fila.clientWidth - cuadro.offsetWidth) / 2, behavior: 'smooth' });
            }}
            className={`h-2 rounded-full transition-all ${open === t.k ? 'w-6 bg-blue-600' : 'w-2 bg-slate-300 dark:bg-slate-700'}`}
          />
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-900 p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <p className="text-sm font-bold text-slate-900 dark:text-white">{paneles[open].title}</p>
          {paneles[open].valor && <span>{paneles[open].valor}</span>}
        </div>
        {paneles[open].body()}
      </div>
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
          {nota(textoCategorias(a, money))}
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
          {nota(textoPortafolio(analisisActual, money))}
        </>
      )}
    </>
  );

  const slides = [slideFinanzas, slideCategorias, slidePortafolio];
  const track = [slides[N - 1], ...slides, slides[0]];

  // Las tarjetas crecen con su contenido: todo se desplaza con la pantalla principal
  return (
    <div ref={rootRef} className="flex flex-col">
      {/* Contenedor deslizable con ajuste por tarjeta */}
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="flex items-start overflow-x-auto overflow-y-hidden snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{ height: alto }}
      >
        {/* Pista: [clon de la última, ...tarjetas, clon de la primera] para deslizar sin fin */}
        {track.map((slide, i) => (
          <section key={i} ref={el => { sectionsRef.current[i] = el; }} style={{ minHeight: minAlto }} className="w-full flex-shrink-0 snap-center snap-always p-4 pb-12 space-y-3">
            {slide}
          </section>
        ))}
      </div>

      {/* Indicador de tarjetas (puntos) */}
      <div className="flex justify-center gap-2 pt-2 pb-3 border-t border-slate-100 dark:border-slate-800">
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
