// Inicio de sesión, registro de vecinos y perfil.
import express from 'express';
import bcrypt from 'bcryptjs';
import { crearToken, requiere, usuarioPublico } from '../lib/auth.js';
import { email, entero, falla, texto } from '../lib/validar.js';
import { ahora } from '../lib/tiempo.js';

export default function rutasAuth(db) {
  const r = express.Router();

  const cargar = (id) =>
    db.get(`SELECT u.*, s.nombre AS sector_nombre FROM usuarios u LEFT JOIN sectores s ON s.id = u.sector_id WHERE u.id = ?`, [
      id,
    ]);

  r.post('/login', (req, res) => {
    const correo = email(req.body.email);
    const clave = texto(req.body.password, 'contraseña', { requerido: true, max: 200 });
    const u = db.get('SELECT * FROM usuarios WHERE email = ? AND activo = 1', [correo]);
    if (!u || !bcrypt.compareSync(clave, u.password_hash)) falla(401, 'Correo o contraseña incorrectos.');
    res.json({ token: crearToken(u), usuario: usuarioPublico(cargar(u.id)) });
  });

  // Solo los vecinos se registran solos; las cuentas del equipo las crea el operador.
  r.post('/registro', (req, res) => {
    const nombre = texto(req.body.nombre, 'nombre', { requerido: true, min: 3, max: 80 });
    const correo = email(req.body.email);
    const clave = texto(req.body.password, 'contraseña', { requerido: true, min: 6, max: 200 });
    const sectorId = entero(req.body.sector_id, 'sector', { requerido: true, min: 1 });
    const telefono = texto(req.body.telefono, 'teléfono', { max: 20 });
    if (!db.get('SELECT id FROM sectores WHERE id = ?', [sectorId])) falla(400, 'El sector no existe.');
    if (db.get('SELECT id FROM usuarios WHERE email = ?', [correo])) falla(409, 'Ya existe una cuenta con ese correo.');
    const { lastInsertRowid } = db.run(
      `INSERT INTO usuarios (nombre, email, password_hash, rol, sector_id, telefono, created_at)
       VALUES (?, ?, ?, 'vecino', ?, ?, ?)`,
      [nombre, correo, bcrypt.hashSync(clave, 10), sectorId, telefono, ahora()]
    );
    const u = cargar(lastInsertRowid);
    res.status(201).json({ token: crearToken(u), usuario: usuarioPublico(u) });
  });

  r.get('/yo', requiere(), (req, res) => {
    res.json({ usuario: usuarioPublico(req.usuario) });
  });

  r.patch('/yo', requiere(), (req, res) => {
    const nombre = texto(req.body.nombre, 'nombre', { min: 3, max: 80 }) ?? req.usuario.nombre;
    const telefono = req.body.telefono !== undefined ? texto(req.body.telefono, 'teléfono', { max: 20 }) : req.usuario.telefono;
    let sectorId = req.usuario.sector_id;
    if (req.body.sector_id !== undefined && req.usuario.rol === 'vecino') {
      sectorId = entero(req.body.sector_id, 'sector', { requerido: true, min: 1 });
      if (!db.get('SELECT id FROM sectores WHERE id = ?', [sectorId])) falla(400, 'El sector no existe.');
    }
    db.run('UPDATE usuarios SET nombre = ?, telefono = ?, sector_id = ? WHERE id = ?', [
      nombre,
      telefono,
      sectorId,
      req.usuario.id,
    ]);
    res.json({ usuario: usuarioPublico(cargar(req.usuario.id)) });
  });

  return r;
}
