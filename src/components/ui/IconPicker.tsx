import React, { useMemo, useState } from 'react';
import {
  Banknote, CreditCard, TrendingUp, PiggyBank, ArrowLeftRight, ShoppingCart, Utensils, Coffee, Bike,
  Key, Home, Zap, Fuel, Bus, Wrench, Navigation, Car, Gamepad2, Tv, PartyPopper, Palmtree,
  Sparkles, ShoppingBag, HeartPulse, GraduationCap, PawPrint, X, ChevronRight, Sparkle, Search,
  Pizza, Wine, Croissant, Candy, Building2, Wifi, Smartphone, SprayCan, Sofa, WashingMachine, Hammer,
  Milestone, ShieldCheck, Pill, Smile, Glasses, Dumbbell, Brain, Scissors, Bath, Shirt, Footprints,
  Laptop, Gem, Gift, Package, Clapperboard, Camera, Plane, Hotel, Map, BookOpen, Pencil, Baby, Users,
  Cake, HandHeart, Briefcase, Store, Cloud, Truck, HandCoins, Landmark, Shield, Percent, Tags
} from 'lucide-react';
import { CATEGORY_KEYWORDS, normalizeText } from '../../services/categoryPredictor';

export interface IconItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export interface IconCategory {
  title: string;
  items: IconItem[];
}

// Catálogo de categorías agrupado por tema.
// Los ids existentes se conservan para no alterar los registros guardados.
export const ICON_CATEGORIES: IconCategory[] = [
  {
    title: 'Alimentación',
    items: [
      { id: 'mercado', label: 'Mercado', icon: ShoppingCart },
      { id: 'restaurante', label: 'Restaurante', icon: Utensils },
      { id: 'comida_rapida', label: 'Comida rápida', icon: Pizza },
      { id: 'domicilio', label: 'Domicilios', icon: Bike },
      { id: 'bebidas', label: 'Café y bebidas', icon: Coffee },
      { id: 'licores', label: 'Licores y bar', icon: Wine },
      { id: 'panaderia', label: 'Panadería y postres', icon: Croissant },
      { id: 'snacks', label: 'Mecato y snacks', icon: Candy },
    ]
  },
  {
    title: 'Hogar',
    items: [
      { id: 'arriendo', label: 'Arriendo', icon: Key },
      { id: 'hipoteca', label: 'Hipoteca', icon: Home },
      { id: 'administracion', label: 'Administración', icon: Building2 },
      { id: 'servicios', label: 'Servicios públicos', icon: Zap },
      { id: 'internet', label: 'Internet y TV', icon: Wifi },
      { id: 'celular', label: 'Plan celular', icon: Smartphone },
      { id: 'aseo', label: 'Aseo del hogar', icon: SprayCan },
      { id: 'muebles', label: 'Muebles y decoración', icon: Sofa },
      { id: 'electrodomesticos', label: 'Electrodomésticos', icon: WashingMachine },
      { id: 'reparaciones', label: 'Reparaciones', icon: Hammer },
    ]
  },
  {
    title: 'Transporte',
    items: [
      { id: 'gasolina', label: 'Gasolina', icon: Fuel },
      { id: 'publico', label: 'Transporte público', icon: Bus },
      { id: 'apps', label: 'Taxi y apps', icon: Navigation },
      { id: 'parqueadero', label: 'Parqueadero', icon: Car },
      { id: 'peajes', label: 'Peajes', icon: Milestone },
      { id: 'mantenimiento', label: 'Mantenimiento', icon: Wrench },
      { id: 'seguro_vehiculo', label: 'SOAT, multas e impuestos', icon: ShieldCheck },
    ]
  },
  {
    title: 'Salud y bienestar',
    items: [
      { id: 'salud', label: 'Médico y EPS', icon: HeartPulse },
      { id: 'farmacia', label: 'Farmacia', icon: Pill },
      { id: 'odontologia', label: 'Odontología', icon: Smile },
      { id: 'optica', label: 'Óptica', icon: Glasses },
      { id: 'gimnasio', label: 'Gimnasio y deporte', icon: Dumbbell },
      { id: 'terapia', label: 'Psicología y terapia', icon: Brain },
    ]
  },
  {
    title: 'Cuidado personal',
    items: [
      { id: 'peluqueria', label: 'Peluquería', icon: Scissors },
      { id: 'belleza', label: 'Belleza y spa', icon: Sparkle },
      { id: 'cuidado_personal', label: 'Aseo personal', icon: Bath },
    ]
  },
  {
    title: 'Compras',
    items: [
      { id: 'ropa', label: 'Ropa', icon: Shirt },
      { id: 'calzado', label: 'Calzado', icon: Footprints },
      { id: 'tecnologia', label: 'Tecnología', icon: Laptop },
      { id: 'accesorios', label: 'Accesorios', icon: Gem },
      { id: 'regalos', label: 'Regalos', icon: Gift },
      { id: 'online', label: 'Compras online', icon: Package },
      { id: 'compras', label: 'Compras varias', icon: ShoppingBag },
    ]
  },
  {
    title: 'Entretenimiento',
    items: [
      { id: 'suscripciones', label: 'Streaming', icon: Tv },
      { id: 'cine', label: 'Cine', icon: Clapperboard },
      { id: 'eventos', label: 'Eventos y conciertos', icon: PartyPopper },
      { id: 'salidas', label: 'Salidas y rumba', icon: Sparkles },
      { id: 'juegos', label: 'Juegos y apuestas', icon: Gamepad2 },
      { id: 'hobbies', label: 'Hobbies', icon: Camera },
    ]
  },
  {
    title: 'Viajes',
    items: [
      { id: 'tiquetes', label: 'Tiquetes', icon: Plane },
      { id: 'hospedaje', label: 'Hospedaje', icon: Hotel },
      { id: 'paseos', label: 'Paseos', icon: Palmtree },
      { id: 'tours', label: 'Tours y actividades', icon: Map },
    ]
  },
  {
    title: 'Educación',
    items: [
      { id: 'educacion', label: 'Colegio y universidad', icon: GraduationCap },
      { id: 'cursos', label: 'Cursos y libros', icon: BookOpen },
      { id: 'utiles', label: 'Útiles y papelería', icon: Pencil },
    ]
  },
  {
    title: 'Familia y mascotas',
    items: [
      { id: 'hijos', label: 'Hijos', icon: Baby },
      { id: 'familia', label: 'Familia', icon: Users },
      { id: 'celebraciones', label: 'Celebraciones', icon: Cake },
      { id: 'donaciones', label: 'Donaciones', icon: HandHeart },
      { id: 'mascota', label: 'Mascota', icon: PawPrint },
    ]
  },
  {
    title: 'Trabajo y negocio',
    items: [
      { id: 'trabajo', label: 'Trabajo', icon: Briefcase },
      { id: 'negocio', label: 'Negocio', icon: Store },
      { id: 'software', label: 'Software y nube', icon: Cloud },
      { id: 'envios', label: 'Envíos', icon: Truck },
    ]
  },
  {
    title: 'Finanzas y obligaciones',
    items: [
      { id: 'credito', label: 'Créditos y préstamos', icon: HandCoins },
      { id: 'tarjeta', label: 'Tarjeta', icon: CreditCard },
      { id: 'impuestos', label: 'Impuestos y trámites', icon: Landmark },
      { id: 'seguros', label: 'Seguros y aportes', icon: Shield },
      { id: 'comisiones', label: 'Comisiones bancarias', icon: Percent },
      { id: 'pago', label: 'Pago / Ingreso', icon: Banknote },
      { id: 'inversion', label: 'Inversión', icon: TrendingUp },
      { id: 'ahorro', label: 'Ahorro', icon: PiggyBank },
      { id: 'transferencia', label: 'Transferencia', icon: ArrowLeftRight },
    ]
  },
  {
    title: 'Otros',
    items: [
      { id: 'otros', label: 'Otros', icon: Tags },
    ]
  }
];


// Flat list of all current icon items
export const ALL_ICON_ITEMS: IconItem[] = ICON_CATEGORIES.flatMap(cat => cat.items);

// Normalization / alias map for legacy saved icons
const LEGACY_ICON_ALIAS_MAP: Record<string, string> = {
  // Finanzas
  wallet: 'pago',
  building: 'administracion',
  credit_card: 'tarjeta',
  banknote: 'pago',
  coins: 'pago',
  circle_dollar: 'pago',
  dollar_sign: 'pago',
  etf: 'inversion',
  line_chart: 'inversion',
  candlestick: 'inversion',
  bitcoin: 'inversion',
  shield_check: 'ahorro',
  piggy_bank: 'ahorro',
  layers: 'transferencia',

  // Alimentación
  shopping_cart: 'mercado',
  utensils: 'restaurante',
  coffee: 'bebidas',
  pizza: 'comida_rapida',
  wine: 'licores',

  // Hogar
  home: 'hipoteca',
  zap: 'servicios',
  droplet: 'servicios',
  wifi: 'internet',
  hammer: 'mantenimiento',

  // Transporte
  car: 'parqueadero',
  fuel: 'gasolina',
  bus: 'publico',
  navigation: 'apps',
  plane: 'tiquetes',

  // Entretenimiento
  diversion: 'eventos',
  film: 'cine',
  tv: 'suscripciones',
  music: 'eventos',
  ticket: 'tiquetes',

  // General & Obligaciones
  shopping_bag: 'compras',
  regalo: 'regalos',
  dumbbell: 'gimnasio',
  heart_pulse: 'salud',
  sparkles: 'salidas',
  graduation_cap: 'educacion',
  paw_print: 'mascota',
  shield_alert: 'seguros',
  scale: 'impuestos',
  alert_circle: 'pago',
  briefcase: 'trabajo',
  file_text: 'pago',
  receipt: 'impuestos'
};

export function normalizeIconId(iconId?: string): string {
  if (!iconId) return 'pago';
  const clean = iconId.toLowerCase().trim();
  if (ALL_ICON_ITEMS.some(i => i.id === clean)) {
    return clean;
  }
  return LEGACY_ICON_ALIAS_MAP[clean] || 'pago';
}

export function getIconComponent(iconId?: string): React.ComponentType<{ className?: string }> {
  const normalizedId = normalizeIconId(iconId);
  const found = ALL_ICON_ITEMS.find(i => i.id === normalizedId);
  return found ? found.icon : Banknote;
}

export function getIconLabel(iconId?: string): string {
  const normalizedId = normalizeIconId(iconId);
  const found = ALL_ICON_ITEMS.find(i => i.id === normalizedId);
  return found ? found.label : 'Categoría';
}

interface IconPickerProps {
  selectedIconId?: string;
  onSelectIcon: (iconId: string) => void;
}

/** Indica si una categoría coincide con el texto buscado (nombre, grupo o palabras clave). */
function matchesQuery(item: IconItem, groupTitle: string, q: string): boolean {
  if (!q) return true;
  const label = normalizeText(item.label);
  if (label.includes(q) || normalizeText(groupTitle).includes(q)) return true;
  return (CATEGORY_KEYWORDS[item.id] || []).some(k => k.startsWith(q) || (q.length >= 4 && k.includes(q)));
}

export const IconPicker: React.FC<IconPickerProps> = ({ selectedIconId = 'pago', onSelectIcon }) => {
  const activeNormalized = normalizeIconId(selectedIconId);
  const [query, setQuery] = useState('');
  const q = normalizeText(query);

  // Grupos filtrados por la búsqueda (se ocultan los grupos vacíos)
  const groups = useMemo(
    () => ICON_CATEGORIES
      .map(cat => ({ ...cat, items: cat.items.filter(it => matchesQuery(it, cat.title, q)) }))
      .filter(cat => cat.items.length > 0),
    [q]
  );

  return (
    <div className="h-full min-h-0 flex flex-col gap-3">
      {/* Buscador: por nombre de categoría o por lo que compraste (ej. "uber", "netflix") */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Buscar categoría o comercio..."
          className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-2xl pl-9 pr-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-blue-500"
        />
      </div>

      <div className="flex-1 min-h-0 space-y-4 overflow-y-auto overscroll-contain p-1 pr-2 scrollbar-thin">
        {groups.length === 0 && (
          <p className="text-center text-xs text-slate-400 py-6">Sin resultados. Prueba con otra palabra.</p>
        )}
        {groups.map(cat => (
          <div key={cat.title} className="space-y-2">
            <h5 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 sticky top-0 bg-white/95 dark:bg-slate-900/95 py-1 z-10 backdrop-blur-sm">
              {cat.title}
            </h5>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {cat.items.map(item => {
                const Icon = item.icon;
                const isSelected = activeNormalized === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectIcon(item.id)}
                    className={`p-2.5 rounded-2xl border flex items-center gap-2.5 transition-all text-left ${
                      isSelected
                        ? 'bg-blue-600 text-white border-blue-500 shadow-md ring-2 ring-blue-400/50 scale-[1.02]'
                        : 'bg-slate-50 dark:bg-slate-950/80 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-400 hover:bg-blue-50/50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className={`p-1.5 rounded-xl ${isSelected ? 'bg-white/20 text-white' : 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 border border-slate-200/80 dark:border-slate-800'}`}>
                      <Icon className="w-4 h-4 flex-shrink-0" />
                    </div>
                    <span className="text-xs font-semibold leading-tight line-clamp-2">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

interface IconPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedIconId?: string;
  onSelectIcon: (iconId: string) => void;
  title?: string;
}

export const IconPickerModal: React.FC<IconPickerModalProps> = ({
  isOpen,
  onClose,
  selectedIconId = 'pago',
  onSelectIcon,
  title = 'Seleccionar Categoría'
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm overflow-y-auto p-4 pb-8 sm:p-6 flex justify-center items-start sm:items-center modal-backdrop-scroll">
      <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-3xl p-5 max-w-md w-full shadow-2xl animate-scaleUp h-[80vh] flex flex-col my-auto modal-card-scroll">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 mb-3">
          <h3 className="text-base font-bold text-slate-800 dark:text-white">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Un solo deslizador: el de la lista de categorías */}
        <div className="flex-1 min-h-0">
          <IconPicker
            selectedIconId={selectedIconId}
            onSelectIcon={(iconId) => {
              onSelectIcon(iconId);
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
};

interface IconPickerTriggerProps {
  selectedIconId?: string;
  onClick: () => void;
  label?: string;
}

export const IconPickerTrigger: React.FC<IconPickerTriggerProps> = ({
  selectedIconId = 'pago',
  onClick,
  label = 'Ícono'
}) => {
  const IconComponent = getIconComponent(selectedIconId);
  const iconLabel = getIconLabel(selectedIconId);

  return (
    <div>
      {label && (
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
          {label}
        </label>
      )}
      <button
        type="button"
        onClick={onClick}
        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 hover:border-blue-500 rounded-2xl p-2.5 flex items-center justify-between transition-all group"
      >
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800/50">
            <IconComponent className="w-4 h-4" />
          </div>
          <span className="text-xs font-semibold text-slate-800 dark:text-white">{iconLabel}</span>
        </div>
        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-500 transition-colors" />
      </button>
    </div>
  );
};
