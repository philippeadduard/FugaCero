// Métricas de tiempo de reparación (HU11), tablero municipal (HU12) y resumen semanal (HU10).
import { config } from '../config.js';
import { leerConfig } from './configuracion.js';
import { ahora, horasEntre, inicioSemana, rangoSemana, textoFecha, textoFechaHora, textoHoras, textoRango } from './tiempo.js';
import { ETIQUETA_TIPO, litrosLineaBase, litrosPerdidos } from './reglas.js';
import { calidadPorSector, cortesEnCursoPorSector, zonasCriticas } from './consultas.js';

const DIA = 24 * 3600 * 1000;

export const promedio = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
export function mediana(xs) {
  if (!xs.length) return null;
  const o = [...xs].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
}
export function percentil(xs, p) {
  if (!xs.length) return null;
  const o = [...xs].sort((a, b) => a - b);
  const i = Math.min(o.length - 1, Math.max(0, Math.ceil((p / 100) * o.length) - 1));
  return o[i];
}
const pct = (parte, total) => (total ? (parte / total) * 100 : null);
const redondear = (x, d = 1) => (x === null || x === undefined ? null : Math.round(x * 10 ** d) / 10 ** d);

// Rango por defecto: las últimas 8 semanas (7 completas + la actual).
export function rangoPorDefecto(desde, hasta) {
  const fin = hasta ? new Date(hasta) : new Date();
  const ini = desde ? new Date(desde) : new Date(inicioSemana(new Date(fin.getTime() - 7 * 7 * DIA)));
  return { desde: ini.toISOString(), hasta: fin.toISOString() };
}

function incidenciasDelPeriodo(db, desde, hasta, sectorId = null) {
  const params = [desde, hasta];
  let filtro = '';
  if (sectorId) {
    filtro = 'AND i.sector_id = ?';
    params.push(sectorId);
  }
  return db.all(
    `SELECT i.*, s.nombre AS sector_nombre, c.nombre AS cuadrilla_nombre
       FROM incidencias i
       LEFT JOIN sectores s ON s.id = i.sector_id
       LEFT JOIN usuarios c ON c.id = i.cuadrilla_id
      WHERE i.created_at >= ? AND i.created_at < ? AND i.estado != 'descartada' ${filtro}`,
    params
  );
}

const tiempos = (inc) => ({
  total: horasEntre(inc.created_at, inc.resuelta_at),
  respuesta: inc.asignada_at ? horasEntre(inc.created_at, inc.asignada_at) : null,
  terreno: inc.iniciada_at && inc.resuelta_at ? horasEntre(inc.iniciada_at, inc.resuelta_at) : null,
});

function resumenTiempos(lista, meta) {
  const resueltas = lista.filter((i) => i.resuelta_at);
  const totales = resueltas.map((i) => tiempos(i).total);
  const respuestas = lista.map((i) => tiempos(i).respuesta).filter((x) => x !== null);
  const terreno = resueltas.map((i) => tiempos(i).terreno).filter((x) => x !== null);
  const fugas = resueltas.filter((i) => i.tipo === 'fuga');
  const fugasEnMeta = fugas.filter((i) => tiempos(i).total <= meta).length;
  return {
    reportadas: lista.length,
    resueltas: resueltas.length,
    promedio_total_h: redondear(promedio(totales), 2),
    mediana_total_h: redondear(mediana(totales), 2),
    p90_total_h: redondear(percentil(totales, 90), 2),
    promedio_respuesta_h: redondear(promedio(respuestas), 2),
    promedio_terreno_h: redondear(promedio(terreno), 2),
    fugas_resueltas: fugas.length,
    fugas_en_meta: fugasEnMeta,
    pct_fugas_en_meta: redondear(pct(fugasEnMeta, fugas.length)),
  };
}

function semanasDelRango(desde, hasta) {
  const semanas = [];
  let cursor = inicioSemana(new Date(desde));
  const limite = new Date(hasta).getTime();
  while (cursor.getTime() < limite && semanas.length < 60) {
    const r = rangoSemana(cursor);
    semanas.push(r);
    cursor = r.fin;
  }
  return semanas;
}

// ---------- HU11 ----------
export function metricasReparacion(db, { desde, hasta } = {}) {
  const rango = rangoPorDefecto(desde, hasta);
  const metas = leerConfig(db, 'metas');
  const meta = metas.horasAtencionFuga;
  const lista = incidenciasDelPeriodo(db, rango.desde, rango.hasta);
  const cuando = ahora();

  const agrupar = (clave, etiqueta) => {
    const grupos = new Map();
    for (const i of lista) {
      const k = i[clave];
      if (k === null || k === undefined) continue;
      if (!grupos.has(k)) grupos.set(k, { id: k, nombre: etiqueta(i), items: [] });
      grupos.get(k).items.push(i);
    }
    return [...grupos.values()]
      .map((g) => ({ id: g.id, nombre: g.nombre, ...resumenTiempos(g.items, meta) }))
      .sort((a, b) => (a.mediana_total_h ?? 0) - (b.mediana_total_h ?? 0));
  };

  const tendencia = semanasDelRango(rango.desde, rango.hasta).map(({ inicio, fin }) => {
    const items = lista.filter((i) => i.created_at >= inicio.toISOString() && i.created_at < fin.toISOString());
    return { semana: inicio.toISOString(), etiqueta: textoFecha(inicio), ...resumenTiempos(items, meta) };
  });

  const tramos = [
    { etiqueta: 'Menos de 1 h', max: 1 },
    { etiqueta: '1 a 2 h', max: 2 },
    { etiqueta: '2 a 4 h', max: 4 },
    { etiqueta: '4 a 8 h', max: 8 },
    { etiqueta: '8 a 24 h', max: 24 },
    { etiqueta: 'Más de 24 h', max: Infinity },
  ];
  const fugasResueltas = lista.filter((i) => i.tipo === 'fuga' && i.resuelta_at);
  const distribucion = tramos.map((t, idx) => {
    const min = idx ? tramos[idx - 1].max : 0;
    const n = fugasResueltas.filter((i) => {
      const h = tiempos(i).total;
      return h > min && h <= t.max;
    }).length;
    return { tramo: t.etiqueta, fugas: n, dentro_meta: t.max <= meta };
  });

  const abiertas = db.all(
    `SELECT i.*, s.nombre AS sector_nombre, c.nombre AS cuadrilla_nombre FROM incidencias i
       LEFT JOIN sectores s ON s.id = i.sector_id LEFT JOIN usuarios c ON c.id = i.cuadrilla_id
      WHERE i.estado IN ('reportada','asignada','en_reparacion')`
  );
  const fueraDePlazo = abiertas
    .map((i) => ({
      id: i.id,
      codigo: `FC-${String(i.id).padStart(4, '0')}`,
      tipo: i.tipo,
      estado: i.estado,
      sector_nombre: i.sector_nombre,
      cuadrilla_nombre: i.cuadrilla_nombre,
      horas: redondear(horasEntre(i.created_at, cuando), 2),
    }))
    .filter((i) => i.horas > meta)
    .sort((a, b) => b.horas - a.horas);

  const masLentas = lista
    .filter((i) => i.resuelta_at)
    .map((i) => ({
      id: i.id,
      codigo: `FC-${String(i.id).padStart(4, '0')}`,
      tipo: i.tipo,
      sector_nombre: i.sector_nombre,
      cuadrilla_nombre: i.cuadrilla_nombre,
      horas: redondear(tiempos(i).total, 2),
    }))
    .sort((a, b) => b.horas - a.horas)
    .slice(0, 5);

  return {
    rango,
    meta_horas: meta,
    general: resumenTiempos(lista, meta),
    por_sector: agrupar('sector_id', (i) => i.sector_nombre),
    por_cuadrilla: agrupar('cuadrilla_id', (i) => i.cuadrilla_nombre),
    por_tipo: agrupar('tipo', (i) => ETIQUETA_TIPO[i.tipo]),
    tendencia,
    distribucion,
    fuera_de_plazo: fueraDePlazo,
    mas_lentas: masLentas,
  };
}

function aguaPerdida(lista, metas, cuando) {
  const fugas = lista.filter((i) => i.tipo === 'fuga');
  const resueltas = fugas.filter((i) => i.resuelta_at);
  const perdidaResueltas = resueltas.reduce((a, i) => a + litrosPerdidos(i, metas, cuando), 0);
  const baseResueltas = resueltas.reduce((a, i) => a + litrosLineaBase(i, metas), 0);
  const perdidaTotal = fugas.reduce((a, i) => a + litrosPerdidos(i, metas, cuando), 0);
  return {
    fugas: fugas.length,
    m3_perdidos: redondear(perdidaTotal / 1000, 1),
    m3_perdidos_resueltas: redondear(perdidaResueltas / 1000, 1),
    m3_linea_base: redondear(baseResueltas / 1000, 1),
    m3_evitados: redondear(Math.max(0, baseResueltas - perdidaResueltas) / 1000, 1),
    reduccion_pct: baseResueltas ? redondear((1 - perdidaResueltas / baseResueltas) * 100) : null,
  };
}

function validacionComunitaria(db, lista) {
  const resueltas = lista.filter((i) => i.estado === 'resuelta');
  if (!resueltas.length)
    return { reparaciones: 0, con_validacion: 0, confirmadas: 0, pct_confirmadas: null, pct_participacion: null };
  const marcas = resueltas.map(() => '?').join(',');
  const filas = db.all(
    `SELECT v.incidencia_id, v.tipo, COUNT(*) AS n FROM validaciones v JOIN incidencias i ON i.id = v.incidencia_id
      WHERE v.fase = 'solucion' AND v.ciclo = i.ciclo AND v.incidencia_id IN (${marcas})
      GROUP BY v.incidencia_id, v.tipo`,
    resueltas.map((i) => i.id)
  );
  const porInc = new Map();
  for (const f of filas) {
    const c = porInc.get(f.incidencia_id) || { ok: 0, no: 0 };
    if (f.tipo === 'confirma_solucion') c.ok += f.n;
    else c.no += f.n;
    porInc.set(f.incidencia_id, c);
  }
  const conValidacion = porInc.size;
  const confirmadas = [...porInc.values()].filter((c) => c.ok > 0 && c.no === 0).length;
  return {
    reparaciones: resueltas.length,
    con_validacion: conValidacion,
    confirmadas,
    pct_confirmadas: redondear(pct(confirmadas, conValidacion)),
    pct_participacion: redondear(pct(conValidacion, resueltas.length)),
  };
}

function calidadDelPeriodo(db, desde, hasta, sectorId = null) {
  const params = [desde, hasta];
  let filtro = '';
  if (sectorId) {
    filtro = 'AND p.sector_id = ?';
    params.push(sectorId);
  }
  const filas = db.all(
    `SELECT m.estado, COUNT(*) AS n FROM mediciones m JOIN puntos p ON p.id = m.punto_id
      WHERE m.medido_at >= ? AND m.medido_at < ? ${filtro} GROUP BY m.estado`,
    params
  );
  const total = filas.reduce((a, f) => a + f.n, 0);
  const ok = filas.find((f) => f.estado === 'ok')?.n || 0;
  return {
    mediciones: total,
    dentro_norma: ok,
    precaucion: filas.find((f) => f.estado === 'precaucion')?.n || 0,
    riesgo: filas.find((f) => f.estado === 'riesgo')?.n || 0,
    pct_dentro_norma: redondear(pct(ok, total)),
  };
}

// ---------- HU12 ----------
export function tableroMunicipal(db, { desde, hasta } = {}) {
  const rango = rangoPorDefecto(desde, hasta);
  const metas = leerConfig(db, 'metas');
  const cuando = ahora();
  const lista = incidenciasDelPeriodo(db, rango.desde, rango.hasta);
  const tiemposGen = resumenTiempos(lista, metas.horasAtencionFuga);
  const agua = aguaPerdida(lista, metas, cuando);
  const calidad = calidadDelPeriodo(db, rango.desde, rango.hasta);
  const zonas = zonasCriticas(db);
  const calidadSectores = calidadPorSector(db);
  const cortes = cortesEnCursoPorSector(db);

  const sectores = db.all('SELECT * FROM sectores ORDER BY nombre');
  const poblacionTotal = sectores.reduce((a, s) => a + s.poblacion, 0);
  const afectados = sectores.filter((s) => (cortes.get(s.id) || 0) > 0 || calidadSectores.get(s.id) === 'riesgo');
  const poblacionAfectada = afectados.reduce((a, s) => a + s.poblacion, 0);

  const puntos = db.all(
    `SELECT p.id, (SELECT estado FROM mediciones WHERE punto_id = p.id ORDER BY medido_at DESC LIMIT 1) AS estado,
            (SELECT medido_at FROM mediciones WHERE punto_id = p.id ORDER BY medido_at DESC LIMIT 1) AS medido_at
       FROM puntos p WHERE p.activo = 1`
  );
  const puntosSeguros = puntos.filter((p) => p.estado === 'ok' && horasEntre(p.medido_at, cuando) <= 14 * 24).length;

  const t = ahora();
  const alertasActivas = db.get(
    `SELECT COUNT(*) AS n FROM avisos WHERE activo = 1 AND tipo = 'riesgo_calidad' AND (fin IS NULL OR fin > ?)`,
    [t]
  ).n;
  const cortesProgramados = db.get(
    `SELECT COUNT(*) AS n FROM avisos WHERE activo = 1 AND tipo = 'corte_programado' AND inicio > ?`,
    [t]
  ).n;
  const abiertasAhora = db.get(
    `SELECT COUNT(*) AS n FROM incidencias WHERE estado IN ('reportada','asignada','en_reparacion')`
  ).n;
  const vecinos = db.get(`SELECT COUNT(*) AS n FROM usuarios WHERE rol = 'vecino' AND activo = 1`).n;

  const semanas = semanasDelRango(rango.desde, rango.hasta).map(({ inicio, fin }) => {
    const a = inicio.toISOString();
    const b = fin.toISOString();
    const items = lista.filter((i) => i.created_at >= a && i.created_at < b);
    const tt = resumenTiempos(items, metas.horasAtencionFuga);
    const ag = aguaPerdida(items, metas, cuando);
    const cal = calidadDelPeriodo(db, a, b);
    return {
      semana: a,
      etiqueta: textoFecha(inicio),
      reportadas: tt.reportadas,
      resueltas: tt.resueltas,
      pct_fugas_en_meta: tt.pct_fugas_en_meta,
      mediana_total_h: tt.mediana_total_h,
      m3_perdidos: ag.m3_perdidos,
      reduccion_pct: ag.reduccion_pct,
      pct_calidad: cal.pct_dentro_norma,
    };
  });

  const porTipo = Object.keys(ETIQUETA_TIPO).map((tipo) => ({
    tipo,
    nombre: ETIQUETA_TIPO[tipo],
    cantidad: lista.filter((i) => i.tipo === tipo).length,
  }));

  const porSector = sectores.map((s) => {
    const items = lista.filter((i) => i.sector_id === s.id);
    const tt = resumenTiempos(items, metas.horasAtencionFuga);
    const zona = zonas.find((z) => z.id === s.id);
    return {
      id: s.id,
      nombre: s.nombre,
      poblacion: s.poblacion,
      incidencias: items.length,
      por_mil_habitantes: s.poblacion ? redondear((items.length / s.poblacion) * 1000) : null,
      mediana_total_h: tt.mediana_total_h,
      pct_fugas_en_meta: tt.pct_fugas_en_meta,
      calidad: calidadSectores.get(s.id) || 'sin_datos',
      nivel: zona?.nivel || 'normal',
      abiertas: zona?.abiertas || 0,
      centro_lat: s.centro_lat,
      centro_lng: s.centro_lng,
      poligono: JSON.parse(s.poligono),
    };
  });

  return {
    rango,
    metas,
    entrega: {
      vecinos_registrados: vecinos,
      reportes_recibidos: lista.length,
      abiertas_ahora: abiertasAhora,
      mediciones_registradas: calidad.mediciones,
    },
    resultado: {
      pct_fugas_en_meta: tiemposGen.pct_fugas_en_meta,
      fugas_resueltas: tiemposGen.fugas_resueltas,
      mediana_total_h: tiemposGen.mediana_total_h,
      promedio_total_h: tiemposGen.promedio_total_h,
      agua,
    },
    impacto: {
      pct_calidad_dentro_norma: calidad.pct_dentro_norma,
      calidad,
      puntos_seguros: puntosSeguros,
      puntos_totales: puntos.length,
      alertas_calidad_activas: alertasActivas,
      cortes_en_curso: [...cortes.values()].reduce((a, b) => a + b, 0),
      cortes_programados: cortesProgramados,
      poblacion_total: poblacionTotal,
      poblacion_afectada: poblacionAfectada,
      sectores_afectados: afectados.map((s) => s.nombre),
    },
    validacion: validacionComunitaria(db, lista),
    semanas,
    por_tipo: porTipo,
    por_sector: porSector,
  };
}

// ---------- HU10 ----------
export function resumenSemanal(db, { fecha, sectorId = null } = {}) {
  const metas = leerConfig(db, 'metas');
  const cuando = ahora();
  // Por defecto: la última semana completa (lunes a domingo).
  const referencia = fecha ? new Date(fecha) : new Date(Date.now() - 7 * DIA);
  const { inicio, fin } = rangoSemana(referencia);
  const anterior = rangoSemana(new Date(inicio.getTime() - 3 * DIA));
  const a = inicio.toISOString();
  const b = fin.toISOString();
  const lista = incidenciasDelPeriodo(db, a, b, sectorId);
  const listaAnterior = incidenciasDelPeriodo(db, anterior.inicio.toISOString(), anterior.fin.toISOString(), sectorId);
  const tt = resumenTiempos(lista, metas.horasAtencionFuga);
  const ttAnt = resumenTiempos(listaAnterior, metas.horasAtencionFuga);
  const agua = aguaPerdida(lista, metas, cuando);
  const calidad = calidadDelPeriodo(db, a, b, sectorId);

  const filtroSector = sectorId ? 'AND (sector_id IS NULL OR sector_id = ?)' : '';
  const pAvisos = sectorId ? [a, b, sectorId] : [a, b];
  const avisosSemana = db.all(
    `SELECT tipo, COUNT(*) AS n FROM avisos WHERE created_at >= ? AND created_at < ? ${filtroSector}
      AND tipo != 'resumen_semanal' GROUP BY tipo`,
    pAvisos
  );
  const contar = (tipos) => avisosSemana.filter((x) => tipos.includes(x.tipo)).reduce((s, x) => s + x.n, 0);
  const pProx = sectorId ? [cuando, sectorId] : [cuando];
  const proximosCortes = db
    .all(
      `SELECT a.titulo, a.inicio, a.fin, s.nombre AS sector_nombre FROM avisos a LEFT JOIN sectores s ON s.id = a.sector_id
        WHERE a.activo = 1 AND a.tipo = 'corte_programado' AND a.inicio > ? ${filtroSector.replaceAll('sector_id', 'a.sector_id')}
        ORDER BY a.inicio LIMIT 5`,
      pProx
    )
    .map((c) => ({ ...c, texto_inicio: textoFechaHora(c.inicio) }));

  const validaciones = db.get(
    `SELECT COUNT(*) AS n, COUNT(DISTINCT usuario_id) AS vecinos FROM validaciones v JOIN incidencias i ON i.id = v.incidencia_id
      WHERE v.created_at >= ? AND v.created_at < ? ${sectorId ? 'AND i.sector_id = ?' : ''}`,
    sectorId ? [a, b, sectorId] : [a, b]
  );

  const sector = sectorId ? db.get('SELECT nombre FROM sectores WHERE id = ?', [sectorId]) : null;
  const comunidad = config.comunidad.nombre;
  const finVisible = new Date(fin.getTime() - DIA);
  const titulo = `Resumen semanal: ${textoRango(inicio, finVisible)}`;

  const porSector = sectorId
    ? []
    : db.all('SELECT id, nombre FROM sectores ORDER BY nombre').map((s) => {
        const items = lista.filter((i) => i.sector_id === s.id);
        const r = resumenTiempos(items, metas.horasAtencionFuga);
        return {
          id: s.id,
          nombre: s.nombre,
          reportadas: r.reportadas,
          resueltas: r.resueltas,
          mediana_total_h: r.mediana_total_h,
        };
      });

  const lineas = [];
  lineas.push(`FugaCero. ${titulo}`);
  lineas.push(sector ? `Sector ${sector.nombre} (${comunidad})` : `Comunidad ${comunidad}`);
  lineas.push('');
  lineas.push(
    `• ${tt.reportadas} problema${tt.reportadas === 1 ? '' : 's'} reportado${tt.reportadas === 1 ? '' : 's'} y ${tt.resueltas} resuelto${tt.resueltas === 1 ? '' : 's'}.`
  );
  if (tt.fugas_resueltas) {
    lineas.push(
      `• Las fugas se resolvieron en ${textoHoras(mediana(lista.filter((i) => i.tipo === 'fuga' && i.resuelta_at).map((i) => tiempos(i).total)))} (mediana); ` +
        `${Math.round(tt.pct_fugas_en_meta)} % dentro de la meta de ${metas.horasAtencionFuga} h.`
    );
  }
  if (agua.fugas) lineas.push(`• Agua perdida estimada por fugas: ${String(agua.m3_perdidos).replace('.', ',')} m³.`);
  if (calidad.mediciones) {
    lineas.push(
      `• Calidad del agua: ${Math.round(calidad.pct_dentro_norma)} % de ${calidad.mediciones} mediciones dentro de norma.`
    );
  }
  const alertas = contar(['riesgo_calidad']);
  const cortesN = contar(['corte_programado', 'corte_imprevisto']);
  const partesAvisos = [];
  if (alertas) partesAvisos.push(`${alertas} alerta${alertas === 1 ? '' : 's'} de calidad`);
  if (cortesN) partesAvisos.push(`${cortesN} aviso${cortesN === 1 ? '' : 's'} de corte`);
  if (partesAvisos.length) lineas.push(`• Se emitieron ${partesAvisos.join(' y ')}.`);
  if (validaciones.vecinos) {
    lineas.push(
      `• ${validaciones.vecinos} vecino${validaciones.vecinos === 1 ? '' : 's'} validaron reportes o reparaciones. ¡Gracias!`
    );
  }
  if (proximosCortes.length) {
    lineas.push('');
    lineas.push('Próximos cortes programados:');
    for (const c of proximosCortes)
      lineas.push(`• ${c.titulo}: ${c.texto_inicio}${c.sector_nombre ? ` (${c.sector_nombre})` : ''}`);
  }
  lineas.push('');
  lineas.push('¿Ves una fuga o el agua turbia? Repórtala en FugaCero con foto y ubicación.');

  return {
    titulo,
    semana_inicio: a,
    semana_fin: b,
    sector: sector?.nombre || null,
    comunidad,
    reportadas: tt.reportadas,
    resueltas: tt.resueltas,
    reportadas_semana_anterior: ttAnt.reportadas,
    mediana_total_h: tt.mediana_total_h,
    mediana_total_h_anterior: ttAnt.mediana_total_h,
    pct_fugas_en_meta: tt.pct_fugas_en_meta,
    fugas_resueltas: tt.fugas_resueltas,
    agua,
    calidad,
    alertas_calidad: alertas,
    avisos_corte: cortesN,
    validaciones: validaciones.n,
    vecinos_participantes: validaciones.vecinos,
    proximos_cortes: proximosCortes,
    por_sector: porSector,
    texto: lineas.join('\n'),
  };
}
