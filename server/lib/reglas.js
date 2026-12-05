// Reglas del negocio de FugaCero: calidad del agua, prioridad, zonas críticas y agua perdida.
import { ahora, horasEntre } from './tiempo.js';

export const TIPOS_INCIDENCIA = ['fuga', 'corte', 'agua_turbia', 'baja_presion', 'otro'];
export const MAGNITUDES = ['pequena', 'mediana', 'grande'];
export const ESTADOS = ['reportada', 'asignada', 'en_reparacion', 'resuelta', 'descartada'];
export const ESTADOS_ABIERTOS = ['reportada', 'asignada', 'en_reparacion'];
export const PRIORIDADES = ['alta', 'media', 'baja'];

export const ETIQUETA_TIPO = {
  fuga: 'Fuga',
  corte: 'Corte de agua',
  agua_turbia: 'Agua turbia',
  baja_presion: 'Baja presión',
  otro: 'Otro problema',
};
export const ETIQUETA_MAGNITUD = { pequena: 'pequeña', mediana: 'mediana', grande: 'grande' };
export const ETIQUETA_ESTADO = {
  reportada: 'Reportada',
  asignada: 'Asignada',
  en_reparacion: 'En reparación',
  resuelta: 'Agua restablecida',
  descartada: 'Descartada',
};

const NIVEL = { baja: 1, media: 2, alta: 3 };
const NOMBRE_NIVEL = { 1: 'baja', 2: 'media', 3: 'alta' };

// ---------- HU5: calidad del agua ----------
// Número con coma decimal, como se escribe en Chile.
export const coma = (n) => String(Math.round(n * 100) / 100).replace('.', ',');

// Clasifica una medición de turbidez (UNT) y cloro libre residual (mg/L) según los umbrales.
export function evaluarCalidad({ turbidez, cloro }, u) {
  const orden = { ok: 0, precaucion: 1, riesgo: 2 };
  let estado = 'ok';
  const motivos = [];
  const subir = (nuevo) => {
    if (orden[nuevo] > orden[estado]) estado = nuevo;
  };
  if (turbidez > u.turbidezRiesgo) {
    subir('riesgo');
    motivos.push(`turbidez de ${coma(turbidez)} UNT (límite de riesgo: ${coma(u.turbidezRiesgo)} UNT)`);
  } else if (turbidez > u.turbidezMax) {
    subir('precaucion');
    motivos.push(`turbidez de ${coma(turbidez)} UNT (máximo recomendado: ${coma(u.turbidezMax)} UNT)`);
  }
  if (cloro < u.cloroMin) {
    subir('riesgo');
    motivos.push(`cloro libre de ${coma(cloro)} mg/L, bajo el mínimo de ${coma(u.cloroMin)} mg/L que asegura la desinfección`);
  } else if (cloro > u.cloroMax) {
    subir('precaucion');
    motivos.push(`cloro libre de ${coma(cloro)} mg/L (máximo: ${coma(u.cloroMax)} mg/L)`);
  }
  return { estado, motivos };
}

// Texto del aviso automático que reciben los vecinos del sector.
export function mensajeAlertaCalidad(puntoNombre, motivos, estado) {
  const recomendacion =
    estado === 'riesgo'
      ? 'Mientras se normaliza, hierve el agua antes de beberla o abastécete en un punto seguro del mapa.'
      : 'Deja correr el agua unos minutos; si sigue turbia, prefiere un punto seguro del mapa.';
  return `Medición en ${puntoNombre}: ${motivos.join(' y ')}. ${recomendacion}`;
}

// ---------- HU3: prioridad sugerida ----------
export function prioridadSugerida(inc, { confirmaciones = 0, metaHoras = 4, cuando = ahora() } = {}) {
  const motivos = [];
  let nivel;
  switch (inc.tipo) {
    case 'corte':
      nivel = 3;
      motivos.push('Corte de suministro');
      break;
    case 'agua_turbia':
      nivel = 3;
      motivos.push('Posible riesgo sanitario');
      break;
    case 'fuga':
      nivel = inc.magnitud === 'grande' ? 3 : inc.magnitud === 'pequena' ? 1 : 2;
      motivos.push(`Fuga ${ETIQUETA_MAGNITUD[inc.magnitud] || 'mediana'}`);
      break;
    case 'baja_presion':
      nivel = 2;
      motivos.push('Baja presión');
      break;
    default:
      nivel = 1;
      motivos.push('Otro problema');
  }
  if (confirmaciones >= 2) {
    nivel += 1;
    motivos.push(`${confirmaciones} vecinos lo confirmaron`);
  }
  const horas = horasEntre(inc.created_at, cuando);
  if (ESTADOS_ABIERTOS.includes(inc.estado) && horas > metaHoras) {
    nivel += 1;
    motivos.push(`Más de ${metaHoras} h sin resolver`);
  }
  return { prioridad: NOMBRE_NIVEL[Math.min(3, nivel)], motivos };
}

export const pesoPrioridad = (p) => NIVEL[p] || 1;

// ---------- HU7: zona crítica ----------
export function criticidadSector({ abiertas, calidad, cortesActivos, metaHoras = 4, cuando = ahora() }) {
  let puntaje = 0;
  const motivos = [];
  const pesos = { alta: 3, media: 2, baja: 1 };
  for (const inc of abiertas) puntaje += pesos[inc.prioridad_efectiva] || 1;
  if (abiertas.length) {
    const altas = abiertas.filter((i) => i.prioridad_efectiva === 'alta').length;
    motivos.push(
      `${abiertas.length} incidencia${abiertas.length > 1 ? 's' : ''} abierta${abiertas.length > 1 ? 's' : ''}` +
        (altas ? ` (${altas} de prioridad alta)` : '')
    );
  }
  const vencidas = abiertas.filter((i) => horasEntre(i.created_at, cuando) > metaHoras).length;
  if (vencidas) {
    puntaje += vencidas * 2;
    motivos.push(`${vencidas} fuera de plazo (más de ${metaHoras} h)`);
  }
  if (calidad === 'riesgo') {
    puntaje += 5;
    motivos.push('Calidad del agua en riesgo');
  } else if (calidad === 'precaucion') {
    puntaje += 2;
    motivos.push('Calidad del agua en precaución');
  }
  if (cortesActivos) {
    puntaje += cortesActivos * 3;
    motivos.push(`${cortesActivos} corte${cortesActivos > 1 ? 's' : ''} activo${cortesActivos > 1 ? 's' : ''}`);
  }
  const nivel = puntaje >= 8 ? 'critico' : puntaje >= 5 ? 'alto' : puntaje > 0 ? 'moderado' : 'normal';
  return { puntaje, nivel, motivos, vencidas };
}

// ---------- HU11 / HU12: agua perdida ----------
// Estimación referencial: caudal según magnitud × tiempo desde el reporte hasta el restablecimiento.
export function litrosPerdidos(inc, metas, cuando = ahora()) {
  if (inc.tipo !== 'fuga' || inc.estado === 'descartada') return 0;
  const caudal = metas.caudalLitrosMinuto?.[inc.magnitud || 'mediana'] ?? 15;
  const fin = inc.resuelta_at || cuando;
  const horas = Math.max(0, horasEntre(inc.created_at, fin) || 0);
  return caudal * horas * 60;
}

export function litrosLineaBase(inc, metas) {
  if (inc.tipo !== 'fuga' || inc.estado === 'descartada') return 0;
  const caudal = metas.caudalLitrosMinuto?.[inc.magnitud || 'mediana'] ?? 15;
  return caudal * metas.horasLineaBase * 60;
}
