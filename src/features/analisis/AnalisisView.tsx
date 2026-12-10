// =============================================================
// Vista Análisis: sección fija con el carrusel de gráficas
// (saldo en billeteras, gastos por categoría y portafolio).
// =============================================================
import React, { useState } from 'react';
import { PieChart as PieChartIcon } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { convertToBase } from '../../services/financeCalculations';
import { InfoModal, InfoButton } from '../../components/ui/InfoModal';
import { AnalysisCarousel } from '../portafolio/components/AnalysisCarousel';

export const AnalisisView: React.FC = () => {
  const { data, baseCurrency } = useFinance();
  const [infoModalTitle, setInfoModalTitle] = useState<string | null>(null);

  // Saldo total de billeteras en moneda base
  const dolarRate = data.dolarRate || 3600;
  const totalDisponible = (data.billeteraItems || []).reduce(
    (sum, b) => sum + convertToBase(b.saldo || 0, b.moneda || 'COP', baseCurrency, dolarRate),
    0
  );

  return (
    <div className="space-y-6 pb-24 animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-300 dark:border-slate-800 shadow-sm overflow-hidden transition-colors">
        {/* Encabezado */}
        <div className="p-4 bg-slate-100 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white border-2 border-indigo-400 flex items-center justify-center shadow-xs flex-shrink-0">
            <PieChartIcon className="w-4 h-4" />
          </div>
          <span className="font-extrabold text-slate-800 dark:text-white text-base tracking-wide uppercase">ANÁLISIS</span>
          <InfoButton onClick={() => setInfoModalTitle('Análisis')} />
        </div>
        {/* Carrusel de gráficas */}
        <AnalysisCarousel totalDisponible={totalDisponible} />
      </div>

      <InfoModal isOpen={!!infoModalTitle} title={infoModalTitle} onClose={() => setInfoModalTitle(null)} />
    </div>
  );
};
