// Incidencias: reporte ciudadano (HU1), panel técnico (HU3), confirmación de la cuadrilla (HU4),
// asignación (HU7), validación comunitaria (HU8) e historial (HU9).
import express from 'express';
import { requiere } from '../lib/auth.js';
import { notificar, notificarRol, publicarAviso, cerrarAviso } from '../lib/avisos.js';
import {
  SELECT_INCIDENCIA,
  codigoIncidencia,
  cuadrillaSugerida,
  cuadrillasConCarga,
  prepararIncidencias,
} from '../lib/consultas.js';
import { distanciaMetros, sectorDePunto } from '../lib/geo.js';
import { ESTADOS, ETIQUETA_TIPO, MAGNITUDES, PRIORIDADES, TIPOS_INCIDENCIA } from '../lib/reglas.js';
import { descartarArchivo } from '../lib/subidas.js';
import { ahora, sumarHoras } from '../lib/tiempo.js';
import { entero, falla, fecha, numero, opcion, texto } from '../lib/validar.js';

const STAFF = ['operador', 'cuadrilla', 'municipio'];

export default function rutasIncidencias(db, subida) {
  const r = express.Router();

  const evento = (incidenciaId, usuarioId, tipo, detalle = null) =>
    db.run('INSERT INTO incidencia_eventos (incidencia_id, usuario_id, tipo, detalle, created_at) VALUES (?, ?, ?, ?, ?)', [
      incidenciaId,
      usuarioId,
      tipo,
      detalle,
      ahora(),
    ]);

  const buscar = (id) => db.get(`${SELECT_INCIDENCIA} WHERE i.id = ?`, [id]);

  const obtener = (id) => {
    const inc = buscar(id);
    if (!inc) falla(404, 'La incidencia no existe.');
    return inc;
  };

  const vistaPara = (usuario) => (STAFF.includes(usuario?.rol) ? 'staff' : usuario ? 'vecino' : 'publica');

  const detalle = (id, usuario) => {
    const [inc] = prepararIncidencias(db, [buscar(id)], { vista: vistaPara(usuario), usuarioId: usuario?.id });
    const eventos = db.all(
      `SELECT e.tipo, e.detalle, e.created_at, u.nombre AS usuario_nombre, u.rol AS usuario_rol
         FROM incidencia_eventos e LEFT JOIN usuarios u ON u.id = e.usuario_id
        WHERE e.incidencia_id = ? ORDER BY e.created_at, e.id`,
      [id]
    );
    // Los vecinos ven la línea de tiempo sin nombres de otras personas.
    inc.eventos = eventos.map((e) =>
      inc.es_propia || vistaPara(usuario) === 'staff'
        ? e
        : { ...e, usuario_nombre: e.usuario_rol === 'vecino' ? 'Un vecino' : e.usuario_nombre }
    );
    if (usuario?.rol === 'operador') {
      const sector = db.get('SELECT * FROM sectores WHERE id = ?', [inc.sector_id]);
      const sugerida = cuadrillaSugerida(cuadrillasConCarga(db), sector);
      inc.cuadrilla_sugerida = sugerida ? { id: sugerida.id, nombre: sugerida.nombre } : null;
    }
    if (usuario?.rol === 'vecino') {
      inc.mis_validaciones = db
        .all(`SELECT tipo FROM validaciones WHERE incidencia_id = ? AND usuario_id = ? AND (fase = 'reporte' OR ciclo = ?)`, [
          id,
          usuario.id,
          inc.ciclo,
        ])
        .map((v) => v.tipo);
    }
    return inc;
  };

  const puedeVerDetalle = (usuario, inc) => {
    if (!usuario) return false;
    if (usuario.rol === 'operador' || usuario.rol === 'municipio') return true;
    if (usuario.rol === 'cuadrilla') return inc.cuadrilla_id === usuario.id || inc.estado === 'reportada';
    return true; // los vecinos ven la información pública de cualquier incidencia
  };

  // ---------- HU1: reportar con foto y ubicación ----------
  r.post('/', requiere('vecino'), subida.single('foto'), (req, res) => {
    try {
      const tipo = opcion(req.body.tipo, 'tipo', TIPOS_INCIDENCIA, { requerido: true });
      const magnitud = tipo === 'fuga' ? opcion(req.body.magnitud, 'magnitud', MAGNITUDES) || 'mediana' : null;
      const descripcion = texto(req.body.descripcion, 'descripción', { max: 500 });
      const referencia = texto(req.body.referencia, 'referencia', { max: 200 });
      const lat = numero(req.body.lat, 'latitud', { requerido: true, min: -90, max: 90 });
      const lng = numero(req.body.lng, 'longitud', { requerido: true, min: -180, max: 180 });
      if (tipo === 'fuga' && !req.file) falla(400, 'Para reportar una fuga necesitamos una foto.');
      const sectores = db.all('SELECT * FROM sectores');
      const sector = sectorDePunto(sectores, lat, lng);
      if (!sector) falla(400, 'La ubicación está fuera del área de servicio de la comunidad. Marca el punto en el mapa.');

      const t = ahora();
      const id = db.transaction(() => {
        const { lastInsertRowid } = db.run(
          `INSERT INTO incidencias (tipo, magnitud, descripcion, referencia, lat, lng, sector_id, foto,
                                    estado, reportado_por, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'reportada', ?, ?, ?)`,
          [tipo, magnitud, descripcion, referencia, lat, lng, sector.id, req.file?.filename, req.usuario.id, t, t]
        );
        evento(lastInsertRowid, req.usuario.id, 'creada', `${ETIQUETA_TIPO[tipo]} reportada en ${sector.nombre}`);
        notificarRol(db, 'operador', {
          titulo: `Nuevo reporte ${codigoIncidencia(lastInsertRowid)}: ${ETIQUETA_TIPO[tipo]}`,
          mensaje: `${sector.nombre}${referencia ? ` · ${referencia}` : ''}`,
          enlace: `/operador?incidencia=${lastInsertRowid}`,
          nivel: tipo === 'fuga' && magnitud !== 'grande' ? 'info' : 'advertencia',
        });
        return lastInsertRowid;
      });
      res.status(201).json(detalle(id, req.usuario));
    } catch (err) {
      descartarArchivo(req.file);
      throw err;
    }
  });

  // Incidencias abiertas cerca de un punto: evita duplicados y permite confirmarlas (HU8).
  r.get('/cercanas', requiere(), (req, res) => {
    const lat = numero(req.query.lat, 'latitud', { requerido: true, min: -90, max: 90 });
    const lng = numero(req.query.lng, 'longitud', { requerido: true, min: -180, max: 180 });
    const radio = numero(req.query.radio, 'radio', { min: 10, max: 3000 }) ?? 200;
    const filas = db
      .all(`${SELECT_INCIDENCIA} WHERE i.estado IN ('reportada','asignada','en_reparacion')`)
      .map((f) => ({ ...f, distancia: distanciaMetros(lat, lng, f.lat, f.lng) }))
      .filter((f) => f.distancia <= radio)
      .sort((a, b) => a.distancia - b.distancia)
      .slice(0, 20);
    const items = prepararIncidencias(db, filas, { vista: vistaPara(req.usuario), usuarioId: req.usuario.id });
    items.forEach((it, idx) => (it.distancia_m = Math.round(filas[idx].distancia)));
    res.json({ items });
  });

  // Mis reportes (seguimiento) — vecino.
  r.get('/mias', requiere('vecino'), (req, res) => {
    const filas = db.all(`${SELECT_INCIDENCIA} WHERE i.reportado_por = ? ORDER BY i.created_at DESC LIMIT 100`, [req.usuario.id]);
    res.json({ items: prepararIncidencias(db, filas, { vista: 'vecino', usuarioId: req.usuario.id }) });
  });

  // Incidencias de mi sector para validar (HU8): abiertas y resueltas en los últimos 14 días.
  r.get('/mi-sector', requiere('vecino'), (req, res) => {
    const desde = sumarHoras(ahora(), -14 * 24);
    const filas = db.all(
      `${SELECT_INCIDENCIA}
        WHERE i.sector_id = ? AND (i.estado IN ('reportada','asignada','en_reparacion')
              OR (i.estado = 'resuelta' AND i.resuelta_at >= ?))
        ORDER BY CASE WHEN i.estado = 'resuelta' THEN 1 ELSE 0 END, i.created_at DESC`,
      [req.usuario.sector_id, desde]
    );
    const items = prepararIncidencias(db, filas, { vista: 'vecino', usuarioId: req.usuario.id });
    const mias = db.all(
      `SELECT v.incidencia_id, v.tipo FROM validaciones v JOIN incidencias i ON i.id = v.incidencia_id
        WHERE v.usuario_id = ? AND (v.fase = 'reporte' OR v.ciclo = i.ciclo)`,
      [req.usuario.id]
    );
    for (const it of items) it.mis_validaciones = mias.filter((m) => m.incidencia_id === it.id).map((m) => m.tipo);
    res.json({ items });
  });

  // ---------- HU3 / HU9: listado con filtros (panel e historial) ----------
  function filtros(req) {
    const cond = [];
    const params = [];
    const agregar = (condicion, ...valores) => {
      cond.push(condicion);
      params.push(...valores);
    };
    const estado = req.query.estado;
    if (estado === 'abiertas') {
      agregar(`i.estado IN ('reportada','asignada','en_reparacion')`);
    } else if (estado) {
      const lista = String(estado)
        .split(',')
        .filter((e) => ESTADOS.includes(e));
      if (lista.length) agregar(`i.estado IN (${lista.map(() => '?').join(',')})`, ...lista);
    }
    const sectorId = entero(req.query.sector_id, 'sector', { min: 1 });
    if (sectorId) agregar('i.sector_id = ?', sectorId);
    const tipo = opcion(req.query.tipo, 'tipo', TIPOS_INCIDENCIA);
    if (tipo) agregar('i.tipo = ?', tipo);
    const desde = fecha(req.query.desde, 'desde');
    if (desde) agregar('i.created_at >= ?', desde);
    const hasta = fecha(req.query.hasta, 'hasta');
    if (hasta) agregar('i.created_at < ?', hasta);
    if (req.usuario.rol === 'cuadrilla') {
      // La cuadrilla ve sus trabajos (y, si lo pide, los reportes aún sin asignar).
      agregar(
        "(i.cuadrilla_id = ? OR (? = 1 AND i.estado = 'reportada'))",
        req.usuario.id,
        req.query.incluir_sin_asignar === '1' ? 1 : 0
      );
    } else {
      const cuadrillaId = entero(req.query.cuadrilla_id, 'cuadrilla', { min: 1 });
      if (cuadrillaId) agregar('i.cuadrilla_id = ?', cuadrillaId);
    }
    const q = texto(req.query.q, 'búsqueda', { max: 80 });
    if (q) {
      const idBuscado = Number(q.replace(/^FC-?0*/i, ''));
      agregar(
        '(i.descripcion LIKE ? OR i.referencia LIKE ? OR i.id = ?)',
        `%${q}%`,
        `%${q}%`,
        Number.isInteger(idBuscado) ? idBuscado : -1
      );
    }
    return { where: cond.length ? `WHERE ${cond.join(' AND ')}` : '', params };
  }

  r.get('/', requiere(...STAFF), (req, res) => {
    const { where, params } = filtros(req);
    const porPagina = entero(req.query.por_pagina, 'por_pagina', { min: 1, max: 500 }) ?? 50;
    const pagina = entero(req.query.pagina, 'pagina', { min: 1 }) ?? 1;
    const total = db.get(`SELECT COUNT(*) AS n FROM incidencias i ${where}`, params).n;
    const filas = db.all(`${SELECT_INCIDENCIA} ${where} ORDER BY i.created_at DESC LIMIT ? OFFSET ?`, [
      ...params,
      porPagina,
      (pagina - 1) * porPagina,
    ]);
    res.json({
      items: prepararIncidencias(db, filas, { vista: 'staff' }),
      total,
      pagina,
      paginas: Math.max(1, Math.ceil(total / porPagina)),
    });
  });

  // HU9: exportar el historial filtrado a CSV (se abre en Excel).
  r.get('/exportar', requiere('operador', 'municipio'), (req, res) => {
    const { where, params } = filtros(req);
    const filas = prepararIncidencias(db, db.all(`${SELECT_INCIDENCIA} ${where} ORDER BY i.created_at DESC LIMIT 10000`, params));
    const cols = [
      ['codigo', 'Código'],
      ['tipo', 'Tipo'],
      ['magnitud', 'Magnitud'],
      ['estado', 'Estado'],
      ['prioridad_efectiva', 'Prioridad'],
      ['sector_nombre', 'Sector'],
      ['referencia', 'Referencia'],
      ['cuadrilla_nombre', 'Cuadrilla'],
      ['created_at', 'Reportada (UTC)'],
      ['asignada_at', 'Asignada (UTC)'],
      ['resuelta_at', 'Resuelta (UTC)'],
      ['horas_transcurridas', 'Horas de atención'],
      ['confirmaciones', 'Confirmaciones vecinos'],
      ['validaciones_ok', 'Reparación validada'],
      ['validaciones_persiste', 'Problema persiste'],
      ['lat', 'Latitud'],
      ['lng', 'Longitud'],
    ];
    const celda = (v) => {
      if (v === null || v === undefined) return '';
      let s = typeof v === 'number' ? String(Math.round(v * 100) / 100).replace('.', ',') : String(v);
      if (/^[=+\-@]/.test(s)) s = `'${s}`; // evita fórmulas al abrir en Excel
      return /[;"\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
    };
    const lineas = [cols.map((c) => c[1]).join(';')];
    for (const f of filas) lineas.push(cols.map(([k]) => celda(f[k])).join(';'));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="historial-incidencias.csv"');
    res.send(`﻿${lineas.join('\r\n')}`);
  });

  r.get('/:id', requiere(), (req, res) => {
    const id = entero(req.params.id, 'id', { requerido: true, min: 1 });
    const inc = obtener(id);
    if (!puedeVerDetalle(req.usuario, inc)) falla(403, 'No tienes acceso a esta incidencia.');
    res.json(detalle(id, req.usuario));
  });

  // ---------- HU3: priorizar ----------
  r.patch('/:id/prioridad', requiere('operador'), (req, res) => {
    const id = entero(req.params.id, 'id', { requerido: true, min: 1 });
    const inc = obtener(id);
    const prioridad = opcion(req.body.prioridad, 'prioridad', PRIORIDADES, { requerido: true });
    if (!['reportada', 'asignada', 'en_reparacion'].includes(inc.estado)) falla(409, 'Solo se priorizan incidencias abiertas.');
    db.transaction(() => {
      db.run('UPDATE incidencias SET prioridad = ?, priorizada_at = ?, updated_at = ? WHERE id = ?', [
        prioridad,
        ahora(),
        ahora(),
        id,
      ]);
      evento(id, req.usuario.id, 'priorizada', `Prioridad ${prioridad}`);
    });
    res.json(detalle(id, req.usuario));
  });

  // ---------- HU7: asignar cuadrilla ----------
  r.post('/:id/asignar', requiere('operador'), (req, res) => {
    const id = entero(req.params.id, 'id', { requerido: true, min: 1 });
    const inc = obtener(id);
    const cuadrillaId = entero(req.body.cuadrilla_id, 'cuadrilla', { requerido: true, min: 1 });
    const cuadrilla = db.get("SELECT * FROM usuarios WHERE id = ? AND rol = 'cuadrilla' AND activo = 1", [cuadrillaId]);
    if (!cuadrilla) falla(400, 'La cuadrilla no existe.');
    if (!['reportada', 'asignada', 'en_reparacion'].includes(inc.estado)) falla(409, 'La incidencia ya está cerrada.');
    asignar(inc, cuadrilla, req.usuario.id);
    res.json(detalle(id, req.usuario));
  });

  function asignar(inc, cuadrilla, operadorId) {
    const [calc] = prepararIncidencias(db, [inc]);
    const t = ahora();
    db.transaction(() => {
      db.run(
        `UPDATE incidencias SET cuadrilla_id = ?, estado = 'asignada', asignada_at = ?, iniciada_at = NULL,
                prioridad = COALESCE(prioridad, ?), priorizada_at = COALESCE(priorizada_at, ?), updated_at = ?
          WHERE id = ?`,
        [cuadrilla.id, t, calc.prioridad_efectiva, t, t, inc.id]
      );
      const reasignada = inc.cuadrilla_id && inc.cuadrilla_id !== cuadrilla.id;
      evento(inc.id, operadorId, reasignada ? 'reasignada' : 'asignada', `Asignada a ${cuadrilla.nombre}`);
      notificar(db, cuadrilla.id, {
        titulo: `Nuevo trabajo ${codigoIncidencia(inc.id)}: ${ETIQUETA_TIPO[inc.tipo]}`,
        mensaje: `${inc.sector_nombre} · prioridad ${calc.prioridad_efectiva}`,
        enlace: `/cuadrilla?incidencia=${inc.id}`,
        nivel: calc.prioridad_efectiva === 'alta' ? 'advertencia' : 'info',
      });
      notificar(db, inc.reportado_por, {
        titulo: `Tu reporte ${codigoIncidencia(inc.id)} fue asignado`,
        mensaje: `${cuadrilla.nombre} se hará cargo.`,
        enlace: `/vecino/reportes?incidencia=${inc.id}`,
      });
    });
  }

  // HU7: asignación masiva por zona crítica.
  r.post('/asignar-zona', requiere('operador'), (req, res) => {
    const sectorId = entero(req.body.sector_id, 'sector', { requerido: true, min: 1 });
    const cuadrillaId = entero(req.body.cuadrilla_id, 'cuadrilla', { requerido: true, min: 1 });
    const cuadrilla = db.get("SELECT * FROM usuarios WHERE id = ? AND rol = 'cuadrilla' AND activo = 1", [cuadrillaId]);
    if (!cuadrilla) falla(400, 'La cuadrilla no existe.');
    const pendientes = db.all(`${SELECT_INCIDENCIA} WHERE i.sector_id = ? AND i.estado = 'reportada'`, [sectorId]);
    db.transaction(() => pendientes.forEach((inc) => asignar(inc, cuadrilla, req.usuario.id)));
    res.json({ asignadas: pendientes.length, cuadrilla: cuadrilla.nombre });
  });

  // ---------- HU4: la cuadrilla inicia y confirma el agua restablecida ----------
  const exigirCuadrillaAsignada = (req, inc) => {
    if (req.usuario.rol === 'cuadrilla' && inc.cuadrilla_id !== req.usuario.id) {
      falla(403, 'Esta incidencia está asignada a otra cuadrilla.');
    }
  };

  r.post('/:id/iniciar', requiere('cuadrilla', 'operador'), (req, res) => {
    const id = entero(req.params.id, 'id', { requerido: true, min: 1 });
    const inc = obtener(id);
    exigirCuadrillaAsignada(req, inc);
    if (inc.estado !== 'asignada') falla(409, 'Solo se inicia una incidencia asignada.');
    db.transaction(() => {
      db.run("UPDATE incidencias SET estado = 'en_reparacion', iniciada_at = ?, updated_at = ? WHERE id = ?", [
        ahora(),
        ahora(),
        id,
      ]);
      evento(id, req.usuario.id, 'iniciada', 'La cuadrilla comenzó la reparación');
      notificar(db, inc.reportado_por, {
        titulo: `Están reparando tu reporte ${codigoIncidencia(id)}`,
        mensaje: `${inc.cuadrilla_nombre || 'La cuadrilla'} está trabajando en el lugar.`,
        enlace: `/vecino/reportes?incidencia=${id}`,
      });
    });
    res.json(detalle(id, req.usuario));
  });

  r.post('/:id/resolver', requiere('cuadrilla', 'operador'), subida.single('foto'), (req, res) => {
    try {
      const id = entero(req.params.id, 'id', { requerido: true, min: 1 });
      const inc = obtener(id);
      exigirCuadrillaAsignada(req, inc);
      if (!['asignada', 'en_reparacion'].includes(inc.estado)) falla(409, 'La incidencia debe estar asignada o en reparación.');
      const nota = texto(req.body.nota, 'nota', { max: 500 });
      const t = ahora();
      db.transaction(() => {
        db.run(
          `UPDATE incidencias SET estado = 'resuelta', resuelta_at = ?,
                  nota_cierre = ?, foto_cierre = COALESCE(?, foto_cierre), updated_at = ? WHERE id = ?`,
          [t, nota, req.file?.filename ?? null, t, id]
        );
        evento(id, req.usuario.id, 'resuelta', nota ? `Agua restablecida: ${nota}` : 'Agua restablecida');
        // Avisa al vecino que reportó y a quienes confirmaron, para que validen (HU8).
        const interesados = new Set([inc.reportado_por]);
        for (const v of db.all("SELECT usuario_id FROM validaciones WHERE incidencia_id = ? AND fase = 'reporte'", [id])) {
          interesados.add(v.usuario_id);
        }
        for (const uid of interesados) {
          notificar(db, uid, {
            titulo: `Agua restablecida: ${codigoIncidencia(id)}`,
            mensaje: '¿Se solucionó? Confírmalo en FugaCero para cerrar el ciclo.',
            enlace: `/vecino/sector?incidencia=${id}`,
            nivel: 'info',
          });
        }
        // Se cierran los avisos ligados a la incidencia y, si era un corte, se avisa al sector.
        for (const a of db.all('SELECT id FROM avisos WHERE incidencia_id = ? AND activo = 1', [id])) cerrarAviso(db, a.id);
        if (inc.tipo === 'corte') {
          publicarAviso(db, {
            tipo: 'restablecimiento',
            nivel: 'info',
            titulo: `Agua restablecida en ${inc.sector_nombre}`,
            mensaje: 'El suministro volvió a la normalidad. Deja correr el agua unos minutos antes de usarla.',
            sector_id: inc.sector_id,
            fin: sumarHoras(t, 24),
            automatico: true,
            incidencia_id: id,
          });
        }
      });
      res.json(detalle(id, req.usuario));
    } catch (err) {
      descartarArchivo(req.file);
      throw err;
    }
  });

  // El operador descarta reportes duplicados o falsos.
  r.post('/:id/descartar', requiere('operador'), (req, res) => {
    const id = entero(req.params.id, 'id', { requerido: true, min: 1 });
    const inc = obtener(id);
    const motivo = texto(req.body.motivo, 'motivo', { requerido: true, min: 3, max: 300 });
    if (!['reportada', 'asignada'].includes(inc.estado)) falla(409, 'Solo se descartan reportes que aún no se reparan.');
    db.transaction(() => {
      db.run("UPDATE incidencias SET estado = 'descartada', motivo_descarte = ?, updated_at = ? WHERE id = ?", [
        motivo,
        ahora(),
        id,
      ]);
      evento(id, req.usuario.id, 'descartada', motivo);
      notificar(db, inc.reportado_por, {
        titulo: `Tu reporte ${codigoIncidencia(id)} fue cerrado sin reparación`,
        mensaje: motivo,
        enlace: `/vecino/reportes?incidencia=${id}`,
      });
    });
    res.json(detalle(id, req.usuario));
  });

  // El operador reabre una incidencia si la comunidad indica que el problema persiste (HU8).
  r.post('/:id/reabrir', requiere('operador'), (req, res) => {
    const id = entero(req.params.id, 'id', { requerido: true, min: 1 });
    const inc = obtener(id);
    const motivo = texto(req.body.motivo, 'motivo', { max: 300 }) || 'La comunidad indica que el problema persiste';
    if (inc.estado !== 'resuelta') falla(409, 'Solo se reabre una incidencia resuelta.');
    const t = ahora();
    db.transaction(() => {
      db.run(
        `UPDATE incidencias SET estado = CASE WHEN cuadrilla_id IS NULL THEN 'reportada' ELSE 'asignada' END,
                ciclo = ciclo + 1, resuelta_at = NULL, iniciada_at = NULL,
                asignada_at = CASE WHEN cuadrilla_id IS NULL THEN asignada_at ELSE ? END, updated_at = ?
          WHERE id = ?`,
        [t, t, id]
      );
      evento(id, req.usuario.id, 'reabierta', motivo);
      if (inc.cuadrilla_id) {
        notificar(db, inc.cuadrilla_id, {
          titulo: `Se reabrió ${codigoIncidencia(id)}`,
          mensaje: motivo,
          enlace: `/cuadrilla?incidencia=${id}`,
          nivel: 'advertencia',
        });
      }
    });
    res.json(detalle(id, req.usuario));
  });

  // ---------- HU8: validación comunitaria ----------
  r.post('/:id/validar', requiere('vecino'), (req, res) => {
    const id = entero(req.params.id, 'id', { requerido: true, min: 1 });
    const inc = obtener(id);
    const tipo = opcion(req.body.tipo, 'tipo', ['confirma_reporte', 'confirma_solucion', 'persiste_problema'], {
      requerido: true,
    });
    const comentario = texto(req.body.comentario, 'comentario', { max: 300 });
    const t = ahora();
    if (tipo === 'confirma_reporte') {
      if (!['reportada', 'asignada', 'en_reparacion'].includes(inc.estado)) {
        falla(409, 'Solo se confirman reportes que siguen abiertos.');
      }
      if (inc.reportado_por === req.usuario.id) falla(409, 'No puedes confirmar tu propio reporte.');
      const ya = db.get("SELECT id FROM validaciones WHERE incidencia_id = ? AND usuario_id = ? AND fase = 'reporte'", [
        id,
        req.usuario.id,
      ]);
      if (ya) falla(409, 'Ya confirmaste este reporte.');
      db.transaction(() => {
        db.run(
          `INSERT INTO validaciones (incidencia_id, usuario_id, fase, tipo, ciclo, comentario, created_at)
           VALUES (?, ?, 'reporte', 'confirma_reporte', 1, ?, ?)`,
          [id, req.usuario.id, comentario, t]
        );
        evento(id, req.usuario.id, 'confirmada', 'Un vecino confirmó el reporte');
      });
    } else {
      if (inc.estado !== 'resuelta') falla(409, 'Solo se valida una reparación ya informada por la cuadrilla.');
      const relacionado =
        inc.reportado_por === req.usuario.id ||
        inc.sector_id === req.usuario.sector_id ||
        db.get("SELECT id FROM validaciones WHERE incidencia_id = ? AND usuario_id = ? AND fase = 'reporte'", [
          id,
          req.usuario.id,
        ]);
      if (!relacionado) falla(403, 'Solo validan vecinos del sector o quienes reportaron.');
      db.transaction(() => {
        db.run(
          `INSERT INTO validaciones (incidencia_id, usuario_id, fase, tipo, ciclo, comentario, created_at)
           VALUES (?, ?, 'solucion', ?, ?, ?, ?)
           ON CONFLICT(incidencia_id, usuario_id, fase, ciclo)
           DO UPDATE SET tipo = excluded.tipo, comentario = excluded.comentario, created_at = excluded.created_at`,
          [id, req.usuario.id, tipo, inc.ciclo, comentario, t]
        );
        evento(
          id,
          req.usuario.id,
          tipo === 'confirma_solucion' ? 'validada' : 'persiste',
          tipo === 'confirma_solucion'
            ? 'Un vecino confirmó que se solucionó'
            : `Un vecino indica que el problema persiste${comentario ? `: ${comentario}` : ''}`
        );
        if (tipo === 'persiste_problema') {
          notificarRol(db, 'operador', {
            titulo: `Validación comunitaria: ${codigoIncidencia(id)} sigue con problemas`,
            mensaje: comentario || 'Un vecino indica que el problema persiste. Revisa si corresponde reabrir.',
            enlace: `/operador?incidencia=${id}`,
            nivel: 'advertencia',
          });
        }
      });
    }
    res.json(detalle(id, req.usuario));
  });

  return r;
}
