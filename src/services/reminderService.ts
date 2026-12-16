// =============================================================
// Recordatorio diario: si en el día no hubo ningún cambio en la app,
// a la hora elegida llega la notificación "Recuerda registrar tus gastos".
// Se programan los próximos días por adelantado (así llega aunque no se abra
// la app); cada cambio quita el aviso de hoy y deja programados los siguientes.
// =============================================================
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

export interface ReminderConfig {
  enabled: boolean;
  time: string; // HH:MM
}

const CONFIG_KEY = 'app_reminder';
const ACTIVITY_KEY = 'app_last_activity';
const DIAS = 14;
const BASE_ID = 7100;
const DEFAULT_CONFIG: ReminderConfig = { enabled: true, time: '21:00' };

const read = (k: string) => {
  try { return localStorage.getItem(k); } catch { return null; }
};
const write = (k: string, v: string) => {
  try { localStorage.setItem(k, v); } catch { /* almacenamiento no disponible */ }
};
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

export function getReminderConfig(): ReminderConfig {
  try {
    const c = JSON.parse(read(CONFIG_KEY) || 'null');
    if (c && typeof c.enabled === 'boolean' && /^\d{2}:\d{2}$/.test(c.time)) return c;
  } catch { /* valor dañado: se usa el de fábrica */ }
  return DEFAULT_CONFIG;
}

/** Días (desde hoy) en que debe sonar: hoy solo si no hubo cambios y la hora no ha pasado. */
export function reminderDates(config: ReminderConfig, lastActivity: string | null, now: Date = new Date()): Date[] {
  if (!config.enabled) return [];
  const [h, m] = config.time.split(':').map(Number);
  const out: Date[] = [];
  for (let k = 0; k < DIAS; k++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k, h, m);
    if (k === 0 && (lastActivity === dayKey(now) || at <= now)) continue;
    out.push(at);
  }
  return out;
}

let cola: Promise<void> = Promise.resolve();

/** Vuelve a programar los avisos según la configuración y el último cambio. */
function reprogramar(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return Promise.resolve();
  cola = cola.then(async () => {
    try {
      await LocalNotifications.cancel({ notifications: Array.from({ length: DIAS }, (_, i) => ({ id: BASE_ID + i })) });
      const fechas = reminderDates(getReminderConfig(), read(ACTIVITY_KEY));
      if (fechas.length === 0) return;
      if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;
      await LocalNotifications.schedule({
        notifications: fechas.map((at, i) => ({
          id: BASE_ID + i,
          title: 'Mis Finanzas',
          body: 'Recuerda registrar tus gastos.',
          schedule: { at, allowWhileIdle: true },
        })),
      });
    } catch (e) {
      console.warn('No se pudo programar el recordatorio', e);
    }
  });
  return cola;
}

/** Al abrir la app: pide permiso si el recordatorio está activo y programa los avisos. */
export async function initReminder(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  if (getReminderConfig().enabled) {
    try {
      const p = await LocalNotifications.checkPermissions();
      if (p.display === 'prompt' || p.display === 'prompt-with-rationale') await LocalNotifications.requestPermissions();
    } catch { /* sin permiso: no se programa */ }
  }
  await reprogramar();
}

/** Marca que hoy hubo un cambio: el aviso de hoy ya no se envía. */
export function markActivity(): void {
  write(ACTIVITY_KEY, dayKey(new Date()));
  void reprogramar();
}

/** Guarda la configuración (cuenta como cambio del día) y reprograma. Devuelve false si no hay permiso. */
export async function saveReminderConfig(config: ReminderConfig): Promise<boolean> {
  write(CONFIG_KEY, JSON.stringify(config));
  let permitido = true;
  if (config.enabled && Capacitor.isNativePlatform()) {
    try {
      let p = await LocalNotifications.checkPermissions();
      if (p.display !== 'granted') p = await LocalNotifications.requestPermissions();
      permitido = p.display === 'granted';
    } catch { permitido = false; }
  }
  markActivity();
  return permitido;
}
