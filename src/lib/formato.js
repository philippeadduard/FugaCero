// Formatos de fecha, hora y números en español de Chile.
const TZ = 'America/Santiago';

const fFechaHora = new Intl.DateTimeFormat('es-CL', {
  timeZone: TZ,
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const fFecha = new Intl.DateTimeFormat('es-CL', { timeZone: TZ, day: 'numeric', month: 'long' });
const fFechaCorta = new Intl.DateTimeFormat('es-CL', { timeZone: TZ, day: 'numeric', month: 'short' });
const fHora = new Intl.DateTimeFormat('es-CL', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const fDiaHora = new Intl.DateTimeFormat('es-CL', {
  timeZone: TZ,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export const fechaHora = (iso) => (iso ? fFechaHora.format(new Date(iso)) : '—');
export const fecha = (iso) => (iso ? fFecha.format(new Date(iso)) : '—');
export const fechaCorta = (iso) => (iso ? fFechaCorta.format(new Date(iso)) : '—');
export const hora = (iso) => (iso ? fHora.format(new Date(iso)) : '—');
export const diaHora = (iso) => (iso ? fDiaHora.format(new Date(iso)) : '—');

export function hace(iso, ahora = Date.now()) {
  if (!iso) return '';
  const min = Math.round((ahora - new Date(iso).getTime()) / 60000);
  if (min < 0) {
    const falta = -min;
    if (falta < 60) return `en ${falta} min`;
    if (falta < 60 * 24) return `en ${Math.round(falta / 60)} h`;
    return `el ${fecha(iso)}`;
  }
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h${min % 60 && h < 6 ? ` ${min % 60} min` : ''}`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'ayer';
  if (d < 7) return `hace ${d} días`;
  return `el ${fecha(iso)}`;
}

export function horas(h) {
  if (h === null || h === undefined || Number.isNaN(h)) return '—';
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  const enteras = Math.floor(h);
  const min = Math.round((h - enteras) * 60);
  if (min === 60) return `${enteras + 1} h`;
  return min ? `${enteras} h ${min} min` : `${enteras} h`;
}

const fNum = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 });
const fEntero = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 });
export const numero = (n, decimales = 1) =>
  n === null || n === undefined || Number.isNaN(n)
    ? '—'
    : decimales === 0
      ? fEntero.format(n)
      : new Intl.NumberFormat('es-CL', { maximumFractionDigits: decimales }).format(n);
export const pct = (n) => (n === null || n === undefined ? '—' : `${fNum.format(n)} %`);

// Fecha local (YYYY-MM-DD) para inputs de tipo date.
export function fechaInput(date = new Date()) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
  return p;
}

// Convierte un valor de <input type="datetime-local"> (hora de Chile) a ISO.
export function localAIso(valor) {
  if (!valor) return null;
  return new Date(valor).toISOString();
}
