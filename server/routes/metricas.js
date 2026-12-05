// Métricas (HU11), tablero municipal (HU12) y resumen semanal (HU10).
import express from 'express';
import { requiere } from '../lib/auth.js';
import { publicarAviso } from '../lib/avisos.js';
import { metricasReparacion, resumenSemanal, tableroMunicipal } from '../lib/metricas.js';
import { ahora, fechaLocal, inicioSemana, rangoSemana, sumarHoras } from '../lib/tiempo.js';
import { entero, fecha } from '../lib/validar.js';

export function rutasMetricas(db) {
  const r = express.Router();

  r.get('/reparacion', requiere('operador', 'municipio'), (req, res) => {
    res.json(metricasReparacion(db, { desde: fecha(req.query.desde, 'desde'), hasta: fecha(req.query.hasta, 'hasta') }));
  });

  r.get('/tablero', requiere('municipio', 'operador'), (req, res) => {
    res.json(tableroMunicipal(db, { desde: fecha(req.query.desde, 'desde'), hasta: fecha(req.query.hasta, 'hasta') }));
  });

  return r;
}

// Publica el resumen de la semana que contiene `fecha` como aviso para toda la comunidad.
export function publicarResumen(db, { fecha: f, usuarioId = null } = {}) {
  const resumen = resumenSemanal(db, { fecha: f });
  const clave = `resumen-${fechaLocal(resumen.semana_inicio)}`;
  const existente = db.get('SELECT id FROM avisos WHERE clave = ?', [clave]);
  if (existente) return { publicado: false, aviso_id: existente.id, resumen };
  const avisoId = publicarAviso(db, {
    tipo: 'resumen_semanal',
    nivel: 'info',
    titulo: resumen.titulo,
    mensaje: resumen.texto.split('\n').slice(1).join('\n').trim(),
    sector_id: null,
    fin: sumarHoras(ahora(), 7 * 24),
    automatico: !usuarioId,
    clave,
    creado_por: usuarioId,
  });
  return { publicado: true, aviso_id: avisoId, resumen };
}

// Publicación automática: desde el lunes a las 08:00 se publica el resumen de la semana anterior.
export function revisarResumenAutomatico(db, ahoraFecha = new Date()) {
  const lunes = inicioSemana(ahoraFecha);
  const desde = new Date(lunes.getTime() + 8 * 3600 * 1000);
  if (ahoraFecha < desde) return null;
  const semanaAnterior = rangoSemana(new Date(lunes.getTime() - 3 * 24 * 3600 * 1000));
  return publicarResumen(db, { fecha: semanaAnterior.inicio.toISOString() });
}

export function rutasResumen(db) {
  const r = express.Router();

  // Público: cualquier persona puede ver el resumen de la comunidad o de un sector.
  r.get('/', (req, res) => {
    const sectorId = entero(req.query.sector_id, 'sector', { min: 1 });
    res.json(resumenSemanal(db, { fecha: fecha(req.query.fecha, 'fecha'), sectorId }));
  });

  r.get('/publicados', (_req, res) => {
    const items = db.all(
      `SELECT id, titulo, mensaje, created_at, automatico FROM avisos WHERE tipo = 'resumen_semanal'
        ORDER BY created_at DESC LIMIT 12`
    );
    res.json({ items });
  });

  r.post('/publicar', requiere('operador'), (req, res) => {
    const resultado = publicarResumen(db, { fecha: fecha(req.body.fecha, 'fecha'), usuarioId: req.usuario.id });
    res.status(resultado.publicado ? 201 : 200).json(resultado);
  });

  return r;
}
