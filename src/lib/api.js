// Cliente HTTP de la API. Agrega el token de sesión y devuelve errores con mensajes legibles.
const CLAVE_SESION = 'fugacero.sesion';

export function leerSesion() {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_SESION)) || null;
  } catch {
    return null;
  }
}

export function guardarSesion(sesion) {
  try {
    if (sesion) localStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
    else localStorage.removeItem(CLAVE_SESION);
  } catch {
    /* almacenamiento no disponible */
  }
}

export class ErrorApi extends Error {
  constructor(status, mensaje) {
    super(mensaje);
    this.status = status;
  }
}

let alExpirar = null;
export const cuandoExpireSesion = (fn) => {
  alExpirar = fn;
};

export async function api(ruta, { method = 'GET', body, form, signal } = {}) {
  const headers = {};
  const sesion = leerSesion();
  if (sesion?.token) headers.Authorization = `Bearer ${sesion.token}`;
  let cuerpo;
  if (form) {
    cuerpo = form;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    cuerpo = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(`/api${ruta}`, { method, headers, body: cuerpo, signal });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ErrorApi(0, 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.');
  }
  const tipo = res.headers.get('content-type') || '';
  const datos = tipo.includes('application/json') ? await res.json() : await res.text();
  if (!res.ok) {
    if (res.status === 401 && sesion?.token && alExpirar) alExpirar();
    throw new ErrorApi(res.status, datos?.error || 'Algo salió mal. Inténtalo de nuevo.');
  }
  return datos;
}

// Descarga un archivo protegido (por ejemplo, el CSV del historial).
export async function descargar(ruta, nombre) {
  const sesion = leerSesion();
  const res = await fetch(`/api${ruta}`, { headers: { Authorization: `Bearer ${sesion?.token}` } });
  if (!res.ok) throw new ErrorApi(res.status, 'No se pudo descargar el archivo.');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
