// Punto de entrada del servidor: `npm start` (producción) o `npm run dev` (desarrollo).
import { config } from './config.js';
import { openDatabase } from './db.js';
import { crearApp } from './app.js';
import { sembrar } from './seed.js';
import { revisarResumenAutomatico } from './routes/metricas.js';

const db = await openDatabase(config.dbFile);

if (!db.get('SELECT id FROM sectores LIMIT 1')) {
  console.log('Base de datos vacía: cargando datos de demostración…');
  await sembrar(db, { demo: true });
  db.save();
}

const app = crearApp({ db, uploadsDir: config.uploadsDir, distDir: config.distDir });

app.listen(config.port, () => {
  console.log(`FugaCero API escuchando en http://localhost:${config.port}`);
});

// HU10: publica el resumen semanal de forma automática (lunes desde las 08:00).
if (config.resumenAutomatico) {
  const revisar = () => {
    try {
      const r = revisarResumenAutomatico(db);
      if (r?.publicado) console.log(`Resumen semanal publicado: ${r.resumen.titulo}`);
    } catch (err) {
      console.error('No se pudo publicar el resumen semanal:', err);
    }
  };
  revisar();
  setInterval(revisar, 30 * 60 * 1000).unref();
}

const cerrar = () => {
  db.save();
  process.exit(0);
};
process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);
