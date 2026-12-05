// Consultas reutilizadas por varias rutas.
import { leerConfig } from './configuracion.js';
import { distanciaMetros } from './geo.js';
import { ahora, horasEntre } from './tiempo.js';
import { ESTADOS_ABIERTOS, criticidadSector, litrosPerdidos, prioridadSugerida } from './reglas.js';

export const codigoIncidencia = (id) => `FC-${String(id).padStart(4, '0')}`;
export const urlFoto = (archivo) => (archivo ? `/uploads/${archivo}` : null);

export const SELECT_INCIDENCIA = `
  SELECT i.*, s.nombre AS sector_nombre, c.nombre AS cuadrilla_nombre,
         r.nombre AS reportado_por_nombre, r.telefono AS reportado_por_telefono
    FROM incidencias i
    LEFT JOIN sectores s ON s.id = i.sector_id
    LEFT JOIN usuarios c ON c.id = i.cuadrilla_id
    LEFT JOIN usuarios r ON r.id = i.reportado_por`;

// Conteo de validaciones comunitarias (HU8) por incidencia.
function conteoValidaciones(db, ids) {
  const mapa = new Map();
  if (!ids.length) return mapa;
  const marcas = ids.map(() => '?').join(',');
  const filas = db.all(
    `SELECT v.incidencia_id, v.tipo, COUNT(*) AS n
       FROM validaciones v JOIN incidencias i ON i.id = v.incidencia_id
      WHERE v.incidencia_id IN (${marcas}) AND (v.fase = 'reporte' OR v.ciclo = i.ciclo)
      GROUP BY v.incidencia_id, v.tipo`,
    ids
  );
  for (const f of filas) {
    const c = mapa.get(f.incidencia_id) || { confirma_reporte: 0, confirma_solucion: 0, persiste_problema: 0 };
    c[f.tipo] = f.n;
    mapa.set(f.incidencia_id, c);
  }
  return mapa;
}

/**
 * Agrega campos calculados a las incidencias y oculta datos según quién mira.
 * vista: 'staff' (operador, cuadrilla, municipio), 'propia' (vecino que reportó), 'vecino', 'publica'.
 */
export function prepararIncidencias(db, filas, { vista = 'staff', usuarioId = null } = {}) {
  const metas = leerConfig(db, 'metas');
  const cuando = ahora();
  const conteos = conteoValidaciones(
    db,
    filas.map((f) => f.id)
  );
  return filas.map((f) => {
    const c = conteos.get(f.id) || { confirma_reporte: 0, confirma_solucion: 0, persiste_problema: 0 };
    const sugerida = prioridadSugerida(f, {
      confirmaciones: c.confirma_reporte,
      metaHoras: metas.horasAtencionFuga,
      cuando,
    });
    const abierta = ESTADOS_ABIERTOS.includes(f.estado);
    const horas = f.estado === 'descartada' ? null : horasEntre(f.created_at, f.resuelta_at || cuando);
    const base = {
      id: f.id,
      codigo: codigoIncidencia(f.id),
      tipo: f.tipo,
      magnitud: f.magnitud,
      descripcion: f.descripcion,
      referencia: f.referencia,
      lat: f.lat,
      lng: f.lng,
      sector_id: f.sector_id,
      sector_nombre: f.sector_nombre,
      estado: f.estado,
      abierta,
      prioridad: f.prioridad,
      prioridad_efectiva: f.prioridad || sugerida.prioridad,
      prioridad_sugerida: sugerida.prioridad,
      motivos_prioridad: sugerida.motivos,
      cuadrilla_id: f.cuadrilla_id,
      cuadrilla_nombre: f.cuadrilla_nombre,
      ciclo: f.ciclo,
      created_at: f.created_at,
      asignada_at: f.asignada_at,
      iniciada_at: f.iniciada_at,
      resuelta_at: f.resuelta_at,
      horas_transcurridas: horas,
      fuera_de_plazo: horas !== null && horas > metas.horasAtencionFuga,
      confirmaciones: c.confirma_reporte,
      validaciones_ok: c.confirma_solucion,
      validaciones_persiste: c.persiste_problema,
    };
    if (vista === 'publica') {
      delete base.descripcion;
      delete base.referencia;
      delete base.cuadrilla_id;
      return base;
    }
    const esPropia = usuarioId && f.reportado_por === usuarioId;
    if (vista === 'staff' || esPropia) {
      base.foto = urlFoto(f.foto);
      base.foto_cierre = urlFoto(f.foto_cierre);
      base.nota_cierre = f.nota_cierre;
      base.motivo_descarte = f.motivo_descarte;
      base.es_propia = Boolean(esPropia);
      base.litros_perdidos = Math.round(litrosPerdidos(f, metas, cuando));
    }
    if (vista === 'staff') {
      base.reportado_por = f.reportado_por;
      base.reportado_por_nombre = f.reportado_por_nombre;
      base.reportado_por_telefono = f.reportado_por_telefono;
    }
    return base;
  });
}

// Último registro de calidad de cada punto (HU5/HU6).
export function puntosConEstado(db, { incluirInactivos = false } = {}) {
  const filas = db.all(
    `SELECT p.*, s.nombre AS sector_nombre,
            m.turbidez, m.cloro, m.estado AS estado_medicion, m.medido_at, m.observacion
       FROM puntos p
       LEFT JOIN sectores s ON s.id = p.sector_id
       LEFT JOIN mediciones m ON m.id = (
         SELECT id FROM mediciones WHERE punto_id = p.id ORDER BY medido_at DESC, id DESC LIMIT 1)
      ${incluirInactivos ? '' : 'WHERE p.activo = 1'}
      ORDER BY p.nombre`
  );
  const cuando = ahora();
  return filas.map((p) => {
    const reciente = p.medido_at && horasEntre(p.medido_at, cuando) <= 14 * 24;
    let estado = 'sin_datos';
    if (reciente) estado = p.estado_medicion === 'ok' ? 'seguro' : p.estado_medicion === 'riesgo' ? 'no_seguro' : 'precaucion';
    return { ...p, estado, medicion_reciente: Boolean(reciente) };
  });
}

// Estado de calidad de cada sector: el peor estado entre sus puntos con medición reciente.
export function calidadPorSector(db) {
  const orden = { sin_datos: -1, seguro: 0, precaucion: 1, no_seguro: 2 };
  const traducir = { sin_datos: 'sin_datos', seguro: 'ok', precaucion: 'precaucion', no_seguro: 'riesgo' };
  const mapa = new Map();
  for (const p of puntosConEstado(db)) {
    if (!p.sector_id) continue;
    const actual = mapa.get(p.sector_id) || 'sin_datos';
    if (orden[p.estado] > orden[actual]) mapa.set(p.sector_id, p.estado);
    else if (!mapa.has(p.sector_id)) mapa.set(p.sector_id, p.estado);
  }
  const resultado = new Map();
  for (const [k, v] of mapa) resultado.set(k, traducir[v]);
  return resultado;
}

// Avisos de corte que están ocurriendo ahora, por sector.
export function cortesEnCursoPorSector(db) {
  const t = ahora();
  const filas = db.all(
    `SELECT sector_id, COUNT(*) AS n FROM avisos
      WHERE activo = 1 AND tipo IN ('corte_programado','corte_imprevisto')
        AND inicio <= ? AND (fin IS NULL OR fin > ?)
      GROUP BY sector_id`,
    [t, t]
  );
  return new Map(filas.map((f) => [f.sector_id, f.n]));
}

// Cuadrillas con su carga de trabajo actual.
export function cuadrillasConCarga(db) {
  return db.all(
    `SELECT u.id, u.nombre, u.email, u.telefono, u.sector_id, s.nombre AS sector_nombre,
            s.centro_lat AS base_lat, s.centro_lng AS base_lng,
            (SELECT COUNT(*) FROM incidencias i WHERE i.cuadrilla_id = u.id
               AND i.estado IN ('asignada','en_reparacion')) AS activas
       FROM usuarios u LEFT JOIN sectores s ON s.id = u.sector_id
      WHERE u.rol = 'cuadrilla' AND u.activo = 1
      ORDER BY u.nombre`
  );
}

// HU7: cuadrilla sugerida para un sector: la más cercana a la zona, considerando su carga de trabajo.
// Puntaje = distancia (km) entre la base de la cuadrilla y el sector + 0,6 por cada trabajo activo.
export function cuadrillaSugerida(cuadrillas, sector) {
  if (!cuadrillas.length || !sector) return null;
  const puntaje = (c) => {
    const km = c.base_lat == null ? 5 : distanciaMetros(c.base_lat, c.base_lng, sector.centro_lat, sector.centro_lng) / 1000;
    return km + 0.6 * c.activas;
  };
  return [...cuadrillas].sort((a, b) => puntaje(a) - puntaje(b))[0];
}

// HU7: ranking de zonas críticas.
export function zonasCriticas(db) {
  const metas = leerConfig(db, 'metas');
  const cuando = ahora();
  const sectores = db.all('SELECT * FROM sectores ORDER BY nombre');
  const abiertas = prepararIncidencias(
    db,
    db.all(`${SELECT_INCIDENCIA} WHERE i.estado IN ('reportada','asignada','en_reparacion')`)
  );
  const calidad = calidadPorSector(db);
  const cortes = cortesEnCursoPorSector(db);
  const cuadrillas = cuadrillasConCarga(db);
  return sectores
    .map((s) => {
      const propias = abiertas.filter((i) => i.sector_id === s.id);
      const crit = criticidadSector({
        abiertas: propias,
        calidad: calidad.get(s.id) || 'sin_datos',
        cortesActivos: cortes.get(s.id) || 0,
        metaHoras: metas.horasAtencionFuga,
        cuando,
      });
      const sugerida = cuadrillaSugerida(cuadrillas, s);
      return {
        id: s.id,
        nombre: s.nombre,
        poblacion: s.poblacion,
        centro_lat: s.centro_lat,
        centro_lng: s.centro_lng,
        poligono: JSON.parse(s.poligono),
        abiertas: propias.length,
        sin_asignar: propias.filter((i) => i.estado === 'reportada').length,
        vencidas: crit.vencidas,
        calidad: calidad.get(s.id) || 'sin_datos',
        cortes_en_curso: cortes.get(s.id) || 0,
        puntaje: crit.puntaje,
        nivel: crit.nivel,
        motivos: crit.motivos,
        cuadrilla_sugerida: sugerida ? { id: sugerida.id, nombre: sugerida.nombre } : null,
        incidencias: propias,
      };
    })
    .sort((a, b) => b.puntaje - a.puntaje || b.poblacion - a.poblacion);
}
