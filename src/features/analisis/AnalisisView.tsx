// =============================================================
// Vista Análisis: sección fija con el carrusel de gráficas
// (saldo en billeteras, gastos por categoría y portafolio).
// =============================================================
import React, { useState } from 'react';
import { PieChart as PieChartIcon } from 'lucide-react';
import { InfoModal } from '../../components/ui/InfoModal';
import { Encabezado } from '../../components/ui/Encabezado';
import { AnalysisCarousel } from './components/AnalysisCarousel';

export const AnalisisView: React.FC = () => {
  const [infoModalTitle, setInfoModalTitle] = useState<string | null>(null);

  return (
    <div className="animate-fadeIn">
      <Encabezado icon={<PieChartIcon className="w-4 h-4" />} titulo="Análisis de finanzas" onInfo={() => setInfoModalTitle('Análisis de finanzas')} />
      {/* Alto mínimo de la pantalla; el contenido se desliza con toda la pantalla */}
      <div className="min-h-[calc(100dvh-5rem)] flex flex-col">
        <AnalysisCarousel />
      </div>

      <InfoModal isOpen={!!infoModalTitle} title={infoModalTitle} onClose={() => setInfoModalTitle(null)} />
    </div>
  );
};
