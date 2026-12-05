// Acceso a la base de datos SQLite.
// Se usa sql.js (SQLite compilado a WebAssembly): no requiere compilar módulos nativos,
// así que `npm install` funciona igual en Windows, macOS y Linux.
// El archivo resultante es un SQLite normal: se puede abrir con "DB Browser for SQLite".
import fs from 'node:fs';
import path from 'node:path';
import initSqlJs from 'sql.js';

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS sectores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL UNIQUE,
  descripcion TEXT,
  poblacion INTEGER NOT NULL DEFAULT 0,
  viviendas INTEGER NOT NULL DEFAULT 0,
  centro_lat REAL NOT NULL,
  centro_lng REAL NOT NULL,
  poligono TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  rol TEXT NOT NULL CHECK (rol IN ('vecino','operador','cuadrilla','municipio')),
  sector_id INTEGER REFERENCES sectores(id),
  telefono TEXT,
  activo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS incidencias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo TEXT NOT NULL CHECK (tipo IN ('fuga','corte','agua_turbia','baja_presion','otro')),
  magnitud TEXT CHECK (magnitud IN ('pequena','mediana','grande')),
  descripcion TEXT,
  referencia TEXT,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  sector_id INTEGER REFERENCES sectores(id),
  foto TEXT,
  estado TEXT NOT NULL DEFAULT 'reportada'
    CHECK (estado IN ('reportada','asignada','en_reparacion','resuelta','descartada')),
  prioridad TEXT CHECK (prioridad IN ('alta','media','baja')),
  reportado_por INTEGER REFERENCES usuarios(id),
  cuadrilla_id INTEGER REFERENCES usuarios(id),
  nota_cierre TEXT,
  foto_cierre TEXT,
  motivo_descarte TEXT,
  ciclo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  priorizada_at TEXT,
  asignada_at TEXT,
  iniciada_at TEXT,
  resuelta_at TEXT,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_incidencias_estado ON incidencias(estado);
CREATE INDEX IF NOT EXISTS idx_incidencias_sector ON incidencias(sector_id);
CREATE INDEX IF NOT EXISTS idx_incidencias_creada ON incidencias(created_at);

CREATE TABLE IF NOT EXISTS incidencia_eventos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  incidencia_id INTEGER NOT NULL REFERENCES incidencias(id) ON DELETE CASCADE,
  usuario_id INTEGER REFERENCES usuarios(id),
  tipo TEXT NOT NULL,
  detalle TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_eventos_incidencia ON incidencia_eventos(incidencia_id);

CREATE TABLE IF NOT EXISTS validaciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  incidencia_id INTEGER NOT NULL REFERENCES incidencias(id) ON DELETE CASCADE,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  fase TEXT NOT NULL CHECK (fase IN ('reporte','solucion')),
  tipo TEXT NOT NULL CHECK (tipo IN ('confirma_reporte','confirma_solucion','persiste_problema')),
  ciclo INTEGER NOT NULL DEFAULT 1,
  comentario TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (incidencia_id, usuario_id, fase, ciclo)
);

CREATE TABLE IF NOT EXISTS puntos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('pilon','estanque','camion_aljibe','sede','muestreo')),
  descripcion TEXT,
  horario TEXT,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  sector_id INTEGER REFERENCES sectores(id),
  activo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mediciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  punto_id INTEGER NOT NULL REFERENCES puntos(id) ON DELETE CASCADE,
  turbidez REAL NOT NULL,
  cloro REAL NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('ok','precaucion','riesgo')),
  observacion TEXT,
  registrado_por INTEGER REFERENCES usuarios(id),
  medido_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mediciones_punto ON mediciones(punto_id, medido_at);

CREATE TABLE IF NOT EXISTS avisos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo TEXT NOT NULL CHECK (tipo IN ('corte_programado','corte_imprevisto','riesgo_calidad',
                                     'restablecimiento','informativo','resumen_semanal')),
  nivel TEXT NOT NULL DEFAULT 'info' CHECK (nivel IN ('info','advertencia','critico')),
  titulo TEXT NOT NULL,
  mensaje TEXT NOT NULL,
  sector_id INTEGER REFERENCES sectores(id),
  inicio TEXT NOT NULL,
  fin TEXT,
  activo INTEGER NOT NULL DEFAULT 1,
  automatico INTEGER NOT NULL DEFAULT 0,
  incidencia_id INTEGER REFERENCES incidencias(id),
  punto_id INTEGER REFERENCES puntos(id),
  clave TEXT,
  creado_por INTEGER REFERENCES usuarios(id),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_avisos_activo ON avisos(activo, sector_id);

CREATE TABLE IF NOT EXISTS notificaciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  mensaje TEXT,
  enlace TEXT,
  nivel TEXT NOT NULL DEFAULT 'info',
  aviso_id INTEGER REFERENCES avisos(id) ON DELETE CASCADE,
  leida INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notif_usuario ON notificaciones(usuario_id, leida);

CREATE TABLE IF NOT EXISTS configuracion (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);
`;

const toParam = (v) => {
  if (v === undefined) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return v;
};

/**
 * Abre (o crea) la base de datos y devuelve una interfaz simple:
 *   db.all(sql, params)  -> arreglo de filas
 *   db.get(sql, params)  -> primera fila o undefined
 *   db.run(sql, params)  -> { changes, lastInsertRowid }
 *   db.transaction(fn)   -> ejecuta fn() dentro de BEGIN/COMMIT
 * Los cambios se guardan en disco automáticamente (unos milisegundos después de escribir).
 */
export async function openDatabase(file) {
  const SQL = await initSqlJs();
  const enMemoria = !file || file === ':memory:';
  let raw;
  if (!enMemoria && fs.existsSync(file)) {
    raw = new SQL.Database(fs.readFileSync(file));
  } else {
    raw = new SQL.Database();
  }

  const pragmas = () => raw.run('PRAGMA foreign_keys = ON;');
  pragmas();
  raw.exec(SCHEMA);

  let timer = null;
  let enTransaccion = 0;

  function save() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (enMemoria) return;
    const data = raw.export(); // export() reinicia los PRAGMA: se vuelven a aplicar.
    pragmas();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, Buffer.from(data));
    fs.renameSync(tmp, file);
  }

  function scheduleSave() {
    if (enMemoria || enTransaccion > 0) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(save, 40);
  }

  function all(sql, params = []) {
    const stmt = raw.prepare(sql);
    try {
      stmt.bind(params.map(toParam));
      const rows = [];
      while (stmt.step()) rows.push(stmt.getAsObject());
      return rows;
    } finally {
      stmt.free();
    }
  }

  function get(sql, params = []) {
    return all(sql, params)[0];
  }

  function run(sql, params = []) {
    raw.run(sql, params.map(toParam));
    const changes = raw.getRowsModified();
    const lastInsertRowid = raw.exec('SELECT last_insert_rowid()')[0]?.values[0][0] ?? null;
    scheduleSave();
    return { changes, lastInsertRowid };
  }

  function transaction(fn) {
    if (enTransaccion > 0) return fn(); // transacción anidada: se une a la actual
    raw.run('BEGIN');
    enTransaccion++;
    try {
      const result = fn();
      raw.run('COMMIT');
      return result;
    } catch (err) {
      raw.run('ROLLBACK');
      throw err;
    } finally {
      enTransaccion--;
      scheduleSave();
    }
  }

  function exec(sql) {
    raw.exec(sql);
    scheduleSave();
  }

  function close() {
    save();
    raw.close();
  }

  return { all, get, run, exec, transaction, save, close, file: enMemoria ? ':memory:' : file };
}
