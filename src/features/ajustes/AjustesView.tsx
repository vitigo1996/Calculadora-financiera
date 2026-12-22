import React, { useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { useTheme, ACCENTS } from '../../context/ThemeContext';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { formatCurrency } from '../../services/financeCalculations';
import { PersonProfile, ExpenseSplitMethod } from '../../models/finance';
import {
  Sliders,
  ChevronRight,
  Check,
  User,
  Wallet,
  Download,
  Upload,
  FileSpreadsheet,
  Info,
  Bell,
  BellOff,
  Database,
  Palette,
  PieChart,
  RefreshCw
} from 'lucide-react';
import { Encabezado } from '../../components/ui/Encabezado';
import { useSubNav } from '../../context/NavContext';
import { StorageService } from '../../services/storageService';
import { parseBackupText } from '../../services/dataValidation';
import { AppFinanceData } from '../../models/finance';
import { AmountCalculatorInput } from '../../components/ui/AmountCalculatorInput';
import { AcercaDe } from './AcercaDe';
import { getReminderConfig, saveReminderConfig, ReminderConfig } from '../../services/reminderService';

/** Pantallas del menú principal: Perfil (con sus menús), Tema de colores, Respaldo de datos y Acerca de. */
export const AjustesView: React.FC<{ seccion: 'perfil' | 'tema' | 'respaldo' | 'acerca' }> = ({ seccion }) => {
  const {
    data,
    updatePeople,
    updateExpenseSplitMethod,
    importData,
    resetToDefault
  } = useFinance();
  const { accent, setAccent } = useTheme();

  // Menú abierto: empieza en la pantalla elegida en el menú principal; desde los menús de Perfil se vuelve a Perfil
  type Menu = 'perfil' | 'ingresos' | 'reparto' | 'analisis' | 'recordatorio' | 'respaldo' | 'tema' | 'acerca';
  const [menu, setMenu] = useState<Menu>(seccion);
  useSubNav(menu !== seccion, () => setMenu(seccion));
  const [reminder, setReminder] = useState<ReminderConfig>(getReminderConfig);
  const [reminderSinPermiso, setReminderSinPermiso] = useState(false);
  const cambiarRecordatorio = async (c: ReminderConfig) => {
    setReminder(c);
    setReminderSinPermiso(!(await saveReminderConfig(c)));
  };

  // --- Respaldo de datos ---
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [pendingImport, setPendingImport] = useState<AppFinanceData | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [backupNotice, setBackupNotice] = useState<{ title: string; message: string; variant: 'success' | 'danger' } | null>(null);

  // Ejecuta una exportación y muestra el error si falla (o si el usuario cancela el menú compartir)
  const runExport = async (kind: 'json' | 'excel') => {
    try {
      if (kind === 'json') await StorageService.exportJSON(data);
      else await StorageService.exportExcel(data);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // Cerrar el menú "Compartir" sin elegir destino no es un error
      if (/cancel/i.test(msg)) return;
      setBackupNotice({ title: 'Error al exportar', message: msg, variant: 'danger' });
    }
  };

  // Lee el archivo seleccionado, lo valida y pide confirmación antes de reemplazar
  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite volver a elegir el mismo archivo
    if (!file) return;
    const result = parseBackupText(await file.text());
    if (!result.ok) {
      setBackupNotice({ title: 'Respaldo inválido', message: result.error, variant: 'danger' });
      return;
    }
    setPendingImport(result.data);
  };

  // Asegurar 4 aportantes fijos
  const getPerson = (index: number): PersonProfile => {
    if (data.people && data.people[index]) {
      return data.people[index];
    }
    return {
      id: `p-${index + 1}`,
      name: index === 0 ? 'Principal' : `Persona ${index + 1}`,
      monthlyIncome: 0,
      enabled: index === 0
    };
  };

  const peopleList: PersonProfile[] = [
    getPerson(0),
    getPerson(1),
    getPerson(2),
    getPerson(3)
  ];

  const splitMethod: ExpenseSplitMethod = data.expenseSplitMethod || 'proportional';

  // Actualizar ingreso de aportante
  const handleUpdateIncome = (index: number, incomeValue: number) => {
    const updated = [...peopleList];
    const prevPerson = updated[index];
    const isPrimary = index === 0;
    const isEnabled = isPrimary ? true : incomeValue > 0;

    updated[index] = {
      ...prevPerson,
      monthlyIncome: incomeValue,
      enabled: isEnabled
    };

    updatePeople(updated);
  };

  // Calcular total de ingreso familiar
  const totalCombinedIncome = peopleList.reduce((sum, p) => sum + (p.monthlyIncome || 0), 0);

  const ICON_BOX = 'w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-200/60 dark:border-blue-800/40 shadow-xs flex-shrink-0';
  const SPLIT_OPTIONS: { value: ExpenseSplitMethod; label: string }[] = [
    { value: 'proportional', label: 'Proporcional (%)' },
    { value: 'equal', label: 'Partes iguales' }
  ];

  // Fila que abre un menú
  const filaMenu = (icon: React.ReactNode, label: string, onClick: () => void, right?: React.ReactNode) => (
    <button
      type="button"
      onClick={onClick}
      className="w-full p-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors text-left group"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className={ICON_BOX}>{icon}</div>
        <h4 className="font-bold text-slate-800 dark:text-white text-sm">{label}</h4>
      </div>
      <div className="flex items-center gap-2 flex-shrink-0">
        {right}
        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-white transition-colors" />
      </div>
    </button>
  );

  // Texto al pie de un menú: qué es, para qué sirve y cómo se usa
  const nota = (texto: string) => (
    <p className="px-4 py-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{texto}</p>
  );

  // Menú: título en la barra de arriba y sus filas separadas por líneas finas
  const subMenu = (titulo: string, icon: React.ReactNode, contenido: React.ReactNode) => (
    <>
      <Encabezado icon={icon} titulo={titulo} />
      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {contenido}
      </div>
    </>
  );

  const menus: Record<Menu, () => React.ReactNode> = {
    perfil: () => subMenu('Perfil', <User className="w-4 h-4" />, (
      <>
        {filaMenu(<Wallet className="w-4 h-4" />, 'Ingresos', () => setMenu('ingresos'), (
          <span className="font-mono font-bold text-xs sm:text-sm text-blue-600 dark:text-blue-400">{formatCurrency(totalCombinedIncome)}</span>
        ))}
        {filaMenu(<Sliders className="w-4 h-4" />, 'Método de reparto', () => setMenu('reparto'), (
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{SPLIT_OPTIONS.find(o => o.value === splitMethod)?.label}</span>
        ))}
        {filaMenu(<PieChart className="w-4 h-4" />, 'Método de análisis', () => setMenu('analisis'), (
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Método 50/30/20</span>
        ))}
        {filaMenu(<Bell className="w-4 h-4" />, 'Recordatorio', () => setMenu('recordatorio'))}
      </>
    )),
    ingresos: () => subMenu('Ingresos', <Wallet className="w-4 h-4" />, (
      <>
        {[0, 1, 2, 3].map((idx) => {
          const person = peopleList[idx];
          const label = idx === 0 ? 'Principal' : `Persona ${idx + 1}`;

          return (
            <div key={idx} className="px-4 py-3 flex items-center justify-between gap-3">
              <span className="font-semibold text-slate-700 dark:text-slate-200 text-xs truncate">
                {label}
              </span>

              <AmountCalculatorInput
                label=""
                value={person.monthlyIncome ? String(person.monthlyIncome) : ''}
                onChange={v => handleUpdateIncome(idx, parseFloat(v) || 0)}
                className="w-44 flex-shrink-0"
              />
            </div>
          );
        })}
        {nota('Escribe cuánto gana al mes cada persona que aporta a los gastos de la casa. Con estos valores se reparten los gastos compartidos de Vivienda y Obligaciones según el método de reparto. El análisis no usa estos valores: usa los ingresos que registras en Movimientos.')}
      </>
    )),
    reparto: () => subMenu('Método de reparto', <Sliders className="w-4 h-4" />, (
      <>
        {SPLIT_OPTIONS.map(o => (
          <button
            key={o.value}
            type="button"
            onClick={() => updateExpenseSplitMethod(o.value)}
            className="w-full p-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors text-left"
          >
            <span className={`text-sm font-bold ${splitMethod === o.value ? 'text-blue-600 dark:text-blue-400' : 'text-slate-800 dark:text-white'}`}>{o.label}</span>
            {splitMethod === o.value && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />}
          </button>
        ))}
        {nota('Define cómo se dividen los gastos compartidos de Vivienda y Obligaciones cuando hay más de una persona con ingreso. Proporcional: cada persona paga según lo que gana (quien gana más, aporta más). Partes iguales: todos pagan lo mismo. En cada gasto ves cuánto le toca a cada persona.')}
      </>
    )),
    tema: () => subMenu('Tema de colores', <Palette className="w-4 h-4" />, (
      <>
        {ACCENTS.map(t => (
          <button
            key={t.value}
            type="button"
            onClick={() => setAccent(t.value)}
            className="w-full p-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors text-left"
          >
            <span className="flex items-center gap-3">
              <span className="w-6 h-6 rounded-full border-2 border-white dark:border-slate-900 shadow-sm ring-1 ring-slate-300 dark:ring-slate-700" style={{ backgroundColor: t.color }} />
              <span className={`text-sm font-bold ${accent === t.value ? 'text-blue-600 dark:text-blue-400' : 'text-slate-800 dark:text-white'}`}>{t.label}</span>
            </span>
            {accent === t.value && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />}
          </button>
        ))}
      </>
    )),
    // Método de análisis: por ahora solo existe el 50/30/20, siempre seleccionado
    analisis: () => subMenu('Método de análisis', <PieChart className="w-4 h-4" />, (
      <>
        <div className="w-full p-4 flex items-center justify-between gap-3">
          <span className="text-sm font-bold text-blue-600 dark:text-blue-400">Método 50/30/20</span>
          <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />
        </div>
        {nota('Es la regla con la que se analizan tus finanzas en el inicio. De lo que te entra en el mes, hasta el 50% para necesidades y gastos fijos (Vivienda, Obligaciones y abonos a deudas), hasta el 30% para gastos variables (todo lo demás) y al menos el 20% para ahorro e inversión (lo que llevas al portafolio). Se calcula con los ingresos y gastos que registras en Movimientos durante el mes.')}
      </>
    )),
    acerca: () => subMenu('Acerca de', <Info className="w-4 h-4" />, <AcercaDe />),
    recordatorio: () => subMenu('Recordatorio', <Bell className="w-4 h-4" />, (
      <>
        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="block font-semibold text-slate-700 dark:text-slate-200 text-xs">Aviso diario</span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-snug">Si en el día no registras nada</span>
          </div>
          <button
            type="button"
            onClick={() => cambiarRecordatorio({ ...reminder, enabled: !reminder.enabled })}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-bold border shadow-sm transition-all flex-shrink-0 ${
              reminder.enabled
                ? 'bg-blue-600 text-white border-blue-600 shadow-blue-500/20'
                : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white border border-slate-300/80 dark:border-slate-700'
            }`}
          >
            {reminder.enabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />}
            <span>{reminder.enabled ? 'Activo' : 'Apagado'}</span>
          </button>
        </div>
        {reminder.enabled && (
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <span className="font-semibold text-slate-700 dark:text-slate-200 text-xs">Hora del aviso</span>
            <input
              type="time"
              value={reminder.time}
              onChange={e => e.target.value && cambiarRecordatorio({ ...reminder, time: e.target.value })}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 text-slate-800 dark:text-white border border-slate-300/80 dark:border-slate-700 dark:[color-scheme:dark]"
            />
          </div>
        )}
        {reminder.enabled && reminderSinPermiso && (
          <p className="px-4 py-3 text-[11px] font-semibold text-amber-700 dark:text-amber-400 leading-snug">
            Permite las notificaciones de Mis Finanzas en los ajustes del teléfono para recibir el aviso.
          </p>
        )}
      </>
    )),
    respaldo: () => subMenu('Respaldo de datos', <Database className="w-4 h-4" />, (
      <div className="px-4 py-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => runExport('json')}
          className="flex flex-col items-center gap-1 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          <Download className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          Exportar respaldo
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex flex-col items-center gap-1 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          <Upload className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          Importar respaldo
        </button>
        <button
          type="button"
          onClick={() => runExport('excel')}
          className="flex flex-col items-center gap-1 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          Exportar Excel
        </button>
        <button
          type="button"
          onClick={() => setShowResetConfirm(true)}
          className="flex flex-col items-center gap-1 p-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold text-rose-600 dark:text-rose-400"
        >
          <RefreshCw className="w-4 h-4" />
          Restablecer
        </button>
      </div>
    )),
  };

  return (
    <div className="animate-fadeIn">
      {menus[menu]()}

      {/* Selector de archivo para importar (fuera de los menús) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleImportFile}
      />

      {/* Confirmación para restablecer datos */}
      <ConfirmModal
        isOpen={showResetConfirm}
        title="Restablecer"
        message="Se borrarán todos tus datos: cuentas, movimientos, deudas, presupuesto y portafolio. Esta acción no se puede deshacer."
        confirmText="Restablecer"
        cancelText="Cancelar"
        variant="danger"
        onConfirm={() => {
          resetToDefault();
          setShowResetConfirm(false);
        }}
        onCancel={() => setShowResetConfirm(false)}
      />

      {/* Confirmación antes de reemplazar los datos con un respaldo */}
      <ConfirmModal
        isOpen={pendingImport !== null}
        title="Importar respaldo"
        message="Los datos actuales se reemplazarán por los del respaldo. Se recomienda exportar un respaldo antes de continuar."
        confirmText="Importar"
        cancelText="Cancelar"
        variant="warning"
        onConfirm={() => {
          const result = pendingImport ? importData(pendingImport) : null;
          setPendingImport(null);
          if (result && !result.ok) {
            setBackupNotice({ title: 'Respaldo inválido', message: result.error, variant: 'danger' });
          } else if (result) {
            setBackupNotice({
              title: 'Respaldo importado',
              message: ['Los datos se restauraron correctamente.', ...result.warnings].join('\n'),
              variant: 'success'
            });
          }
        }}
        onCancel={() => setPendingImport(null)}
      />

      {/* Resultado de importación/exportación */}
      <ConfirmModal
        isOpen={backupNotice !== null}
        title={backupNotice?.title}
        message={backupNotice?.message || ''}
        confirmText="Entendido"
        cancelText={null}
        variant={backupNotice?.variant}
        onConfirm={() => setBackupNotice(null)}
        onCancel={() => setBackupNotice(null)}
      />

    </div>
  );
};
