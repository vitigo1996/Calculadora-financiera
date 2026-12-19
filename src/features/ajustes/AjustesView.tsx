import React, { useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { useTheme, ACCENTS } from '../../context/ThemeContext';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { CustomSelect } from '../../components/ui/CustomSelect';
import { formatCurrency } from '../../services/financeCalculations';
import { PersonProfile, ExpenseSplitMethod } from '../../models/finance';
import {
  Sun,
  Moon,
  Coins,
  Sliders,
  RefreshCw,
  ChevronRight,
  Check,
  User,
  Wallet,
  Eye,
  EyeOff,
  Download,
  Upload,
  FileSpreadsheet,
  Settings,
  GraduationCap,
  Info,
  Bell,
  BellOff,
  Database,
  Palette,
  PieChart
} from 'lucide-react';
import { InfoModal, InfoButton } from '../../components/ui/InfoModal';
import { useSubNav } from '../../context/NavContext';
import { StorageService } from '../../services/storageService';
import { parseBackupText } from '../../services/dataValidation';
import { AppFinanceData } from '../../models/finance';
import { AmountCalculatorInput } from '../../components/ui/AmountCalculatorInput';
import { TutorialModal } from './TutorialModal';
import { AcercaDe } from './AcercaDe';
import { getReminderConfig, saveReminderConfig, ReminderConfig } from '../../services/reminderService';

/** Ajustes de la app; con `seccion="perfil"` muestra Perfil como pantalla propia. */
export const AjustesView: React.FC<{ seccion?: 'perfil' }> = ({ seccion }) => {
  const {
    data,
    updatePeople,
    updateExpenseSplitMethod,
    baseCurrency,
    setBaseCurrency,
    resetToDefault,
    importData,
    hideBalances,
    toggleHideBalances
  } = useFinance();
  const { theme, toggleTheme, accent, setAccent } = useTheme();

  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  // Menú abierto (se vuelve con la flecha). Perfil es la pantalla inicial cuando se abre desde el menú principal.
  type Menu = 'perfil' | 'ingresos' | 'reparto' | 'analisis' | 'recordatorio' | 'respaldo' | 'tema' | 'acerca';
  const menuInicial: Menu | null = seccion === 'perfil' ? 'perfil' : null;
  const [menu, setMenu] = useState<Menu | null>(menuInicial);
  // Volver: desde Ingresos, Reparto, Análisis o Recordatorio a Perfil; desde los demás a Ajustes
  const menuPadre: Menu | null = menu === 'ingresos' || menu === 'reparto' || menu === 'analisis' || menu === 'recordatorio' ? 'perfil' : null;
  useSubNav(menu !== menuInicial, () => setMenu(menuPadre));
  const [reminder, setReminder] = useState<ReminderConfig>(getReminderConfig);
  const [reminderSinPermiso, setReminderSinPermiso] = useState(false);
  const cambiarRecordatorio = async (c: ReminderConfig) => {
    setReminder(c);
    setReminderSinPermiso(!(await saveReminderConfig(c)));
  };
  const [infoModalTitle, setInfoModalTitle] = useState<string | null>(null);

  // --- Respaldo de datos ---
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [pendingImport, setPendingImport] = useState<AppFinanceData | null>(null);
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

  // Menú dentro de Ajustes (el botón de arriba vuelve a Perfil o a Ajustes)
  const subMenu = (titulo: string, icon: React.ReactNode, contenido: React.ReactNode) => (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-300 dark:border-slate-800 shadow-sm overflow-hidden transition-colors divide-y divide-slate-200 dark:divide-slate-800">
        <div className="p-4 bg-slate-100 dark:bg-slate-800/70 flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white border-2 border-indigo-400 flex items-center justify-center shadow-xs flex-shrink-0">
            {icon}
          </div>
          <span className="font-extrabold text-slate-800 dark:text-white text-base tracking-wide uppercase">{titulo}</span>
        </div>
        {contenido}
      </div>
    </div>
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
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Análisis básico</span>
        ))}
        {filaMenu(<Bell className="w-4 h-4" />, 'Recordatorio', () => setMenu('recordatorio'))}
      <div className="p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-200/60 dark:border-blue-800/40 shadow-xs flex-shrink-0">
            {hideBalances ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </div>
          <div>
            <h4 className="font-bold text-slate-800 dark:text-white text-sm">Ocultar Saldos</h4>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleHideBalances}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-bold border shadow-sm transition-all ${
            hideBalances
              ? 'bg-blue-600 text-white border-blue-600 shadow-blue-500/20'
              : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white border border-slate-300/80 dark:border-slate-700'
          }`}
        >
          {hideBalances ? (
            <>
              <EyeOff className="w-3.5 h-3.5" />
              <span>Oculto</span>
            </>
          ) : (
            <>
              <Eye className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>Visible</span>
            </>
          )}
        </button>
      </div>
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
    // Método de análisis: por ahora solo existe el básico, siempre seleccionado
    analisis: () => subMenu('Método de análisis', <PieChart className="w-4 h-4" />, (
      <div className="w-full p-4 flex items-center justify-between gap-3">
        <span className="text-sm font-bold text-blue-600 dark:text-blue-400">Análisis básico</span>
        <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />
      </div>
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
      <div className="px-4 py-3 grid grid-cols-3 gap-2">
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
      </div>
    )),
  };

  // ==========================================
  // VISTA PRINCIPAL: MENÚ GENERAL DE AJUSTES
  // ==========================================
  return (
    <div className="space-y-6 animate-fadeIn pb-24">
      {menu ? menus[menu]() : (
      /* Contenedor Principal Unificado con divisiones idénticas */
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-300 dark:border-slate-800 shadow-sm transition-colors divide-y divide-slate-200 dark:divide-slate-800">
        {/* Encabezado */}
        <div className="p-4 rounded-t-3xl bg-slate-100 dark:bg-slate-800/70 flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white border-2 border-indigo-400 flex items-center justify-center shadow-xs flex-shrink-0">
            <Settings className="w-4 h-4" />
          </div>
          <span className="font-extrabold text-slate-800 dark:text-white text-base tracking-wide uppercase">AJUSTES</span>
          <InfoButton onClick={() => setInfoModalTitle('Ajustes')} />
        </div>

        {/* 1. MODO VISUAL */}
        <div className="p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-200/60 dark:border-blue-800/40 shadow-xs flex-shrink-0">
              {theme === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </div>
            <div>
              <h4 className="font-bold text-slate-800 dark:text-white text-sm">Modo Visual</h4>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white border border-slate-300/80 dark:border-slate-700 shadow-sm transition-all"
          >
            {theme === 'dark' ? (
              <>
                <Moon className="w-3.5 h-3.5 text-blue-400" />
                <span>Oscuro</span>
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-500" />
                <span>Claro</span>
              </>
            )}
          </button>
        </div>

        {/* 2. TEMA DE COLORES */}
        {filaMenu(<Palette className="w-4 h-4" />, 'Tema de colores', () => setMenu('tema'), (
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full" style={{ backgroundColor: ACCENTS.find(t => t.value === accent)?.color }} />
            {ACCENTS.find(t => t.value === accent)?.label}
          </span>
        ))}

        {/* 3. MONEDA BASE */}
        <div className="p-4 flex items-center justify-between relative z-40">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-200/60 dark:border-blue-800/40 shadow-xs flex-shrink-0">
              <Coins className="w-4 h-4" />
            </div>
            <div>
              <h4 className="font-bold text-slate-800 dark:text-white text-sm">Moneda Base</h4>
            </div>
          </div>

          <CustomSelect
            value={baseCurrency}
            onChange={(val) => setBaseCurrency(val as 'COP' | 'USD')}
            options={[
              { value: 'COP', label: 'COP ($)' },
              { value: 'USD', label: 'USD ($)' }
            ]}
            fullWidth={false}
            align="right"
            className="w-28"
          />
        </div>

        {/* 4. TUTORIAL */}
        <button
          type="button"
          onClick={() => setShowTutorial(true)}
          className="w-full p-4 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors text-left group"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-200/60 dark:border-blue-800/40 shadow-xs flex-shrink-0">
              <GraduationCap className="w-4 h-4" />
            </div>
            <h4 className="font-bold text-slate-800 dark:text-white text-sm">Tutorial</h4>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-white transition-colors" />
        </button>

        {/* 5. RESPALDO DE DATOS */}
        {filaMenu(<Database className="w-4 h-4" />, 'Respaldo de datos', () => setMenu('respaldo'))}

        {/* 6. RESTABLECER */}
        <button
          type="button"
          onClick={() => setShowResetConfirm(true)}
          className="w-full p-4 flex items-center justify-between hover:bg-rose-50/50 dark:hover:bg-rose-950/30 transition-colors text-left group"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center border border-rose-200/60 dark:border-rose-800/40 shadow-xs flex-shrink-0">
              <RefreshCw className="w-4 h-4" />
            </div>
            <div>
              <h4 className="font-bold text-rose-600 dark:text-rose-400 text-sm">Restablecer</h4>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-white transition-colors" />
        </button>

        {/* 7. ACERCA DE (al final) */}
        <button
          type="button"
          onClick={() => setMenu('acerca')}
          className="w-full p-4 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors text-left group rounded-b-3xl"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-200/60 dark:border-blue-800/40 shadow-xs flex-shrink-0">
              <Info className="w-4 h-4" />
            </div>
            <h4 className="font-bold text-slate-800 dark:text-white text-sm">Acerca de</h4>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-white transition-colors" />
        </button>

      </div>
      )}

      {/* Selector de archivo para importar (fuera de los menús) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleImportFile}
      />

      <TutorialModal isOpen={showTutorial} onClose={() => setShowTutorial(false)} />

      {/* Modal de confirmación para restablecer datos */}
      <ConfirmModal
        isOpen={showResetConfirm}
        title="Restablecer"
        message="Se borrarán todos tus datos: cuentas, registros, deudas, presupuesto y portafolio. Esta acción no se puede deshacer."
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

      <InfoModal isOpen={!!infoModalTitle} title={infoModalTitle} onClose={() => setInfoModalTitle(null)} />
    </div>
  );
};
