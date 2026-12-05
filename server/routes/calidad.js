// Registro de turbidez y cloro (HU5) y puntos de agua del mapa público (HU6).
import express from 'express';
import { requiere } from '../lib/auth.js';
import { cerrarAviso, notificarRol, publicarAviso } from '../lib/avisos.js';
import { leerConfig } from '../lib/configuracion.js';
import { calidadPorSector, puntosConEstado } from '../lib/consultas.js';
import { sectorDePunto } from '../lib/geo.js';
import { coma, evaluarCalidad, mensajeAlertaCalidad } from '../lib/reglas.js';
import { ahora, sumarHoras } from '../lib/tiempo.js';
import { entero, falla, fecha, numero, opcion, texto } from '../lib/validar.js';

const TIPOS_PUNTO = ['pilon', 'estanque', 'camion_aljibe', 'sede', 'muestreo'];

export function rutasPuntos(db) {
  const r = express.Router();

  r.get('/', requiere(), (req, res) => {
    const incluir = req.usuario.rol === 'operador' && req.query.incluir_inactivos === '1';
    res.json({ items: puntosConEstado(db, { incluirInactivos: incluir }) });
  });

  const datosPunto = (body, actual = {}) => {
    const nombre = texto(body.nombre ?? actual.nombre, 'nombre', { requerido: true, min: 3, max: 80 });
    const tipo = opcion(body.tipo ?? actual.tipo, 'tipo', TIPOS_PUNTO, { requerido: true });
    const descripcion = texto(body.descripcion ?? actual.descripcion, 'descripción', { max: 300 });
    const horario = texto(body.horario ?? actual.horario, 'horario', { max: 120 });
    const lat = numero(body.lat ?? actual.lat, 'latitud', { requerido: true, min: -90, max: 90 });
    const lng = numero(body.lng ?? actual.lng, 'longitud', { requerido: true, min: -180, max: 180 });
    const sector = sectorDePunto(db.all('SELECT * FROM sectores'), lat, lng, 1500);
    if (!sector) falla(400, 'El punto está fuera del área de la comunidad.');
    return { nombre, tipo, descripcion, horario, lat, lng, sector_id: sector.id };
  };

  r.post('/', requiere('operador'), (req, res) => {
    const p = datosPunto(req.body);
    const { lastInsertRowid } = db.run(
      `INSERT INTO puntos (nombre, tipo, descripcion, horario, lat, lng, sector_id, activo, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      [p.nombre, p.tipo, p.descripcion, p.horario, p.lat, p.lng, p.sector_id, ahora()]
    );
    res.status(201).json(puntosConEstado(db, { incluirInactivos: true }).find((x) => x.id === lastInsertRowid));
  });

  r.patch('/:id', requiere('operador'), (req, res) => {
    const id = entero(req.params.id, 'id', { requerido: true, min: 1 });
    const actual = db.get('SELECT * FROM puntos WHERE id = ?', [id]);
    if (!actual) falla(404, 'El punto no existe.');
    const p = datosPunto(req.body, actual);
    const activo = req.body.activo === undefined ? actual.activo : req.body.activo ? 1 : 0;
    db.run(
      `UPDATE puntos SET nombre = ?, tipo = ?, descripcion = ?, horario = ?, lat = ?, lng = ?, sector_id = ?, activo = ?
        WHERE id = ?`,
      [p.nombre, p.tipo, p.descripcion, p.horario, p.lat, p.lng, p.sector_id, activo, id]
    );
    res.json(puntosConEstado(db, { incluirInactivos: true }).find((x) => x.id === id));
  });

  return r;
}

export function rutasMediciones(db) {
  const r = express.Router();

  r.get('/', requiere('operador', 'municipio'), (req, res) => {
    const cond = [];
    const params = [];
    const puntoId = entero(req.query.punto_id, 'punto', { min: 1 });
    if (puntoId) {
      cond.push('m.punto_id = ?');
      params.push(puntoId);
    }
    const desde = fecha(req.query.desde, 'desde');
    if (desde) {
      cond.push('m.medido_at >= ?');
      params.push(desde);
    }
    const limite = entero(req.query.limite, 'limite', { min: 1, max: 1000 }) ?? 100;
    const items = db.all(
      `SELECT m.*, p.nombre AS punto_nombre, p.sector_id, s.nombre AS sector_nombre, u.nombre AS registrado_por_nombre
         FROM mediciones m
         JOIN puntos p ON p.id = m.punto_id
         LEFT JOIN sectores s ON s.id = p.sector_id
         LEFT JOIN usuarios u ON u.id = m.registrado_por
         ${cond.length ? `WHERE ${cond.join(' AND ')}` : ''}
        ORDER BY m.medido_at DESC, m.id DESC LIMIT ?`,
      [...params, limite]
    );
    res.json({ items, umbrales: leerConfig(db, 'umbrales') });
  });

  // HU5: registrar turbidez y cloro. Si el valor está fuera de norma, se genera una alerta temprana.
  r.post('/', requiere('operador'), (req, res) => {
    const puntoId = entero(req.body.punto_id, 'punto', { requerido: true, min: 1 });
    const punto = db.get(
      'SELECT p.*, s.nombre AS sector_nombre FROM puntos p LEFT JOIN sectores s ON s.id = p.sector_id WHERE p.id = ?',
      [puntoId]
    );
    if (!punto) falla(400, 'El punto de medición no existe.');
    const turbidez = numero(req.body.turbidez, 'turbidez (UNT)', { requerido: true, min: 0, max: 1000 });
    const cloro = numero(req.body.cloro, 'cloro libre (mg/L)', { requerido: true, min: 0, max: 20 });
    const observacion = texto(req.body.observacion, 'observación', { max: 300 });
    const medidoAt = fecha(req.body.medido_at, 'fecha de medición') || ahora();
    if (new Date(medidoAt).getTime() > Date.now() + 5 * 60 * 1000)
      falla(400, 'La fecha de medición no puede estar en el futuro.');

    const umbrales = leerConfig(db, 'umbrales');
    const { estado, motivos } = evaluarCalidad({ turbidez, cloro }, umbrales);
    let alerta = null;

    const id = db.transaction(() => {
      const { lastInsertRowid } = db.run(
        `INSERT INTO mediciones (punto_id, turbidez, cloro, estado, observacion, registrado_por, medido_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [puntoId, turbidez, cloro, estado, observacion, req.usuario.id, medidoAt, ahora()]
      );

      const previo = db.get(
        "SELECT * FROM avisos WHERE activo = 1 AND automatico = 1 AND tipo = 'riesgo_calidad' AND punto_id = ?",
        [puntoId]
      );
      const nivel = estado === 'riesgo' ? 'critico' : 'advertencia';
      if (estado !== 'ok') {
        // Alerta temprana: se publica (o se escala) el aviso de riesgo para el sector del punto.
        if (!previo || (previo.nivel !== 'critico' && nivel === 'critico')) {
          if (previo) cerrarAviso(db, previo.id);
          const avisoId = publicarAviso(db, {
            tipo: 'riesgo_calidad',
            nivel,
            titulo:
              estado === 'riesgo'
                ? `Riesgo en la calidad del agua: ${punto.sector_nombre}`
                : `Precaución con la calidad del agua: ${punto.sector_nombre}`,
            mensaje: mensajeAlertaCalidad(punto.nombre, motivos, estado),
            sector_id: punto.sector_id,
            automatico: true,
            punto_id: puntoId,
          });
          alerta = { aviso_id: avisoId, nivel };
          notificarRol(db, 'municipio', {
            titulo: `Alerta de calidad en ${punto.sector_nombre}`,
            mensaje: `${punto.nombre}: ${motivos.join(' y ')}.`,
            enlace: '/municipio',
            nivel,
          });
        } else {
          alerta = { aviso_id: previo.id, nivel: previo.nivel, existente: true };
        }
      } else if (previo) {
        // La medición volvió a la norma: se cierra la alerta y se informa al sector.
        cerrarAviso(db, previo.id);
        publicarAviso(db, {
          tipo: 'restablecimiento',
          nivel: 'info',
          titulo: `Calidad del agua normalizada: ${punto.sector_nombre}`,
          mensaje: `La última medición en ${punto.nombre} está dentro de la norma (turbidez ${coma(turbidez)} UNT, cloro ${coma(cloro)} mg/L).`,
          sector_id: punto.sector_id,
          fin: sumarHoras(ahora(), 24),
          automatico: true,
          punto_id: puntoId,
        });
      }
      return lastInsertRowid;
    });

    const medicion = db.get('SELECT * FROM mediciones WHERE id = ?', [id]);
    res.status(201).json({ medicion, estado, motivos, alerta });
  });

  // Estado actual de la calidad por sector y punto.
  r.get('/estado', requiere(), (_req, res) => {
    const calidad = calidadPorSector(db);
    const sectores = db.all('SELECT id, nombre FROM sectores ORDER BY nombre').map((s) => ({
      ...s,
      calidad: calidad.get(s.id) || 'sin_datos',
    }));
    res.json({ sectores, puntos: puntosConEstado(db), umbrales: leerConfig(db, 'umbrales') });
  });

  return r;
}
