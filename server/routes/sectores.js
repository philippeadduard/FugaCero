// Sectores, zonas críticas (HU7), historial por sector (HU9) y cuadrillas.
import express from 'express';
import bcrypt from 'bcryptjs';
import { requiere } from '../lib/auth.js';
import { cuadrillasConCarga, zonasCriticas } from '../lib/consultas.js';
import { leerConfig } from '../lib/configuracion.js';
import { mediana, rangoPorDefecto } from '../lib/metricas.js';
import { ETIQUETA_TIPO } from '../lib/reglas.js';
import { ahora, horasEntre } from '../lib/tiempo.js';
import { email, entero, falla, fecha, texto } from '../lib/validar.js';

export function rutasSectores(db) {
  const r = express.Router();

  // Lista pública (la usa el registro de vecinos y el mapa).
  r.get('/', (_req, res) => {
    const items = db
      .all('SELECT id, nombre, descripcion, poblacion, viviendas, centro_lat, centro_lng, poligono FROM sectores ORDER BY nombre')
      .map((s) => ({ ...s, poligono: JSON.parse(s.poligono) }));
    res.json({ items });
  });

  // HU7: ranking de zonas críticas con cuadrilla sugerida.
  r.get('/criticidad', requiere('operador', 'municipio'), (_req, res) => {
    res.json({ items: zonasCriticas(db), cuadrillas: cuadrillasConCarga(db) });
  });

  // HU9: historial de incidencias resumido por sector.
  r.get('/historial', requiere('operador', 'municipio'), (req, res) => {
    const rango = rangoPorDefecto(fecha(req.query.desde, 'desde'), fecha(req.query.hasta, 'hasta'));
    const metas = leerConfig(db, 'metas');
    const sectores = db.all('SELECT * FROM sectores ORDER BY nombre');
    const lista = db.all(`SELECT * FROM incidencias WHERE created_at >= ? AND created_at < ? AND estado != 'descartada'`, [
      rango.desde,
      rango.hasta,
    ]);
    const items = sectores.map((s) => {
      const propias = lista.filter((i) => i.sector_id === s.id);
      const resueltas = propias.filter((i) => i.resuelta_at);
      const tiempos = resueltas.map((i) => horasEntre(i.created_at, i.resuelta_at));
      const porTipo = Object.fromEntries(Object.keys(ETIQUETA_TIPO).map((t) => [t, propias.filter((i) => i.tipo === t).length]));
      const ultima = propias.reduce((max, i) => (i.created_at > max ? i.created_at : max), '');
      // Reincidencia: puntos con 2 o más reportes a menos de ~60 m dentro del período.
      let reincidentes = 0;
      const vistos = new Set();
      for (const a of propias) {
        if (vistos.has(a.id)) continue;
        const cerca = propias.filter(
          (b) => b.id !== a.id && Math.abs(b.lat - a.lat) < 0.00055 && Math.abs(b.lng - a.lng) < 0.00065
        );
        if (cerca.length) {
          reincidentes++;
          vistos.add(a.id);
          cerca.forEach((b) => vistos.add(b.id));
        }
      }
      return {
        id: s.id,
        nombre: s.nombre,
        poblacion: s.poblacion,
        total: propias.length,
        abiertas: propias.filter((i) => ['reportada', 'asignada', 'en_reparacion'].includes(i.estado)).length,
        resueltas: resueltas.length,
        por_tipo: porTipo,
        mediana_horas: tiempos.length ? Math.round(mediana(tiempos) * 100) / 100 : null,
        fuera_de_plazo: tiempos.filter((h) => h > metas.horasAtencionFuga).length,
        por_mil_habitantes: s.poblacion ? Math.round((propias.length / s.poblacion) * 10000) / 10 : null,
        puntos_reincidentes: reincidentes,
        ultima: ultima || null,
      };
    });
    res.json({ rango, items });
  });

  return r;
}

export function rutasCuadrillas(db) {
  const r = express.Router();

  r.get('/', requiere('operador', 'municipio'), (_req, res) => {
    res.json({ items: cuadrillasConCarga(db) });
  });

  // El operador crea cuentas para nuevas cuadrillas.
  r.post('/', requiere('operador'), (req, res) => {
    const nombre = texto(req.body.nombre, 'nombre', { requerido: true, min: 3, max: 80 });
    const correo = email(req.body.email);
    const clave = texto(req.body.password, 'contraseña', { requerido: true, min: 6, max: 200 });
    const sectorId = entero(req.body.sector_id, 'sector base', { requerido: true, min: 1 });
    const telefono = texto(req.body.telefono, 'teléfono', { max: 20 });
    if (!db.get('SELECT id FROM sectores WHERE id = ?', [sectorId])) falla(400, 'El sector no existe.');
    if (db.get('SELECT id FROM usuarios WHERE email = ?', [correo])) falla(409, 'Ya existe una cuenta con ese correo.');
    const { lastInsertRowid } = db.run(
      `INSERT INTO usuarios (nombre, email, password_hash, rol, sector_id, telefono, created_at)
       VALUES (?, ?, ?, 'cuadrilla', ?, ?, ?)`,
      [nombre, correo, bcrypt.hashSync(clave, 10), sectorId, telefono, ahora()]
    );
    res.status(201).json(cuadrillasConCarga(db).find((c) => c.id === lastInsertRowid));
  });

  return r;
}
