// =============================================================
// Vista Análisis: sección fija con el carrusel de gráficas
// (análisis de finanzas, gastos del mes y portafolio). El título
// del encabezado es el de la tarjeta visible.
// =============================================================
import React, { useState } from 'react';
import { PieChart as PieChartIcon } from 'lucide-react';
import { InfoModal } from '../../components/ui/InfoModal';
import { Encabezado } from '../../components/ui/Encabezado';
import { AnalysisCarousel, tituloTarjeta } from './components/AnalysisCarousel';

export const AnalisisView: React.FC = () => {
  const [infoModalTitle, setInfoModalTitle] = useState<string | null>(null);
  const [activa, setActiva] = useState(0);

  return (
    <div className="animate-fadeIn">
      <Encabezado icon={<PieChartIcon className="w-4 h-4" />} titulo={tituloTarjeta(activa)} onInfo={() => setInfoModalTitle('Análisis')} />
      {/* Crece con su contenido y como mínimo llena la pantalla; se desliza con toda la pantalla */}
      <div>
        <AnalysisCarousel onActiva={setActiva} />
      </div>

      <InfoModal isOpen={!!infoModalTitle} title={infoModalTitle} onClose={() => setInfoModalTitle(null)} />
    </div>
  );
};
