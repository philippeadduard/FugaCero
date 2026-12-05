// Autenticación con JWT y control de acceso por rol.
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { HttpError } from './validar.js';

export const ROLES = ['vecino', 'operador', 'cuadrilla', 'municipio'];

export function crearToken(usuario) {
  return jwt.sign({ sub: usuario.id, rol: usuario.rol }, config.jwtSecret, { expiresIn: '7d' });
}

export function usuarioPublico(u) {
  if (!u) return null;
  return {
    id: u.id,
    nombre: u.nombre,
    email: u.email,
    rol: u.rol,
    sector_id: u.sector_id,
    sector_nombre: u.sector_nombre ?? null,
    telefono: u.telefono,
  };
}

// Lee el token (si viene) y deja el usuario en req.usuario. No exige sesión.
export function leerSesion(db) {
  return (req, _res, next) => {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : null;
    if (token) {
      try {
        const datos = jwt.verify(token, config.jwtSecret);
        const u = db.get(
          `SELECT u.*, s.nombre AS sector_nombre FROM usuarios u
             LEFT JOIN sectores s ON s.id = u.sector_id
            WHERE u.id = ? AND u.activo = 1`,
          [datos.sub]
        );
        if (u) req.usuario = u;
      } catch {
        /* token inválido o vencido: se trata como visitante */
      }
    }
    next();
  };
}

// Exige sesión y, opcionalmente, uno de los roles indicados.
export function requiere(...roles) {
  return (req, _res, next) => {
    if (!req.usuario) return next(new HttpError(401, 'Debes iniciar sesión.'));
    if (roles.length && !roles.includes(req.usuario.rol)) {
      return next(new HttpError(403, 'Tu rol no tiene permiso para esta acción.'));
    }
    next();
  };
}
