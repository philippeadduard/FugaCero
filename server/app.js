// Construye la aplicación Express (se separa de index.js para poder probarla).
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { leerSesion } from './lib/auth.js';
import { crearSubida } from './lib/subidas.js';
import rutasAuth from './routes/auth.js';
import rutasIncidencias from './routes/incidencias.js';
import { rutasAvisos, rutasNotificaciones } from './routes/avisos.js';
import { rutasMediciones, rutasPuntos } from './routes/calidad.js';
import { rutasCuadrillas, rutasSectores } from './routes/sectores.js';
import { rutasMetricas, rutasResumen } from './routes/metricas.js';
import { rutasConfig, rutasPublico } from './routes/publico.js';

export function crearApp({ db, uploadsDir, distDir = null }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '200kb' }));
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(leerSesion(db));

  const subida = crearSubida(uploadsDir);

  app.get('/api/salud', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', rutasAuth(db));
  app.use('/api/incidencias', rutasIncidencias(db, subida));
  app.use('/api/avisos', rutasAvisos(db));
  app.use('/api/notificaciones', rutasNotificaciones(db));
  app.use('/api/puntos', rutasPuntos(db));
  app.use('/api/mediciones', rutasMediciones(db));
  app.use('/api/sectores', rutasSectores(db));
  app.use('/api/cuadrillas', rutasCuadrillas(db));
  app.use('/api/metricas', rutasMetricas(db));
  app.use('/api/resumen-semanal', rutasResumen(db));
  app.use('/api/publico', rutasPublico(db));
  app.use('/api/config', rutasConfig(db));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));

  // Fotos subidas por vecinos y cuadrillas.
  app.use('/uploads', express.static(uploadsDir, { maxAge: '7d', fallthrough: false }));

  // Frontend compilado con `npm run build` (en desarrollo lo sirve Vite).
  if (distDir && fs.existsSync(path.join(distDir, 'index.html'))) {
    app.use(express.static(distDir, { index: false, maxAge: '1h' }));
    app.use((req, res, next) => {
      if (req.method !== 'GET') return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Manejo de errores: siempre responde JSON con un mensaje en español.
  app.use((err, _req, res, _next) => {
    if (err instanceof multer.MulterError) {
      const mensaje = err.code === 'LIMIT_FILE_SIZE' ? 'La foto no puede superar 8 MB.' : 'No se pudo recibir la foto.';
      return res.status(400).json({ error: mensaje });
    }
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Los datos enviados no son válidos.' });
    if (err.status === 404 && err.expose) return res.status(404).json({ error: 'Archivo no encontrado.' });
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Error interno del servidor.' : err.message });
  });

  return app;
}
