// Datos públicos (mapa de puntos seguros, HU6) y configuración (metas y umbrales).
import express from 'express';
import { config } from '../config.js';
import { requiere } from '../lib/auth.js';
import { avisosVigentes } from '../lib/avisos.js';
import { guardarConfig, leerConfig } from '../lib/configuracion.js';
import {
  SELECT_INCIDENCIA,
  calidadPorSector,
  cortesEnCursoPorSector,
  prepararIncidencias,
  puntosConEstado,
} from '../lib/consultas.js';
import { numero } from '../lib/validar.js';

export function rutasPublico(db) {
  const r = express.Router();

  // HU6: mapa público, sin iniciar sesión.
  r.get('/mapa', (_req, res) => {
    const calidad = calidadPorSector(db);
    const cortes = cortesEnCursoPorSector(db);
    const sectores = db.all('SELECT * FROM sectores ORDER BY nombre').map((s) => ({
      id: s.id,
      nombre: s.nombre,
      poblacion: s.poblacion,
      centro_lat: s.centro_lat,
      centro_lng: s.centro_lng,
      poligono: JSON.parse(s.poligono),
      calidad: calidad.get(s.id) || 'sin_datos',
      corte_en_curso: (cortes.get(s.id) || 0) > 0,
    }));
    const puntos = puntosConEstado(db).map((p) => ({
      id: p.id,
      nombre: p.nombre,
      tipo: p.tipo,
      descripcion: p.descripcion,
      horario: p.horario,
      lat: p.lat,
      lng: p.lng,
      sector_id: p.sector_id,
      sector_nombre: p.sector_nombre,
      estado: p.estado,
      turbidez: p.medicion_reciente ? p.turbidez : null,
      cloro: p.medicion_reciente ? p.cloro : null,
      medido_at: p.medido_at,
    }));
    const incidencias = prepararIncidencias(
      db,
      db.all(`${SELECT_INCIDENCIA} WHERE i.estado IN ('reportada','asignada','en_reparacion') ORDER BY i.created_at DESC`),
      { vista: 'publica' }
    );
    const avisos = avisosVigentes(db).filter((a) => a.tipo !== 'resumen_semanal');
    res.json({ comunidad: config.comunidad, sectores, puntos, incidencias, avisos });
  });

  return r;
}

export function rutasConfig(db) {
  const r = express.Router();

  r.get('/', (_req, res) => {
    res.json({
      comunidad: config.comunidad,
      metas: leerConfig(db, 'metas'),
      umbrales: leerConfig(db, 'umbrales'),
    });
  });

  // El municipio ajusta las metas y la línea base (HU12).
  r.patch('/metas', requiere('municipio'), (req, res) => {
    const actual = leerConfig(db, 'metas');
    const b = req.body || {};
    const caudal = b.caudalLitrosMinuto || {};
    const nuevo = {
      horasAtencionFuga: numero(b.horasAtencionFuga, 'meta de horas', { min: 0.5, max: 72 }) ?? actual.horasAtencionFuga,
      reduccionAguaPerdidaPct:
        numero(b.reduccionAguaPerdidaPct, 'meta de reducción', { min: 1, max: 100 }) ?? actual.reduccionAguaPerdidaPct,
      horasLineaBase: numero(b.horasLineaBase, 'línea base', { min: 0.5, max: 720 }) ?? actual.horasLineaBase,
      caudalLitrosMinuto: {
        pequena: numero(caudal.pequena, 'caudal fuga pequeña', { min: 0, max: 1000 }) ?? actual.caudalLitrosMinuto.pequena,
        mediana: numero(caudal.mediana, 'caudal fuga mediana', { min: 0, max: 1000 }) ?? actual.caudalLitrosMinuto.mediana,
        grande: numero(caudal.grande, 'caudal fuga grande', { min: 0, max: 5000 }) ?? actual.caudalLitrosMinuto.grande,
      },
    };
    res.json(guardarConfig(db, 'metas', nuevo));
  });

  // El operador ajusta los umbrales de calidad (HU5).
  r.patch('/umbrales', requiere('operador'), (req, res) => {
    const actual = leerConfig(db, 'umbrales');
    const b = req.body || {};
    const nuevo = {
      turbidezMax: numero(b.turbidezMax, 'turbidez máxima', { min: 0, max: 100 }) ?? actual.turbidezMax,
      turbidezRiesgo: numero(b.turbidezRiesgo, 'turbidez de riesgo', { min: 0, max: 100 }) ?? actual.turbidezRiesgo,
      cloroMin: numero(b.cloroMin, 'cloro mínimo', { min: 0, max: 10 }) ?? actual.cloroMin,
      cloroMax: numero(b.cloroMax, 'cloro máximo', { min: 0, max: 10 }) ?? actual.cloroMax,
    };
    if (nuevo.turbidezRiesgo < nuevo.turbidezMax) {
      return res.status(400).json({ error: 'La turbidez de riesgo debe ser mayor o igual a la máxima recomendada.' });
    }
    if (nuevo.cloroMax <= nuevo.cloroMin) {
      return res.status(400).json({ error: 'El cloro máximo debe ser mayor que el mínimo.' });
    }
    res.json(guardarConfig(db, 'umbrales', nuevo));
  });

  return r;
}
