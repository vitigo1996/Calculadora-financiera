import React, { useState } from 'react';
import { Calculator, Plus, Minus, X } from 'lucide-react';
import { ModalPortal } from './ModalPortal';

/** Convierte lo escrito (con puntos de miles y coma decimal) a un número sin formato: "1.234,5" → "1234.5". */
function parseAmount(text: string): string {
  const clean = text.replace(/\./g, '').replace(/[^\d,]/g, '');
  const [int, ...dec] = clean.split(',');
  return dec.length ? `${int}.${dec.join('')}` : int;
}

/** Da formato de miles a un número sin formato: "1234.5" → "1.234,5". */
function formatAmount(value: string): string {
  if (!value) return '';
  const [int, dec] = String(value).split('.');
  const intFmt = (int || '').replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return dec !== undefined ? `${intFmt},${dec}` : intFmt;
}

interface AmountCalculatorInputProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  required?: boolean;
  className?: string;
  title?: string;
  /** Muestra el botón de calculadora (+ / -) dentro del campo */
  calculadora?: boolean;
}

export const AmountCalculatorInput: React.FC<AmountCalculatorInputProps> = ({
  value,
  onChange,
  label = 'Monto',
  placeholder = '0',
  required = false,
  className = '',
  title = 'Ajuste',
  calculadora = true
}) => {
  const [showPopup, setShowPopup] = useState(false);
  // Muestra el valor con separador de miles (1.234.567,5); internamente se guarda sin formato (1234567.5)
  const display = formatAmount(value);
  const [delta, setDelta] = useState('');

  const applyCalc = (op: '+' | '-') => {
    const deltaNum = parseFloat(delta);
    if (!isNaN(deltaNum) && deltaNum > 0) {
      const current = parseFloat(value) || 0;
      const result = op === '+' ? current + deltaNum : Math.max(0, current - deltaNum);
      onChange(result.toString());
    }
    setDelta('');
    setShowPopup(false);
  };

  return (
    <div className={className}>
      {label && (
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
          {label}
        </label>
      )}

      <div className="relative">
        <input
          type="text"
          inputMode="decimal"
          value={display}
          onChange={e => onChange(parseAmount(e.target.value))}
          onFocus={e => {
            if (e.target.value === '0') {
              e.target.select();
            }
          }}
          placeholder={placeholder}
          required={required}
          className={`w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-2xl pl-3.5 ${calculadora ? 'pr-11' : 'pr-3.5'} py-2.5 text-sm text-slate-800 dark:text-white font-mono focus:outline-none focus:border-blue-500 transition-colors`}
        />

        {calculadora && (
        <button
          type="button"
          onClick={() => setShowPopup(!showPopup)}
          title="Calculadora (+ / -)"
          className={`absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-xl transition-all ${
            showPopup
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700'
          }`}
        >
          <Calculator className="w-4 h-4" />
        </button>
        )}

        {/* Modal de Calculadora Centrado en Pantalla */}
        {showPopup && (
          <ModalPortal>
            <div
              className="fixed inset-0 z-[60] backdrop-blur-sm overflow-y-auto p-4 pb-8 sm:p-6 flex justify-center items-start sm:items-center animate-fadeIn modal-backdrop-scroll"
              onClick={() => setShowPopup(false)}
            >
              <div
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-3xl p-5 shadow-2xl ventana space-y-4 w-full max-w-xs animate-scaleUp my-auto modal-card-scroll"
                onClick={e => e.stopPropagation()}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-800 dark:text-white">
                    {title}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPopup(false)}
                    className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-stretch gap-2.5">
                  <input
                    type="number"
                    step="any"
                    value={delta}
                    onChange={e => setDelta(e.target.value)}
                    onFocus={e => {
                      if (e.target.value === '0') {
                        e.target.select();
                      }
                    }}
                    placeholder="Valor"
                    className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-base px-3.5 py-2.5 rounded-2xl text-slate-800 dark:text-white font-mono focus:outline-none focus:border-blue-500"
                    autoFocus
                  />

                  <div className="flex flex-col gap-2 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => applyCalc('+')}
                      className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-1 shadow-sm transition-all"
                      title="Sumar"
                    >
                      <Plus className="w-3.5 h-3.5" /> Sumar
                    </button>
                    <button
                      type="button"
                      onClick={() => applyCalc('-')}
                      className="px-3.5 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs flex items-center justify-center gap-1 shadow-sm transition-all"
                      title="Restar"
                    >
                      <Minus className="w-3.5 h-3.5" /> Restar
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </ModalPortal>
        )}
      </div>
    </div>
  );
};
