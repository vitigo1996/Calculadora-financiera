// Pruebas del recordatorio diario
import { describe, it, expect } from 'vitest';
import { reminderDates } from '../reminderService';

const cfg = { enabled: true, time: '21:00' };

describe('reminderDates', () => {
  it('sin cambios hoy y antes de la hora: avisa hoy y los días siguientes', () => {
    const now = new Date(2026, 11, 16, 10, 0);
    const f = reminderDates(cfg, '2026-12-15', now);
    expect(f).toHaveLength(14);
    expect(f[0]).toEqual(new Date(2026, 11, 16, 21, 0));
    expect(f[1]).toEqual(new Date(2026, 11, 17, 21, 0));
  });

  it('con un cambio hoy: el primer aviso es mañana', () => {
    const now = new Date(2026, 11, 16, 10, 0);
    const f = reminderDates(cfg, '2026-12-16', now);
    expect(f).toHaveLength(13);
    expect(f[0]).toEqual(new Date(2026, 11, 17, 21, 0));
  });

  it('pasada la hora de hoy: el primer aviso es mañana', () => {
    const f = reminderDates(cfg, null, new Date(2026, 11, 16, 22, 0));
    expect(f[0]).toEqual(new Date(2026, 11, 17, 21, 0));
  });

  it('apagado: no programa nada', () => {
    expect(reminderDates({ enabled: false, time: '21:00' }, null)).toEqual([]);
  });
});
