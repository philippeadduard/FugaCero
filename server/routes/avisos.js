// Avisos web de corte o riesgo (HU2) y notificaciones personales.
import express from 'express';
import { requiere } from '../lib/auth.js';
import { avisosVigentes, cerrarAviso, publicarAviso } from '../lib/avisos.js';
import { ahora } from '../lib/tiempo.js';
import { entero, falla, fecha, opcion, texto } from '../lib/validar.js';

const TIPOS_MANUALES = ['corte_programado', 'corte_imprevisto', 'riesgo_calidad', 'restablecimiento', 'informativo'];
const NIVELES = ['info', 'advertencia', 'critico'];

export function rutasAvisos(db) {
  const r = express.Router();

  // Avisos vigentes: el vecino recibe los de su sector y los de toda la comunidad.
  r.get('/vigentes', requiere(), (req, res) => {
    const items = req.usuario.rol === 'vecino' ? avisosVigentes(db, { sectorId: req.usuario.sector_id }) : avisosVigentes(db);
    res.json({ items });
  });

  // Historial de avisos (operador y municipio).
  r.get('/', requiere('operador', 'municipio'), (req, res) => {
    const limite = entero(req.query.limite, 'limite', { min: 1, max: 500 }) ?? 100;
    const items = db.all(
      `SELECT a.*, s.nombre AS sector_nombre, u.nombre AS creado_por_nombre,
              (SELECT COUNT(*) FROM notificaciones n WHERE n.aviso_id = a.id) AS enviados,
              (SELECT COUNT(*) FROM notificaciones n WHERE n.aviso_id = a.id AND n.leida = 1) AS leidos
         FROM avisos a
         LEFT JOIN sectores s ON s.id = a.sector_id
         LEFT JOIN usuarios u ON u.id = a.creado_por
        ORDER BY a.created_at DESC LIMIT ?`,
      [limite]
    );
    res.json({ items });
  });

  r.post('/', requiere('operador'), (req, res) => {
    const tipo = opcion(req.body.tipo, 'tipo', TIPOS_MANUALES, { requerido: true });
    const nivel =
      opcion(req.body.nivel, 'nivel', NIVELES) ||
      (tipo === 'corte_imprevisto' || tipo === 'riesgo_calidad'
        ? 'critico'
        : tipo === 'corte_programado'
          ? 'advertencia'
          : 'info');
    const titulo = texto(req.body.titulo, 'título', { requerido: true, min: 4, max: 120 });
    const mensaje = texto(req.body.mensaje, 'mensaje', { requerido: true, min: 4, max: 1000 });
    const sectorId = entero(req.body.sector_id, 'sector', { min: 1 });
    if (sectorId && !db.get('SELECT id FROM sectores WHERE id = ?', [sectorId])) falla(400, 'El sector no existe.');
    const inicio = fecha(req.body.inicio, 'inicio') || ahora();
    const fin = fecha(req.body.fin, 'fin');
    if (fin && fin <= inicio) falla(400, 'El término debe ser posterior al inicio.');
    const incidenciaId = entero(req.body.incidencia_id, 'incidencia', { min: 1 });
    const id = publicarAviso(db, {
      tipo,
      nivel,
      titulo,
      mensaje,
      sector_id: sectorId,
      inicio,
      fin,
      incidencia_id: incidenciaId,
      creado_por: req.usuario.id,
    });
    const aviso = db.get(
      `SELECT a.*, s.nombre AS sector_nombre,
              (SELECT COUNT(*) FROM notificaciones n WHERE n.aviso_id = a.id) AS enviados
         FROM avisos a LEFT JOIN sectores s ON s.id = a.sector_id WHERE a.id = ?`,
      [id]
    );
    res.status(201).json(aviso);
  });

  r.post('/:id/cerrar', requiere('operador'), (req, res) => {
    const id = entero(req.params.id, 'id', { requerido: true, min: 1 });
    if (!db.get('SELECT id FROM avisos WHERE id = ?', [id])) falla(404, 'El aviso no existe.');
    cerrarAviso(db, id);
    res.json({ ok: true });
  });

  return r;
}

export function rutasNotificaciones(db) {
  const r = express.Router();

  r.get('/', requiere(), (req, res) => {
    const items = db.all('SELECT * FROM notificaciones WHERE usuario_id = ? ORDER BY created_at DESC, id DESC LIMIT 40', [
      req.usuario.id,
    ]);
    const noLeidas = db.get('SELECT COUNT(*) AS n FROM notificaciones WHERE usuario_id = ? AND leida = 0', [req.usuario.id]).n;
    res.json({ items, no_leidas: noLeidas });
  });

  r.post('/leer', requiere(), (req, res) => {
    if (req.body.todas) {
      db.run('UPDATE notificaciones SET leida = 1 WHERE usuario_id = ? AND leida = 0', [req.usuario.id]);
    } else {
      const ids = Array.isArray(req.body.ids) ? req.body.ids.map(Number).filter(Number.isInteger).slice(0, 200) : [];
      if (ids.length) {
        db.run(`UPDATE notificaciones SET leida = 1 WHERE usuario_id = ? AND id IN (${ids.map(() => '?').join(',')})`, [
          req.usuario.id,
          ...ids,
        ]);
      }
    }
    res.json({ ok: true });
  });

  return r;
}
