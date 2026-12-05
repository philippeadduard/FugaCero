// Errores HTTP y validación de datos de entrada.

export class HttpError extends Error {
  constructor(status, mensaje) {
    super(mensaje);
    this.status = status;
  }
}

export const falla = (status, mensaje) => {
  throw new HttpError(status, mensaje);
};

export function texto(valor, campo, { requerido = false, max = 500, min = 0 } = {}) {
  if (valor === undefined || valor === null || String(valor).trim() === '') {
    if (requerido) falla(400, `Falta el campo «${campo}».`);
    return null;
  }
  const t = String(valor).trim();
  if (t.length < min) falla(400, `«${campo}» debe tener al menos ${min} caracteres.`);
  if (t.length > max) falla(400, `«${campo}» no puede superar ${max} caracteres.`);
  return t;
}

export function numero(valor, campo, { requerido = false, min = -Infinity, max = Infinity } = {}) {
  if (valor === undefined || valor === null || valor === '') {
    if (requerido) falla(400, `Falta el campo «${campo}».`);
    return null;
  }
  const n = Number(String(valor).replace(',', '.'));
  if (!Number.isFinite(n)) falla(400, `«${campo}» debe ser un número.`);
  if (n < min || n > max) falla(400, `«${campo}» debe estar entre ${min} y ${max}.`);
  return n;
}

export function entero(valor, campo, opciones = {}) {
  const n = numero(valor, campo, opciones);
  if (n !== null && !Number.isInteger(n)) falla(400, `«${campo}» debe ser un número entero.`);
  return n;
}

export function opcion(valor, campo, lista, { requerido = false } = {}) {
  if (valor === undefined || valor === null || valor === '') {
    if (requerido) falla(400, `Falta el campo «${campo}».`);
    return null;
  }
  if (!lista.includes(valor)) falla(400, `«${campo}» no es válido. Opciones: ${lista.join(', ')}.`);
  return valor;
}

export function fecha(valor, campo, { requerido = false } = {}) {
  if (valor === undefined || valor === null || valor === '') {
    if (requerido) falla(400, `Falta el campo «${campo}».`);
    return null;
  }
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) falla(400, `«${campo}» no es una fecha válida.`);
  return d.toISOString();
}

export function email(valor) {
  const e = texto(valor, 'correo', { requerido: true, max: 120 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) falla(400, 'El correo no es válido.');
  return e;
}
