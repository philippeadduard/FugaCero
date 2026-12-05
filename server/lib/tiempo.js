// Utilidades de fecha y hora. Se guardan fechas ISO en UTC y se calculan semanas en hora de Chile.
import { config } from '../config.js';

const TZ = config.zonaHoraria;
const HORA = 3600 * 1000;

export const ahora = () => new Date().toISOString();

export const horasEntre = (desde, hasta) => {
  if (!desde || !hasta) return null;
  return (new Date(hasta).getTime() - new Date(desde).getTime()) / HORA;
};

export const sumarHoras = (fecha, horas) => new Date(new Date(fecha).getTime() + horas * HORA).toISOString();

// Partes de la fecha en la zona horaria de Chile.
function partesLocales(date) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
  });
  const p = Object.fromEntries(fmt.formatToParts(date).map((x) => [x.type, x.value]));
  const dias = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
  return {
    y: Number(p.year),
    m: Number(p.month),
    d: Number(p.day),
    h: Number(p.hour),
    mi: Number(p.minute),
    s: Number(p.second),
    diaSemana: dias[p.weekday],
  };
}

// Diferencia (ms) entre la hora local de Chile y UTC en un instante dado.
function offsetMs(date) {
  const p = partesLocales(date);
  const comoUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s);
  return comoUtc - Math.floor(date.getTime() / 1000) * 1000;
}

// Convierte una fecha/hora local de Chile a un Date (UTC).
export function localAUtc(y, m, d, h = 0, mi = 0) {
  const supuesto = Date.UTC(y, m - 1, d, h, mi);
  let resultado = supuesto - offsetMs(new Date(supuesto));
  // Segunda pasada por si cae justo en un cambio de horario.
  resultado = supuesto - offsetMs(new Date(resultado));
  return new Date(resultado);
}

export function fechaLocal(date) {
  const p = partesLocales(new Date(date));
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}

export function horaLocal(date) {
  return partesLocales(new Date(date)).h;
}

// Lunes 00:00 (hora de Chile) de la semana que contiene `fecha`, como Date UTC.
export function inicioSemana(fecha = new Date()) {
  const p = partesLocales(new Date(fecha));
  const base = new Date(Date.UTC(p.y, p.m - 1, p.d));
  base.setUTCDate(base.getUTCDate() - (p.diaSemana - 1));
  return localAUtc(base.getUTCFullYear(), base.getUTCMonth() + 1, base.getUTCDate());
}

// Rango [inicio, fin) de la semana (lunes a lunes) que contiene `fecha`.
export function rangoSemana(fecha = new Date()) {
  const inicio = inicioSemana(fecha);
  const p = partesLocales(new Date(inicio.getTime() + 12 * HORA));
  const sig = new Date(Date.UTC(p.y, p.m - 1, p.d));
  sig.setUTCDate(sig.getUTCDate() + 7);
  const fin = localAUtc(sig.getUTCFullYear(), sig.getUTCMonth() + 1, sig.getUTCDate());
  return { inicio, fin };
}

export function esLunesDespuesDeLas(hora, fecha = new Date()) {
  const p = partesLocales(fecha);
  return p.diaSemana === 1 && p.h >= hora;
}

const fmtFecha = new Intl.DateTimeFormat('es-CL', { timeZone: TZ, day: 'numeric', month: 'long' });
const fmtFechaHora = new Intl.DateTimeFormat('es-CL', {
  timeZone: TZ,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export const textoFecha = (d) => fmtFecha.format(new Date(d));

// "23 al 29 de noviembre" o "30 de noviembre al 6 de diciembre".
export function textoRango(desde, hasta) {
  const partes = (d) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat('es-CL', { timeZone: TZ, day: 'numeric', month: 'long' })
        .formatToParts(new Date(d))
        .map((x) => [x.type, x.value])
    );
    return { dia: p.day, mes: p.month };
  };
  const a = partes(desde);
  const b = partes(hasta);
  return a.mes === b.mes ? `${a.dia} al ${b.dia} de ${b.mes}` : `${a.dia} de ${a.mes} al ${b.dia} de ${b.mes}`;
}
export const textoFechaHora = (d) => fmtFechaHora.format(new Date(d));

export function textoHoras(h) {
  if (h === null || h === undefined || Number.isNaN(h)) return '—';
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  const horas = Math.floor(h);
  const min = Math.round((h - horas) * 60);
  return min ? `${horas} h ${min} min` : `${horas} h`;
}
