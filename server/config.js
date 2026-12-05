// Configuración general de FugaCero.
// Todos los valores se pueden cambiar con variables de entorno (archivo .env en la raíz).
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDir = path.dirname(fileURLToPath(import.meta.url));

// Carga .env si existe (Node >= 20.12 trae process.loadEnvFile).
try {
  process.loadEnvFile?.(path.join(serverDir, '..', '.env'));
} catch {
  /* sin .env: se usan los valores por defecto */
}

const num = (v, def) => (v !== undefined && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : def);

export const config = {
  port: num(process.env.PORT, 3001),
  jwtSecret: process.env.JWT_SECRET || 'fugacero-clave-de-desarrollo-cambiar-en-produccion',
  // Datos que genera la app (base de datos y fotos). Fuera de server/ para que el modo desarrollo
  // no reinicie el servidor cada vez que se guarda algo.
  dbFile: process.env.DB_FILE || path.join(serverDir, '..', 'datos', 'fugacero.sqlite'),
  uploadsDir: process.env.UPLOADS_DIR || path.join(serverDir, '..', 'datos', 'fotos'),
  distDir: path.join(serverDir, '..', 'dist'),
  zonaHoraria: 'America/Santiago',

  // Comunidad piloto: cambia el nombre y el centro del mapa y vuelve a correr `npm run seed`.
  comunidad: {
    nombre: process.env.COMUNIDAD_NOMBRE || 'Valle Claro',
    centro: {
      lat: num(process.env.MAPA_CENTRO_LAT, -33.8075),
      lng: num(process.env.MAPA_CENTRO_LNG, -70.7405),
    },
  },

  // Publica automáticamente el resumen semanal los lunes desde las 08:00 (HU10).
  resumenAutomatico: process.env.RESUMEN_AUTOMATICO !== 'false',
};

// Valores iniciales que el operador y el municipio pueden ajustar desde la app.
export const CONFIG_INICIAL = {
  // Metas del producto (informe, sección 2): fugas atendidas en < 4 h y 40 % menos agua perdida.
  metas: {
    horasAtencionFuga: 4,
    reduccionAguaPerdidaPct: 40,
    // Supuesto de línea base: horas que una fuga seguía activa antes de FugaCero.
    horasLineaBase: 8,
    // Caudal referencial de pérdida según magnitud de la fuga (litros por minuto).
    caudalLitrosMinuto: { pequena: 2, mediana: 15, grande: 60 },
  },
  // Umbrales de referencia NCh409/1 (verificar con la normativa vigente).
  umbrales: {
    turbidezMax: 2, // UNT: hasta aquí es seguro
    turbidezRiesgo: 4, // UNT: sobre este valor es riesgo
    cloroMin: 0.2, // mg/L cloro libre residual mínimo
    cloroMax: 2.0, // mg/L cloro libre residual máximo
  },
};
