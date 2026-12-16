// =============================================================
// Tutorial paso a paso: cada paso muestra una captura con datos
// ficticios (public/tutorial) y la zona explicada resaltada.
// =============================================================
import React, { useState } from 'react';
import { X, ChevronLeft, ChevronRight, GraduationCap } from 'lucide-react';
import { ModalPortal } from '../../components/ui/ModalPortal';

type Seccion = 'Movimientos' | 'Presupuesto' | 'Análisis' | 'Ajustes';

interface Paso {
  img: string;
  seccion: Seccion;
  titulo: string;
  texto: string;
}

const PASOS: Paso[] = [
  { img: '01-inicio', seccion: 'Movimientos', titulo: 'Bienvenido a Mis Finanzas', texto: 'La app tiene cuatro pestañas abajo: Movimientos, Presupuesto, Análisis y Ajustes. Los datos de estas capturas son ficticios.' },
  { img: '02-cuentas', seccion: 'Movimientos', titulo: 'Billetera', texto: 'Tus cuentas: efectivo, banco o app. Toca + para crear una y el lápiz del encabezado para ordenarlas, editarlas o eliminarlas.' },
  { img: '03-registrar', seccion: 'Movimientos', titulo: 'Registrar un movimiento', texto: 'Toca + en Registro y elige Gasto, Ingreso o Transferir. La categoría se detecta sola al escribir el concepto; el monto tiene calculadora.' },
  { img: '04-compra-tarjeta', seccion: 'Movimientos', titulo: 'Compras con tarjeta', texto: 'En un gasto, elige una tarjeta como origen: queda como compra en esa tarjeta y puedes escoger en cuántas cuotas.' },
  { img: '05-pagar', seccion: 'Movimientos', titulo: 'Pagar una tarjeta o deuda', texto: 'Registra un gasto desde una cuenta de tu billetera y elige la tarjeta o la deuda como destino.' },
  { img: '06-historial', seccion: 'Movimientos', titulo: 'Historial', texto: 'Filtra por categoría o fecha. Toca un registro para editarlo o eliminarlo; si lo eliminas, el dinero vuelve a como estaba.' },
  { img: '07-deudas', seccion: 'Movimientos', titulo: 'Deudas', texto: 'Lleva el control de lo que debes (Debo) y de lo que te deben (Me deben). Es solo de control: no suma al presupuesto.' },
  { img: '08-presupuesto', seccion: 'Presupuesto', titulo: 'Presupuesto', texto: 'Lo que debes pagar cada mes: Vivienda, Obligaciones y Tarjetas. Toca cada una para ver y editar sus gastos.' },
  { img: '09-quincenas', seccion: 'Presupuesto', titulo: 'Mitad y Fin de Mes', texto: 'Muestra cuánto pagar con cada quincena según la fecha límite de cada gasto. Toca el ojo para ver el detalle.' },
  { img: '10-obligaciones', seccion: 'Presupuesto', titulo: 'Obligaciones', texto: 'Las cuotas que pagas cada mes. Define nombre, cuota mensual y fecha límite de pago.' },
  { img: '11-tarjetas', seccion: 'Presupuesto', titulo: 'Tarjetas', texto: 'Cada tarjeta muestra el pago del mes, la deuda total y el cupo. Con las tijeras haces o deshaces el corte de facturación.' },
  { img: '12-suscripciones', seccion: 'Presupuesto', titulo: 'Suscripciones', texto: 'Tus pagos recurrentes, mensuales o anuales. Son informativas: ya se cobran en las tarjetas y no suman al total.' },
  { img: '13-portafolio', seccion: 'Presupuesto', titulo: 'Portafolio', texto: 'Tus ahorros e inversiones. Lleva dinero desde tu billetera con una transferencia.' },
  { img: '14-finanzas', seccion: 'Análisis', titulo: 'Análisis de finanzas', texto: 'Arriba ves el método activo. Elige el mes y toca un gráfico para ver su análisis.' },
  { img: '15-detalle', seccion: 'Análisis', titulo: 'Detalle de cada gráfico', texto: 'Presupuesto toma tus gastos registrados del mes: vivienda, pagos a deudas y otros gastos, frente al límite del método.' },
  { img: '16-gastos-mes', seccion: 'Análisis', titulo: 'Gastos del mes', texto: 'Tus gastos agrupados por categoría, del mayor al menor, para el mes elegido.' },
  { img: '17-portafolio-torta', seccion: 'Análisis', titulo: 'Portafolio', texto: 'Cómo se reparte tu dinero entre las cuentas del portafolio.' },
  { img: '18-apariencia', seccion: 'Ajustes', titulo: 'Apariencia y moneda', texto: 'Cambia entre modo claro y oscuro, oculta los saldos y elige la moneda base.' },
  { img: '19-ingresos', seccion: 'Ajustes', titulo: 'Ingresos', texto: 'Tu ingreso (Yo) es la base de los análisis. Agrega a las personas que aportan a los gastos compartidos.' },
  { img: '20-metodos', seccion: 'Ajustes', titulo: 'Métodos', texto: 'Método de análisis: cómo se evalúan tus finanzas. Método de reparto: cuánto aporta cada persona a lo compartido.' },
  { img: '21-recordatorio', seccion: 'Ajustes', titulo: 'Recordatorio', texto: 'Ábrelo para activar el aviso diario y elegir la hora. Llega solo si ese día no registraste nada.' },
  { img: '22-respaldo', seccion: 'Ajustes', titulo: 'Respaldo de datos', texto: 'Ábrelo para exportar o importar un respaldo, o exportar a Excel. Tus datos viven solo en este dispositivo.' },
];

const SECCIONES: Seccion[] = ['Movimientos', 'Presupuesto', 'Análisis', 'Ajustes'];

export const TutorialModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const [i, setI] = useState(0);
  if (!isOpen) return null;

  const paso = PASOS[i];
  const ultimo = i === PASOS.length - 1;
  const cerrar = () => { setI(0); onClose(); };

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm overflow-y-auto p-4 pb-8 sm:p-6 flex justify-center items-start sm:items-center animate-fadeIn modal-backdrop-scroll">
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-3xl p-4 max-w-sm w-full shadow-2xl animate-scaleUp space-y-3 my-auto modal-card-scroll">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
                <GraduationCap className="w-4 h-4" />
              </div>
              <h3 className="text-lg font-bold text-slate-800 dark:text-white">Tutorial</h3>
            </div>
            <button
              type="button"
              onClick={cerrar}
              aria-label="Cerrar"
              className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            {SECCIONES.map(s => (
              <button
                key={s}
                type="button"
                onClick={() => setI(PASOS.findIndex(p => p.seccion === s))}
                className={`flex-auto px-1.5 py-1.5 rounded-lg text-[11px] whitespace-nowrap font-semibold transition-colors ${
                  paso.seccion === s
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <div
            className="mx-auto rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800"
            style={{ aspectRatio: '585 / 840', height: 'min(46dvh, 420px)' }}
          >
            <img
              key={paso.img}
              src={`/tutorial/${paso.img}.webp`}
              alt={paso.titulo}
              className="w-full h-full object-cover animate-fadeIn"
            />
          </div>

          <div className="min-h-[5.25rem]">
            <h4 className="font-bold text-slate-800 dark:text-white text-sm">{paso.titulo}</h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mt-1">{paso.texto}</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setI(i - 1)}
              disabled={i === 0}
              className="flex-1 flex items-center justify-center gap-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs py-3 rounded-2xl transition-colors border border-slate-300/80 dark:border-transparent disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" /> Anterior
            </button>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 w-14 text-center tabular-nums">
              {i + 1} de {PASOS.length}
            </span>
            <button
              type="button"
              onClick={() => (ultimo ? cerrar() : setI(i + 1))}
              className="flex-1 flex items-center justify-center gap-1 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs py-3 rounded-2xl transition-colors"
            >
              {ultimo ? 'Terminar' : <>Siguiente <ChevronRight className="w-4 h-4" /></>}
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
