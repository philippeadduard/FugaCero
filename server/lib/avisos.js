// Publicación de avisos (HU2) y notificaciones personales.
import { ahora } from './tiempo.js';

// Crea una notificación para un usuario.
export function notificar(db, usuarioId, { titulo, mensaje = null, enlace = null, nivel = 'info', avisoId = null }) {
  if (!usuarioId) return;
  db.run(
    `INSERT INTO notificaciones (usuario_id, titulo, mensaje, enlace, nivel, aviso_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [usuarioId, titulo, mensaje, enlace, nivel, avisoId, ahora()]
  );
}

// Notifica a todos los usuarios activos de un rol.
export function notificarRol(db, rol, datos) {
  for (const u of db.all('SELECT id FROM usuarios WHERE rol = ? AND activo = 1', [rol])) {
    notificar(db, u.id, datos);
  }
}

// Publica un aviso y lo envía a los vecinos del sector (o a toda la comunidad si sector_id es null).
export function publicarAviso(db, a) {
  return db.transaction(() => {
    const t = ahora();
    const { lastInsertRowid: id } = db.run(
      `INSERT INTO avisos (tipo, nivel, titulo, mensaje, sector_id, inicio, fin, activo, automatico,
                           incidencia_id, punto_id, clave, creado_por, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
      [
        a.tipo,
        a.nivel || 'info',
        a.titulo,
        a.mensaje,
        a.sector_id ?? null,
        a.inicio || t,
        a.fin ?? null,
        a.automatico ? 1 : 0,
        a.incidencia_id ?? null,
        a.punto_id ?? null,
        a.clave ?? null,
        a.creado_por ?? null,
        t,
      ]
    );
    const vecinos = a.sector_id
      ? db.all("SELECT id FROM usuarios WHERE rol = 'vecino' AND activo = 1 AND sector_id = ?", [a.sector_id])
      : db.all("SELECT id FROM usuarios WHERE rol = 'vecino' AND activo = 1");
    for (const v of vecinos) {
      notificar(db, v.id, {
        titulo: a.titulo,
        mensaje: a.mensaje,
        enlace: '/vecino',
        nivel: a.nivel || 'info',
        avisoId: id,
      });
    }
    return id;
  });
}

// Cierra un aviso (deja de estar vigente).
export function cerrarAviso(db, id) {
  db.run('UPDATE avisos SET activo = 0, fin = COALESCE(fin, ?) WHERE id = ?', [ahora(), id]);
}

// Avisos vigentes: activos y sin fecha de término vencida. Incluye los programados a futuro.
export function avisosVigentes(db, { sectorId = undefined } = {}) {
  const t = ahora();
  const filtroSector = sectorId === undefined ? '' : 'AND (a.sector_id IS NULL OR a.sector_id = ?)';
  const params = sectorId === undefined ? [t] : [t, sectorId];
  return db.all(
    `SELECT a.*, s.nombre AS sector_nombre
       FROM avisos a LEFT JOIN sectores s ON s.id = a.sector_id
      WHERE a.activo = 1 AND (a.fin IS NULL OR a.fin > ?) ${filtroSector}
      ORDER BY CASE a.nivel WHEN 'critico' THEN 0 WHEN 'advertencia' THEN 1 ELSE 2 END, a.inicio DESC`,
    params
  );
}
