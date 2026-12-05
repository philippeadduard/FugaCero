// Datos de demostración de FugaCero.
//   npm run seed         -> borra la base y carga una comunidad de ejemplo con 8 semanas de historia
//   npm run seed:vacio   -> borra la base y deja solo sectores, cuentas del equipo y puntos (para un piloto real)
// IMPORTANTE: detén el servidor antes de correr el seed.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import { CONFIG_INICIAL, config } from './config.js';
import { openDatabase } from './db.js';
import { publicarAviso } from './lib/avisos.js';
import { puntoEnPoligono } from './lib/geo.js';
import { evaluarCalidad, mensajeAlertaCalidad, prioridadSugerida } from './lib/reglas.js';
import { horaLocal, localAUtc, rangoSemana, sumarHoras } from './lib/tiempo.js';
import { publicarResumen } from './routes/metricas.js';

export const CLAVE_DEMO = 'fugacero123';
const serverDir = path.dirname(fileURLToPath(import.meta.url));
const HORA = 3600 * 1000;

// Generador pseudoaleatorio con semilla: los datos salen iguales en cada carga.
function crearAzar(semilla = 20261117) {
  let a = semilla >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const entre = (min, max) => min + rnd() * (max - min);
  const entero = (min, max) => Math.floor(entre(min, max + 1));
  const elegir = (lista) => lista[Math.floor(rnd() * lista.length)];
  const ponderado = (pares) => {
    const total = pares.reduce((s, [, p]) => s + p, 0);
    let x = rnd() * total;
    for (const [v, p] of pares) {
      if ((x -= p) <= 0) return v;
    }
    return pares[pares.length - 1][0];
  };
  const normal = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());
  const lognormal = (medianaValor, sigma) => Math.exp(Math.log(medianaValor) + sigma * normal());
  return { rnd, entre, entero, elegir, ponderado, normal, lognormal };
}

const SECTORES = [
  {
    nombre: 'Villa El Bosque',
    poblacion: 1450,
    descripcion: 'Villa residencial al noroeste, red de 1985.',
    calles: ['Calle Los Pinos', 'Pasaje Los Robles', 'Av. El Bosque'],
  },
  {
    nombre: 'Los Aromos',
    poblacion: 1820,
    descripcion: 'Sector central con la red más antigua.',
    calles: ['Calle Los Aromos', 'Pasaje Las Acacias', 'Calle Central'],
  },
  {
    nombre: 'La Estación',
    poblacion: 1230,
    descripcion: 'Entorno de la antigua estación de trenes.',
    calles: ['Av. La Estación', 'Calle Ferroviaria', 'Pasaje Los Rieles'],
  },
  {
    nombre: 'El Llano',
    poblacion: 980,
    descripcion: 'Sector semirrural al suroeste, arranques largos.',
    calles: ['Camino El Llano', 'Pasaje Los Maitenes', 'Calle Las Lomas'],
  },
  {
    nombre: 'Santa Rosa',
    poblacion: 1610,
    descripcion: 'Población junto a la escuela y el consultorio.',
    calles: ['Calle Santa Rosa', 'Pasaje Los Copihues', 'Calle La Escuela'],
  },
  {
    nombre: 'Las Parcelas',
    poblacion: 640,
    descripcion: 'Parcelas de agrado con estanque propio.',
    calles: ['Camino Las Parcelas', 'Callejón Los Nogales', 'Pasaje El Estanque'],
  },
];

const NOMBRES = [
  'María',
  'José',
  'Ana',
  'Luis',
  'Carmen',
  'Juan',
  'Rosa',
  'Pedro',
  'Camila',
  'Diego',
  'Javiera',
  'Matías',
  'Valentina',
  'Felipe',
  'Daniela',
  'Cristián',
  'Paula',
  'Sebastián',
  'Francisca',
  'Jorge',
  'Constanza',
  'Héctor',
  'Isidora',
  'Raúl',
];
const APELLIDOS = [
  'González',
  'Muñoz',
  'Rojas',
  'Díaz',
  'Pérez',
  'Soto',
  'Contreras',
  'Silva',
  'Martínez',
  'Sepúlveda',
  'Morales',
  'Rodríguez',
  'López',
  'Fuentes',
  'Hernández',
  'Torres',
  'Araya',
  'Flores',
  'Espinoza',
  'Valenzuela',
  'Castillo',
  'Reyes',
];

const DESCRIPCIONES = {
  fuga: [
    'Sale agua de la vereda frente a la casa.',
    'Cañería rota, el agua corre por la calle.',
    'El medidor está filtrando.',
    'Charco permanente en la esquina, sale agua del pavimento.',
    'Fuga en el arranque de la vecina, lleva desde la mañana.',
    'Brota agua en el pasaje, cada vez más.',
    'Filtración junto a la cámara de la red.',
  ],
  corte: [
    'No hay agua desde la mañana.',
    'Sin agua en toda la cuadra.',
    'Se cortó el agua sin aviso.',
    'No sale agua en ninguna llave.',
  ],
  agua_turbia: ['El agua sale café.', 'Agua turbia y con olor raro.', 'Sale agua con tierra después del corte.'],
  baja_presion: ['Muy poca presión en la tarde.', 'Casi no llega agua al segundo piso.', 'La presión baja mucho en la noche.'],
  otro: ['Tapa de cámara rota en la vereda.', 'Ruido fuerte en la cañería.', 'Grifo de la plaza en mal estado.'],
};
const NOTAS_CIERRE = [
  'Se reemplazó un tramo de 1 m de cañería.',
  'Cambio de abrazadera en arranque domiciliario.',
  'Se cambió el medidor.',
  'Lavado de red y purga en el sector.',
  'Se reparó la válvula de la matriz.',
  'Se restableció el suministro tras reparar la matriz.',
  'Ajuste de unión y prueba de presión.',
];

// Construye 6 sectores (3 x 2) alrededor del centro configurado, con bordes compartidos.
function construirSectores(az) {
  const { lat, lng } = config.comunidad.centro;
  const cols = 3;
  const filas = 2;
  const ancho = 0.0098; // ~900 m
  const alto = 0.0074; // ~820 m
  const norte = lat + (filas * alto) / 2;
  const oeste = lng - (cols * ancho) / 2;
  const vert = {};
  for (let i = 0; i <= filas; i++) {
    for (let j = 0; j <= cols; j++) {
      const borde = i === 0 || j === 0 || i === filas || j === cols;
      const ji = borde ? 0.0009 : 0.0016;
      vert[`${i}:${j}`] = [norte - i * alto + az.entre(-ji, ji), oeste + j * ancho + az.entre(-ji, ji)];
    }
  }
  const medios = {};
  const medio = (a, b, clave) => {
    if (!medios[clave]) {
      const [la, lo] = vert[a];
      const [lb, lob] = vert[b];
      medios[clave] = [(la + lb) / 2 + az.entre(-0.0008, 0.0008), (lo + lob) / 2 + az.entre(-0.0008, 0.0008)];
    }
    return medios[clave];
  };
  const resultado = [];
  for (let i = 0; i < filas; i++) {
    for (let j = 0; j < cols; j++) {
      const poligono = [
        vert[`${i}:${j}`],
        medio(`${i}:${j}`, `${i}:${j + 1}`, `h${i}:${j}`),
        vert[`${i}:${j + 1}`],
        medio(`${i}:${j + 1}`, `${i + 1}:${j + 1}`, `v${i}:${j + 1}`),
        vert[`${i + 1}:${j + 1}`],
        medio(`${i + 1}:${j}`, `${i + 1}:${j + 1}`, `h${i + 1}:${j}`),
        vert[`${i + 1}:${j}`],
        medio(`${i}:${j}`, `${i + 1}:${j}`, `v${i}:${j}`),
      ].map(([a, b]) => [Math.round(a * 1e6) / 1e6, Math.round(b * 1e6) / 1e6]);
      const centroLat = poligono.reduce((s, p) => s + p[0], 0) / poligono.length;
      const centroLng = poligono.reduce((s, p) => s + p[1], 0) / poligono.length;
      resultado.push({ ...SECTORES[i * cols + j], poligono, centro_lat: centroLat, centro_lng: centroLng });
    }
  }
  return resultado;
}

function puntoAlAzar(az, sector, cerca = null, radioGrados = 0.0003) {
  const pol = sector.poligono;
  for (let k = 0; k < 200; k++) {
    let lat;
    let lng;
    if (cerca) {
      lat = cerca[0] + az.entre(-radioGrados, radioGrados);
      lng = cerca[1] + az.entre(-radioGrados, radioGrados);
    } else {
      const lats = pol.map((p) => p[0]);
      const lngs = pol.map((p) => p[1]);
      lat = az.entre(Math.min(...lats), Math.max(...lats));
      lng = az.entre(Math.min(...lngs), Math.max(...lngs));
    }
    // Se deja un margen hacia el centro del sector para no caer justo en el borde.
    const latC = lat + (sector.centro_lat - lat) * 0.12;
    const lngC = lng + (sector.centro_lng - lng) * 0.12;
    if (puntoEnPoligono(latC, lngC, pol)) return [Math.round(latC * 1e6) / 1e6, Math.round(lngC * 1e6) / 1e6];
  }
  return [sector.centro_lat, sector.centro_lng];
}

function copiarFoto(nombre) {
  const origen = path.join(serverDir, 'seed-fotos', nombre);
  if (!fs.existsSync(origen)) return null;
  fs.mkdirSync(config.uploadsDir, { recursive: true });
  const destino = `${crypto.randomUUID()}.jpg`;
  fs.copyFileSync(origen, path.join(config.uploadsDir, destino));
  return destino;
}

/**
 * Carga los datos. `demo: true` agrega historia simulada (incidencias, mediciones, avisos).
 * Siempre crea: sectores, cuentas del equipo, vecinos de prueba y puntos de agua.
 */
export async function sembrar(db, { demo = true, ahoraReal = new Date() } = {}) {
  const az = crearAzar();
  const ahora = ahoraReal.getTime();
  const iso = (ms) => new Date(ms).toISOString();
  const hash = bcrypt.hashSync(CLAVE_DEMO, 10);
  const creado = iso(ahora - 60 * 24 * HORA);

  db.transaction(() => {
    for (const [clave, valor] of Object.entries(CONFIG_INICIAL)) {
      db.run('INSERT OR REPLACE INTO configuracion (clave, valor) VALUES (?, ?)', [clave, JSON.stringify(valor)]);
    }
  });

  // ---------- Sectores ----------
  const sectores = construirSectores(az);
  db.transaction(() => {
    for (const s of sectores) {
      const { lastInsertRowid } = db.run(
        `INSERT INTO sectores (nombre, descripcion, poblacion, viviendas, centro_lat, centro_lng, poligono)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          s.nombre,
          s.descripcion,
          s.poblacion,
          Math.round(s.poblacion / 3.1),
          s.centro_lat,
          s.centro_lng,
          JSON.stringify(s.poligono),
        ]
      );
      s.id = lastInsertRowid;
    }
  });
  const sector = (nombre) => sectores.find((s) => s.nombre === nombre);

  // ---------- Usuarios ----------
  const insertarUsuario = (nombre, email, rol, sectorId, telefono = null) =>
    db.run(
      `INSERT INTO usuarios (nombre, email, password_hash, rol, sector_id, telefono, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [nombre, email, hash, rol, sectorId, telefono, creado]
    ).lastInsertRowid;

  const u = {};
  db.transaction(() => {
    u.operador = insertarUsuario('Carolina Muñoz', 'operador@fugacero.cl', 'operador', null, '+56 9 5555 0101');
    u.municipio = insertarUsuario('Rodrigo Pérez', 'municipio@fugacero.cl', 'municipio', null, '+56 9 5555 0102');
    u.norte = insertarUsuario(
      'Cuadrilla Norte',
      'cuadrilla.norte@fugacero.cl',
      'cuadrilla',
      sector('Los Aromos').id,
      '+56 9 5555 0201'
    );
    u.oriente = insertarUsuario(
      'Cuadrilla Oriente',
      'cuadrilla.oriente@fugacero.cl',
      'cuadrilla',
      sector('La Estación').id,
      '+56 9 5555 0202'
    );
    u.sur = insertarUsuario(
      'Cuadrilla Sur',
      'cuadrilla.sur@fugacero.cl',
      'cuadrilla',
      sector('Santa Rosa').id,
      '+56 9 5555 0203'
    );
    u.vecina = insertarUsuario('María González', 'vecina@fugacero.cl', 'vecino', sector('Los Aromos').id, '+56 9 5555 0301');
    u.vecino = insertarUsuario('Juan Soto', 'vecino@fugacero.cl', 'vecino', sector('La Estación').id, '+56 9 5555 0302');
  });

  // ---------- Puntos de agua (HU6) ----------
  const PUNTOS = [
    ['Estanque Los Aromos', 'estanque', 'Los Aromos', 'Estanque principal de la red.', null],
    [
      'Grifo comunitario Plaza Los Aromos',
      'pilon',
      'Los Aromos',
      'Llave pública junto a la plaza.',
      'Todos los días, 8:00 a 20:00',
    ],
    [
      'Pilón Plaza Villa El Bosque',
      'pilon',
      'Villa El Bosque',
      'Pilón con llave de bronce frente a la sede.',
      'Todos los días, 8:00 a 20:00',
    ],
    ['Sede vecinal La Estación', 'sede', 'La Estación', 'Llave de la sede vecinal.', 'Lunes a sábado, 9:00 a 18:00'],
    ['Muestreo La Estación Norte', 'muestreo', 'La Estación', 'Punto de control en la red.', null],
    ['Muestreo El Llano', 'muestreo', 'El Llano', 'Punto de control al final de la red.', null],
    ['Pilón Escuela Santa Rosa', 'pilon', 'Santa Rosa', 'Pilón en el acceso de la escuela.', 'Lunes a viernes, 8:00 a 17:00'],
    ['Estanque Las Parcelas', 'estanque', 'Las Parcelas', 'Estanque elevado de las parcelas.', null],
    [
      'Camión aljibe Las Parcelas',
      'camion_aljibe',
      'Las Parcelas',
      'Abastecimiento de emergencia durante la mantención del estanque.',
      'Mañana, 9:00 a 14:00',
    ],
  ];
  const puntos = [];
  db.transaction(() => {
    for (const [nombre, tipo, sectorNombre, descripcion, horario] of PUNTOS) {
      const s = sector(sectorNombre);
      const [lat, lng] = puntoAlAzar(az, s, [s.centro_lat, s.centro_lng], 0.0022);
      const { lastInsertRowid } = db.run(
        `INSERT INTO puntos (nombre, tipo, descripcion, horario, lat, lng, sector_id, activo, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        [nombre, tipo, descripcion, horario, lat, lng, s.id, creado]
      );
      puntos.push({ id: lastInsertRowid, nombre, tipo, sector: s });
    }
  });

  if (!demo) return { sectores, usuarios: u };

  // ---------- Vecinos de ejemplo (solo en la demo) ----------
  const vecinosPorSector = new Map(sectores.map((s) => [s.id, []]));
  vecinosPorSector.get(sector('Los Aromos').id).push(u.vecina);
  vecinosPorSector.get(sector('La Estación').id).push(u.vecino);
  db.transaction(() => {
    let n = 1;
    for (const s of sectores) {
      const cantidad = Math.max(4, Math.round(s.poblacion / 180));
      for (let k = 0; k < cantidad; k++) {
        const nombre = `${az.elegir(NOMBRES)} ${az.elegir(APELLIDOS)}`;
        const id = insertarUsuario(nombre, `vecino${String(n).padStart(2, '0')}@demo.fugacero.cl`, 'vecino', s.id);
        vecinosPorSector.get(s.id).push(id);
        n++;
      }
    }
  });
  // Las cuentas demo (María y Juan) no se eligen al azar: su historia se arma a mano más abajo.
  const vecinoDe = (sectorId, excepto = []) =>
    az.elegir(vecinosPorSector.get(sectorId).filter((v) => !excepto.includes(v) && v !== u.vecina && v !== u.vecino));
  const cuadrillaDe = (s) =>
    ({
      'Villa El Bosque': u.norte,
      'Los Aromos': u.norte,
      'La Estación': u.oriente,
      'Las Parcelas': u.oriente,
      'Santa Rosa': u.sur,
      'El Llano': u.sur,
    })[s.nombre];

  // ---------- Mediciones de calidad (HU5): 8 semanas ----------
  const umbrales = CONFIG_INICIAL.umbrales;
  const dias = 56;
  const medir = (punto, ms, turbidez, cloro, observacion = null) => {
    const t = Math.round(turbidez * 100) / 100;
    const c = Math.round(cloro * 100) / 100;
    const { estado } = evaluarCalidad({ turbidez: t, cloro: c }, umbrales);
    db.run(
      `INSERT INTO mediciones (punto_id, turbidez, cloro, estado, observacion, registrado_por, medido_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [punto.id, t, c, estado, observacion, u.operador, iso(ms), iso(ms)]
    );
    return estado;
  };
  const avisoHistorico = (a) =>
    db.run(
      `INSERT INTO avisos (tipo, nivel, titulo, mensaje, sector_id, inicio, fin, activo, automatico, punto_id, creado_por, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
      [
        a.tipo,
        a.nivel,
        a.titulo,
        a.mensaje,
        a.sector_id ?? null,
        a.inicio,
        a.fin,
        a.automatico ? 1 : 0,
        a.punto_id ?? null,
        a.creado_por ?? u.operador,
        a.inicio,
      ]
    );

  db.transaction(() => {
    for (const p of puntos.filter((x) => x.tipo !== 'camion_aljibe')) {
      for (let d = dias; d >= 1; d -= az.entero(2, 3)) {
        const base = localAUtc(...fechaLocalPartes(ahora - d * 24 * HORA), 10, az.entero(0, 50)).getTime();
        medir(p, base, Math.max(0.1, 0.55 + 0.25 * az.normal()), Math.min(1.4, Math.max(0.3, 0.62 + 0.14 * az.normal())));
      }
    }
    // Episodios históricos fuera de norma (con su aviso ya cerrado).
    const llano = puntos.find((p) => p.nombre === 'Muestreo El Llano');
    const t1 = ahora - 20 * 24 * HORA;
    medir(llano, t1, 3.1, 0.45, 'Turbidez después de rotura de matriz.');
    avisoHistorico({
      tipo: 'riesgo_calidad',
      nivel: 'advertencia',
      titulo: 'Precaución con la calidad del agua: El Llano',
      mensaje: mensajeAlertaCalidad(llano.nombre, evaluarCalidad({ turbidez: 3.1, cloro: 0.45 }, umbrales).motivos, 'precaucion'),
      sector_id: llano.sector.id,
      inicio: iso(t1),
      fin: iso(t1 + 30 * HORA),
      automatico: true,
      punto_id: llano.id,
    });
    medir(llano, t1 + 28 * HORA, 0.8, 0.6, 'Normalizado tras lavado de red.');

    const parcelas = puntos.find((p) => p.nombre === 'Estanque Las Parcelas');
    const t2 = ahora - 9 * 24 * HORA;
    medir(parcelas, t2, 0.4, 2.4, 'Dosificación alta de cloro.');
    avisoHistorico({
      tipo: 'riesgo_calidad',
      nivel: 'advertencia',
      titulo: 'Precaución con la calidad del agua: Las Parcelas',
      mensaje: mensajeAlertaCalidad(
        parcelas.nombre,
        evaluarCalidad({ turbidez: 0.4, cloro: 2.4 }, umbrales).motivos,
        'precaucion'
      ),
      sector_id: parcelas.sector.id,
      inicio: iso(t2),
      fin: iso(t2 + 20 * HORA),
      automatico: true,
      punto_id: parcelas.id,
    });
    medir(parcelas, t2 + 18 * HORA, 0.4, 0.9, 'Dosificación corregida.');

    // Medición de hoy en el camión aljibe.
    const aljibe = puntos.find((p) => p.tipo === 'camion_aljibe');
    medir(aljibe, ahora - 3 * HORA, 0.3, 0.8, 'Control al cargar el estanque del camión.');
  });

  // ---------- Incidencias históricas (resueltas) ----------
  const metas = CONFIG_INICIAL.metas;
  const pesosSector = sectores.map((s) => [s, s.poblacion * (s.nombre === 'Los Aromos' || s.nombre === 'El Llano' ? 1.4 : 1)]);
  const focos = new Map(sectores.map((s) => [s.id, [puntoAlAzar(az, s), puntoAlAzar(az, s)]]));
  const insertarIncidencia = (i) =>
    db.run(
      `INSERT INTO incidencias (tipo, magnitud, descripcion, referencia, lat, lng, sector_id, foto, estado, prioridad,
          reportado_por, cuadrilla_id, nota_cierre, foto_cierre, motivo_descarte, ciclo, created_at, priorizada_at,
          asignada_at, iniciada_at, resuelta_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
      [
        i.tipo,
        i.magnitud ?? null,
        i.descripcion,
        i.referencia,
        i.lat,
        i.lng,
        i.sector_id,
        i.foto ?? null,
        i.estado,
        i.prioridad ?? null,
        i.reportado_por,
        i.cuadrilla_id ?? null,
        i.nota_cierre ?? null,
        i.foto_cierre ?? null,
        i.motivo_descarte ?? null,
        i.created_at,
        i.priorizada_at ?? null,
        i.asignada_at ?? null,
        i.iniciada_at ?? null,
        i.resuelta_at ?? null,
        i.updated_at ?? i.created_at,
      ]
    ).lastInsertRowid;
  const evento = (incId, usuarioId, tipo, detalle, ms) =>
    db.run('INSERT INTO incidencia_eventos (incidencia_id, usuario_id, tipo, detalle, created_at) VALUES (?, ?, ?, ?, ?)', [
      incId,
      usuarioId,
      tipo,
      detalle,
      iso(ms),
    ]);
  const validar = (incId, usuarioId, fase, tipo, ms, comentario = null) =>
    db.run(
      `INSERT OR IGNORE INTO validaciones (incidencia_id, usuario_id, fase, tipo, ciclo, comentario, created_at)
       VALUES (?, ?, ?, ?, 1, ?, ?)`,
      [incId, usuarioId, fase, tipo, comentario, iso(ms)]
    );
  const nombreCuadrilla = { [u.norte]: 'Cuadrilla Norte', [u.oriente]: 'Cuadrilla Oriente', [u.sur]: 'Cuadrilla Sur' };

  db.transaction(() => {
    const total = 128;
    let creadas = 0;
    let intentos = 0;
    while (creadas < total && intentos < 2000) {
      intentos++;
      const s = az.ponderado(pesosSector);
      const tipo = az.ponderado([
        ['fuga', 55],
        ['corte', 11],
        ['agua_turbia', 9],
        ['baja_presion', 16],
        ['otro', 9],
      ]);
      const magnitud =
        tipo === 'fuga'
          ? az.ponderado([
              ['pequena', 35],
              ['mediana', 45],
              ['grande', 20],
            ])
          : null;
      // Hora de creación: entre las 7:00 y las 23:00, más reportes en la mañana y la tarde.
      const diaAtras = az.entre(0.8, dias);
      const partes = fechaLocalPartes(ahora - diaAtras * 24 * HORA);
      const hora = az.ponderado([
        [7, 4],
        [8, 7],
        [9, 8],
        [10, 7],
        [11, 6],
        [12, 5],
        [13, 5],
        [14, 5],
        [15, 5],
        [16, 6],
        [17, 7],
        [18, 8],
        [19, 8],
        [20, 6],
        [21, 4],
        [22, 3],
      ]);
      const creadoMs = localAUtc(...partes, hora, az.entero(0, 59)).getTime();
      const semana = Math.floor((ahora - creadoMs) / (7 * 24 * HORA)); // 0 = más reciente
      const factor = 0.93 + semana * 0.06; // los tiempos mejoran con las semanas de uso
      const inc = { tipo, magnitud, created_at: iso(creadoMs), estado: 'reportada' };
      const { prioridad } = prioridadSugerida(inc, { metaHoras: metas.horasAtencionFuga, cuando: iso(creadoMs) });

      let asignaMs = creadoMs + az.lognormal(0.75 * factor, 0.6) * HORA;
      const horaCreacion = horaLocal(iso(creadoMs));
      if ((horaCreacion >= 21 || horaCreacion < 7) && prioridad !== 'alta') {
        const p = fechaLocalPartes(creadoMs + 12 * HORA);
        asignaMs = localAUtc(...p, 8, az.entero(0, 40)).getTime();
      }
      const baseReparacion = {
        fuga: { pequena: 0.9, mediana: 1.5, grande: 2.4 }[magnitud],
        corte: 2.2,
        agua_turbia: 2.6,
        baja_presion: 1.4,
        otro: 1.1,
      }[tipo];
      const inicioMs = asignaMs + az.entre(0.2, 0.7) * HORA;
      const resueltaMs = inicioMs + az.lognormal(baseReparacion * factor, 0.45) * HORA;
      if (resueltaMs > ahora - 0.5 * HORA) continue;

      const enFoco = tipo === 'fuga' && az.rnd() < 0.22;
      const [lat, lng] = puntoAlAzar(az, s, enFoco ? az.elegir(focos.get(s.id)) : null, 0.0003);
      const reportadoPor = vecinoDe(s.id);
      const cuadrilla = cuadrillaDe(s);
      const descartada = az.rnd() < 0.04;
      const conInicio = az.rnd() < 0.85;
      const id = insertarIncidencia({
        ...inc,
        descripcion: az.elegir(DESCRIPCIONES[tipo]),
        referencia: `${az.elegir(s.calles)} ${az.entero(100, 2400)}`,
        lat,
        lng,
        sector_id: s.id,
        estado: descartada ? 'descartada' : 'resuelta',
        prioridad,
        reportado_por: reportadoPor,
        cuadrilla_id: descartada ? null : cuadrilla,
        nota_cierre: descartada ? null : az.elegir(NOTAS_CIERRE),
        motivo_descarte: descartada ? 'Reporte duplicado de una incidencia ya atendida.' : null,
        priorizada_at: iso(asignaMs),
        asignada_at: descartada ? null : iso(asignaMs),
        iniciada_at: descartada || !conInicio ? null : iso(inicioMs),
        resuelta_at: descartada ? null : iso(resueltaMs),
        updated_at: iso(descartada ? asignaMs : resueltaMs),
      });
      evento(id, reportadoPor, 'creada', `Reporte en ${s.nombre}`, creadoMs);
      if (descartada) {
        evento(id, u.operador, 'descartada', 'Reporte duplicado de una incidencia ya atendida.', asignaMs);
        creadas++;
        continue;
      }
      // Confirmaciones de otros vecinos antes de la asignación (HU8).
      if (az.rnd() < 0.3) {
        const n = az.entero(1, 3);
        for (let k = 0; k < n; k++) {
          const quien = vecinoDe(s.id, [reportadoPor]);
          const ms = creadoMs + (asignaMs - creadoMs) * az.entre(0.1, 0.9);
          validar(id, quien, 'reporte', 'confirma_reporte', ms);
          evento(id, quien, 'confirmada', 'Un vecino confirmó el reporte', ms);
        }
      }
      evento(id, u.operador, 'asignada', `Asignada a ${nombreCuadrilla[cuadrilla]}`, asignaMs);
      if (conInicio) evento(id, cuadrilla, 'iniciada', 'La cuadrilla comenzó la reparación', inicioMs);
      evento(id, cuadrilla, 'resuelta', 'Agua restablecida', resueltaMs);
      // Validación de la reparación por el vecino que reportó (HU8).
      if (az.rnd() < 0.62) {
        const ms = resueltaMs + az.entre(1, 20) * HORA;
        if (ms < ahora) {
          const persiste = az.rnd() < 0.08;
          validar(id, reportadoPor, 'solucion', persiste ? 'persiste_problema' : 'confirma_solucion', ms);
          evento(
            id,
            reportadoPor,
            persiste ? 'persiste' : 'validada',
            persiste ? 'Un vecino indica que el problema persiste' : 'Un vecino confirmó que se solucionó',
            ms
          );
        }
      }
      creadas++;
    }
  });

  // Algunos reportes históricos de la vecina demo, para su historial.
  const historialMaria = db
    .all(`SELECT id FROM incidencias WHERE sector_id = ? AND estado = 'resuelta' ORDER BY created_at DESC LIMIT 3 OFFSET 2`, [
      sector('Los Aromos').id,
    ])
    .map((f) => f.id);
  db.transaction(() => {
    for (const id of historialMaria) {
      db.run('UPDATE incidencias SET reportado_por = ? WHERE id = ?', [u.vecina, id]);
      db.run("UPDATE incidencia_eventos SET usuario_id = ? WHERE incidencia_id = ? AND tipo = 'creada'", [u.vecina, id]);
      db.run("UPDATE validaciones SET usuario_id = ? WHERE incidencia_id = ? AND fase = 'solucion'", [u.vecina, id]);
      db.run("UPDATE incidencia_eventos SET usuario_id = ? WHERE incidencia_id = ? AND tipo IN ('validada','persiste')", [
        u.vecina,
        id,
      ]);
      // María ya validó sus reportes antiguos: en la demo solo le queda pendiente el de ayer.
      const cierre = new Date(db.get('SELECT resuelta_at FROM incidencias WHERE id = ?', [id]).resuelta_at).getTime();
      const cuando = Math.min(cierre + 3 * HORA, ahora - HORA);
      const r = db.run(
        `INSERT OR IGNORE INTO validaciones (incidencia_id, usuario_id, fase, tipo, ciclo, created_at)
         VALUES (?, ?, 'solucion', 'confirma_solucion', 1, ?)`,
        [id, u.vecina, iso(cuando)]
      );
      if (r.changes) evento(id, u.vecina, 'validada', 'Un vecino confirmó que se solucionó', cuando);
    }
  });

  // Cortes históricos (avisos ya cerrados).
  db.transaction(() => {
    for (let k = 0; k < 6; k++) {
      const s = az.elegir(sectores);
      const ms = localAUtc(
        ...fechaLocalPartes(ahora - az.entero(3, 50) * 24 * HORA),
        az.entero(8, 15),
        az.elegir([0, 30])
      ).getTime();
      const programado = az.rnd() < 0.6;
      avisoHistorico({
        tipo: programado ? 'corte_programado' : 'corte_imprevisto',
        nivel: programado ? 'advertencia' : 'critico',
        titulo: programado ? `Corte programado en ${s.nombre}` : `Corte imprevisto en ${s.nombre}`,
        mensaje: programado
          ? 'Mantención de la red. Junta agua con anticipación.'
          : 'Rotura de matriz. Estamos trabajando para reponer el suministro.',
        sector_id: s.id,
        inicio: iso(ms),
        fin: iso(ms + az.entre(2, 5) * HORA),
      });
    }
  });

  // ---------- Situación actual (lo que se ve al abrir la demo) ----------
  const hace = (min) => ahora - min * 60 * 1000;
  const fotoFuga = copiarFoto('fuga.jpg');
  const fotoMedidor = copiarFoto('medidor.jpg');
  const fotoTurbia = copiarFoto('agua_turbia.jpg');
  const fotoCorte = copiarFoto('corte.jpg');
  const fotoReparacion = copiarFoto('reparacion.jpg');
  const aromos = sector('Los Aromos');
  const estacion = sector('La Estación');
  const bosque = sector('Villa El Bosque');
  const llano = sector('El Llano');
  const santaRosa = sector('Santa Rosa');
  const parcelas = sector('Las Parcelas');
  const ids = {};

  db.transaction(() => {
    // 1) Fuga grande recién reportada en Los Aromos (la vecina demo puede confirmarla).
    let [lat, lng] = puntoAlAzar(az, aromos, focos.get(aromos.id)[0], 0.0002);
    let quien = vecinoDe(aromos.id, [u.vecina]);
    ids.fugaGrande = insertarIncidencia({
      tipo: 'fuga',
      magnitud: 'grande',
      descripcion: 'Rotura en la vereda, sale mucha agua hacia la calle.',
      referencia: 'Calle Los Aromos 1180',
      lat,
      lng,
      sector_id: aromos.id,
      foto: fotoFuga,
      estado: 'reportada',
      reportado_por: quien,
      created_at: iso(hace(35)),
    });
    evento(ids.fugaGrande, quien, 'creada', 'Fuga reportada en Los Aromos', hace(35));
    const confirma = vecinoDe(aromos.id, [u.vecina, quien]);
    validar(ids.fugaGrande, confirma, 'reporte', 'confirma_reporte', hace(20));
    evento(ids.fugaGrande, confirma, 'confirmada', 'Un vecino confirmó el reporte', hace(20));

    // 2) Fuga mediana en El Llano sin asignar hace más de 5 h (fuera de plazo).
    [lat, lng] = puntoAlAzar(az, llano, focos.get(llano.id)[0], 0.0002);
    quien = vecinoDe(llano.id);
    ids.fugaVencida = insertarIncidencia({
      tipo: 'fuga',
      magnitud: 'mediana',
      descripcion: 'El medidor está filtrando y se forma un charco.',
      referencia: 'Camino El Llano 740',
      lat,
      lng,
      sector_id: llano.id,
      foto: fotoMedidor,
      estado: 'reportada',
      reportado_por: quien,
      created_at: iso(hace(312)),
    });
    evento(ids.fugaVencida, quien, 'creada', 'Fuga reportada en El Llano', hace(312));

    // 3) Agua turbia en La Estación, reportada por el vecino demo y asignada.
    [lat, lng] = puntoAlAzar(az, estacion);
    ids.turbia = insertarIncidencia({
      tipo: 'agua_turbia',
      descripcion: 'El agua sale café desde ayer en la tarde.',
      referencia: 'Av. La Estación 455',
      lat,
      lng,
      sector_id: estacion.id,
      foto: fotoTurbia,
      estado: 'asignada',
      prioridad: 'alta',
      reportado_por: u.vecino,
      cuadrilla_id: u.oriente,
      created_at: iso(hace(185)),
      priorizada_at: iso(hace(150)),
      asignada_at: iso(hace(150)),
    });
    evento(ids.turbia, u.vecino, 'creada', 'Agua turbia reportada en La Estación', hace(185));
    for (const m of [170, 160]) {
      const v = vecinoDe(estacion.id, [u.vecino]);
      validar(ids.turbia, v, 'reporte', 'confirma_reporte', hace(m));
      evento(ids.turbia, v, 'confirmada', 'Un vecino confirmó el reporte', hace(m));
    }
    evento(ids.turbia, u.operador, 'priorizada', 'Prioridad alta', hace(150));
    evento(ids.turbia, u.operador, 'asignada', 'Asignada a Cuadrilla Oriente', hace(150));

    // 4) Corte en Villa El Bosque, en reparación.
    [lat, lng] = puntoAlAzar(az, bosque);
    quien = vecinoDe(bosque.id);
    ids.corte = insertarIncidencia({
      tipo: 'corte',
      descripcion: 'Sin agua en toda la cuadra.',
      referencia: 'Calle Los Pinos 320',
      lat,
      lng,
      sector_id: bosque.id,
      foto: fotoCorte,
      estado: 'en_reparacion',
      prioridad: 'alta',
      reportado_por: quien,
      cuadrilla_id: u.norte,
      created_at: iso(hace(100)),
      priorizada_at: iso(hace(88)),
      asignada_at: iso(hace(88)),
      iniciada_at: iso(hace(55)),
    });
    evento(ids.corte, quien, 'creada', 'Corte reportado en Villa El Bosque', hace(100));
    evento(ids.corte, u.operador, 'asignada', 'Asignada a Cuadrilla Norte', hace(88));
    evento(ids.corte, u.norte, 'iniciada', 'La cuadrilla comenzó la reparación', hace(55));

    // 5) Baja presión en Santa Rosa, recién llegada.
    [lat, lng] = puntoAlAzar(az, santaRosa);
    quien = vecinoDe(santaRosa.id);
    ids.presion = insertarIncidencia({
      tipo: 'baja_presion',
      descripcion: 'Casi no llega agua al segundo piso.',
      referencia: 'Pasaje Los Copihues 88',
      lat,
      lng,
      sector_id: santaRosa.id,
      estado: 'reportada',
      reportado_por: quien,
      created_at: iso(hace(50)),
    });
    evento(ids.presion, quien, 'creada', 'Baja presión reportada en Santa Rosa', hace(50));

    // 6) Fuga pequeña reportada por la vecina demo, asignada a la Cuadrilla Norte.
    [lat, lng] = puntoAlAzar(az, aromos);
    ids.fugaMaria = insertarIncidencia({
      tipo: 'fuga',
      magnitud: 'pequena',
      descripcion: 'Gotea el arranque de mi medidor.',
      referencia: 'Pasaje Las Acacias 245',
      lat,
      lng,
      sector_id: aromos.id,
      foto: copiarFoto('medidor.jpg'),
      estado: 'asignada',
      prioridad: 'baja',
      reportado_por: u.vecina,
      cuadrilla_id: u.norte,
      created_at: iso(hace(140)),
      priorizada_at: iso(hace(95)),
      asignada_at: iso(hace(95)),
    });
    evento(ids.fugaMaria, u.vecina, 'creada', 'Fuga reportada en Los Aromos', hace(140));
    evento(ids.fugaMaria, u.operador, 'asignada', 'Asignada a Cuadrilla Norte', hace(95));

    // 7) Fuga de la vecina demo resuelta ayer, pendiente de su validación (HU8).
    [lat, lng] = puntoAlAzar(az, aromos);
    ids.resueltaMaria = insertarIncidencia({
      tipo: 'fuga',
      magnitud: 'mediana',
      descripcion: 'Sale agua bajo el pavimento frente a mi casa.',
      referencia: 'Calle Central 1530',
      lat,
      lng,
      sector_id: aromos.id,
      foto: copiarFoto('fuga.jpg'),
      estado: 'resuelta',
      prioridad: 'media',
      reportado_por: u.vecina,
      cuadrilla_id: u.norte,
      nota_cierre: 'Cambio de abrazadera y prueba de presión.',
      foto_cierre: fotoReparacion,
      created_at: iso(hace(26 * 60)),
      priorizada_at: iso(hace(25.4 * 60)),
      asignada_at: iso(hace(25.4 * 60)),
      iniciada_at: iso(hace(24.9 * 60)),
      resuelta_at: iso(hace(23.6 * 60)),
    });
    evento(ids.resueltaMaria, u.vecina, 'creada', 'Fuga reportada en Los Aromos', hace(26 * 60));
    evento(ids.resueltaMaria, u.operador, 'asignada', 'Asignada a Cuadrilla Norte', hace(25.4 * 60));
    evento(ids.resueltaMaria, u.norte, 'iniciada', 'La cuadrilla comenzó la reparación', hace(24.9 * 60));
    evento(
      ids.resueltaMaria,
      u.norte,
      'resuelta',
      'Agua restablecida: Cambio de abrazadera y prueba de presión.',
      hace(23.6 * 60)
    );

    // 8) Fuga resuelta en El Llano donde dos vecinos dicen que el problema persiste.
    [lat, lng] = puntoAlAzar(az, llano, focos.get(llano.id)[1], 0.0002);
    quien = vecinoDe(llano.id);
    ids.persiste = insertarIncidencia({
      tipo: 'fuga',
      magnitud: 'mediana',
      descripcion: 'Brota agua en el pasaje.',
      referencia: 'Pasaje Los Maitenes 61',
      lat,
      lng,
      sector_id: llano.id,
      estado: 'resuelta',
      prioridad: 'media',
      reportado_por: quien,
      cuadrilla_id: u.sur,
      nota_cierre: 'Ajuste de unión.',
      created_at: iso(hace(30 * 60)),
      priorizada_at: iso(hace(29 * 60)),
      asignada_at: iso(hace(29 * 60)),
      iniciada_at: iso(hace(28.5 * 60)),
      resuelta_at: iso(hace(27 * 60)),
    });
    evento(ids.persiste, quien, 'creada', 'Fuga reportada en El Llano', hace(30 * 60));
    evento(ids.persiste, u.operador, 'asignada', 'Asignada a Cuadrilla Sur', hace(29 * 60));
    evento(ids.persiste, u.sur, 'resuelta', 'Agua restablecida: Ajuste de unión.', hace(27 * 60));
    validar(ids.persiste, quien, 'solucion', 'persiste_problema', hace(10 * 60), 'Sigue saliendo agua, aunque menos.');
    evento(
      ids.persiste,
      quien,
      'persiste',
      'Un vecino indica que el problema persiste: Sigue saliendo agua, aunque menos.',
      hace(10 * 60)
    );
    const otro = vecinoDe(llano.id, [quien]);
    validar(ids.persiste, otro, 'solucion', 'persiste_problema', hace(6 * 60));
    evento(ids.persiste, otro, 'persiste', 'Un vecino indica que el problema persiste', hace(6 * 60));
  });

  // Dos reparaciones cerradas durante el día (se ven en «Resueltas hoy» y en «Cerrados hoy»).
  db.transaction(() => {
    let [lat, lng] = puntoAlAzar(az, bosque);
    let quien = vecinoDe(bosque.id);
    ids.hoy1 = insertarIncidencia({
      tipo: 'fuga',
      magnitud: 'pequena',
      descripcion: 'Filtración en el medidor de la esquina.',
      referencia: 'Pasaje Los Robles 77',
      lat,
      lng,
      sector_id: bosque.id,
      estado: 'resuelta',
      prioridad: 'baja',
      reportado_por: quien,
      cuadrilla_id: u.norte,
      nota_cierre: 'Cambio de llave de paso del medidor.',
      created_at: iso(hace(330)),
      priorizada_at: iso(hace(300)),
      asignada_at: iso(hace(300)),
      iniciada_at: iso(hace(265)),
      resuelta_at: iso(hace(215)),
    });
    evento(ids.hoy1, quien, 'creada', 'Fuga reportada en Villa El Bosque', hace(330));
    evento(ids.hoy1, u.operador, 'asignada', 'Asignada a Cuadrilla Norte', hace(300));
    evento(ids.hoy1, u.norte, 'iniciada', 'La cuadrilla comenzó la reparación', hace(265));
    evento(ids.hoy1, u.norte, 'resuelta', 'Agua restablecida: Cambio de llave de paso del medidor.', hace(215));
    validar(ids.hoy1, quien, 'solucion', 'confirma_solucion', hace(150));
    evento(ids.hoy1, quien, 'validada', 'Un vecino confirmó que se solucionó', hace(150));

    [lat, lng] = puntoAlAzar(az, santaRosa);
    quien = vecinoDe(santaRosa.id);
    ids.hoy2 = insertarIncidencia({
      tipo: 'fuga',
      magnitud: 'mediana',
      descripcion: 'Sale agua bajo la vereda frente a la escuela.',
      referencia: 'Calle La Escuela 410',
      lat,
      lng,
      sector_id: santaRosa.id,
      estado: 'resuelta',
      prioridad: 'media',
      reportado_por: quien,
      cuadrilla_id: u.sur,
      nota_cierre: 'Se reemplazó un tramo de 1 m de cañería.',
      created_at: iso(hace(250)),
      priorizada_at: iso(hace(228)),
      asignada_at: iso(hace(228)),
      iniciada_at: iso(hace(200)),
      resuelta_at: iso(hace(118)),
    });
    evento(ids.hoy2, quien, 'creada', 'Fuga reportada en Santa Rosa', hace(250));
    evento(ids.hoy2, u.operador, 'asignada', 'Asignada a Cuadrilla Sur', hace(228));
    evento(ids.hoy2, u.sur, 'iniciada', 'La cuadrilla comenzó la reparación', hace(200));
    evento(ids.hoy2, u.sur, 'resuelta', 'Agua restablecida: Se reemplazó un tramo de 1 m de cañería.', hace(118));
  });

  // ---------- Avisos vigentes (HU2) y alerta de calidad activa (HU5) ----------
  const estacionSede = puntos.find((p) => p.nombre === 'Sede vecinal La Estación');
  const medidoMs = hace(20 * 60);
  medir(estacionSede, medidoMs, 5.4, 0.12, 'Agua visiblemente turbia en la llave de la sede.');
  const alertaId = publicarAviso(db, {
    tipo: 'riesgo_calidad',
    nivel: 'critico',
    titulo: 'Riesgo en la calidad del agua: La Estación',
    mensaje: mensajeAlertaCalidad(
      estacionSede.nombre,
      evaluarCalidad({ turbidez: 5.4, cloro: 0.12 }, umbrales).motivos,
      'riesgo'
    ),
    sector_id: estacion.id,
    automatico: true,
    punto_id: estacionSede.id,
  });
  db.run('UPDATE avisos SET created_at = ?, inicio = ? WHERE id = ?', [iso(medidoMs), iso(medidoMs), alertaId]);

  const corteId = publicarAviso(db, {
    tipo: 'corte_imprevisto',
    nivel: 'critico',
    titulo: 'Corte imprevisto en Villa El Bosque',
    mensaje:
      'Rotura de matriz en Calle Los Pinos. La Cuadrilla Norte ya está trabajando. Mientras tanto, usa el Pilón Plaza Villa El Bosque.',
    sector_id: bosque.id,
    inicio: iso(hace(85)),
    incidencia_id: ids.corte,
    creado_por: u.operador,
  });
  db.run('UPDATE avisos SET created_at = ? WHERE id = ?', [iso(hace(85)), corteId]);

  const manana = fechaLocalPartes(ahora + 24 * HORA);
  const programadoId = publicarAviso(db, {
    tipo: 'corte_programado',
    nivel: 'advertencia',
    titulo: 'Corte programado en Las Parcelas',
    mensaje:
      'Mantención del Estanque Las Parcelas. Junta agua con anticipación. Habrá un camión aljibe en el acceso a las parcelas.',
    sector_id: parcelas.id,
    inicio: localAUtc(...manana, 9, 0).toISOString(),
    fin: localAUtc(...manana, 14, 0).toISOString(),
    creado_por: u.operador,
  });
  db.run('UPDATE avisos SET created_at = ? WHERE id = ?', [iso(hace(26 * 60)), programadoId]);

  // Resumen de la semana pasada (HU10) y dos semanas anteriores como historial.
  for (const semanasAtras of [3, 2]) {
    const { inicio } = rangoSemana(new Date(ahora - semanasAtras * 7 * 24 * HORA));
    const r = publicarResumen(db, { fecha: inicio.toISOString() });
    const publicadoMs = inicio.getTime() + (7 * 24 + 8) * HORA;
    db.run('UPDATE avisos SET created_at = ?, inicio = ?, fin = ?, activo = 0 WHERE id = ?', [
      iso(publicadoMs),
      iso(publicadoMs),
      iso(publicadoMs + 7 * 24 * HORA),
      r.aviso_id,
    ]);
    db.run('DELETE FROM notificaciones WHERE aviso_id = ?', [r.aviso_id]);
  }
  const ultimo = publicarResumen(db, {});
  const lunes = rangoSemana(new Date(ahora)).inicio.getTime() + 8 * HORA;
  if (lunes < ahora) {
    db.run('UPDATE avisos SET created_at = ?, inicio = ?, fin = ? WHERE id = ?', [
      iso(lunes),
      iso(lunes),
      iso(lunes + 7 * 24 * HORA),
      ultimo.aviso_id,
    ]);
    db.run('UPDATE notificaciones SET created_at = ? WHERE aviso_id = ?', [iso(lunes), ultimo.aviso_id]);
  }

  // ---------- Notificaciones personales de la demo ----------
  const notificarDemo = (usuarioId, titulo, mensaje, enlace, minutos, leida = 0, nivel = 'info') =>
    db.run(
      `INSERT INTO notificaciones (usuario_id, titulo, mensaje, enlace, nivel, leida, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [usuarioId, titulo, mensaje, enlace, nivel, leida, iso(hace(minutos))]
    );
  const cod = (id) => `FC-${String(id).padStart(4, '0')}`;
  db.transaction(() => {
    notificarDemo(
      u.vecina,
      `Agua restablecida: ${cod(ids.resueltaMaria)}`,
      '¿Se solucionó? Confírmalo en FugaCero para cerrar el ciclo.',
      `/vecino/sector?incidencia=${ids.resueltaMaria}`,
      23.6 * 60
    );
    notificarDemo(
      u.vecina,
      `Tu reporte ${cod(ids.fugaMaria)} fue asignado`,
      'Cuadrilla Norte se hará cargo.',
      `/vecino/reportes?incidencia=${ids.fugaMaria}`,
      95
    );
    notificarDemo(
      u.vecino,
      `Tu reporte ${cod(ids.turbia)} fue asignado`,
      'Cuadrilla Oriente se hará cargo.',
      `/vecino/reportes?incidencia=${ids.turbia}`,
      150
    );
    for (const [id, tipo, min, nivel] of [
      [ids.fugaVencida, 'Fuga', 312, 'info'],
      [ids.presion, 'Baja presión', 50, 'info'],
      [ids.fugaGrande, 'Fuga', 35, 'advertencia'],
    ]) {
      notificarDemo(
        u.operador,
        `Nuevo reporte ${cod(id)}: ${tipo}`,
        null,
        `/operador?incidencia=${id}`,
        min,
        min > 200 ? 1 : 0,
        nivel
      );
    }
    notificarDemo(
      u.operador,
      `Validación comunitaria: ${cod(ids.persiste)} sigue con problemas`,
      'Sigue saliendo agua, aunque menos.',
      `/operador?incidencia=${ids.persiste}`,
      10 * 60,
      0,
      'advertencia'
    );
    notificarDemo(
      u.norte,
      `Nuevo trabajo ${cod(ids.corte)}: Corte de agua`,
      'Villa El Bosque · prioridad alta',
      `/cuadrilla?incidencia=${ids.corte}`,
      88,
      1,
      'advertencia'
    );
    notificarDemo(
      u.norte,
      `Nuevo trabajo ${cod(ids.fugaMaria)}: Fuga`,
      'Los Aromos · prioridad baja',
      `/cuadrilla?incidencia=${ids.fugaMaria}`,
      95,
      0
    );
    notificarDemo(
      u.oriente,
      `Nuevo trabajo ${cod(ids.turbia)}: Agua turbia`,
      'La Estación · prioridad alta',
      `/cuadrilla?incidencia=${ids.turbia}`,
      150,
      0,
      'advertencia'
    );
    notificarDemo(
      u.municipio,
      'Alerta de calidad en La Estación',
      'Sede vecinal La Estación: turbidez de 5,4 UNT y cloro libre de 0,12 mg/L.',
      '/municipio',
      20 * 60,
      0,
      'critico'
    );
  });

  return { sectores, usuarios: u, ids };
}

// Año, mes y día locales (Chile) de un instante en milisegundos.
function fechaLocalPartes(ms) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: config.zonaHoraria, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(ms))
    .split('-')
    .map(Number);
  return f;
}

// Ejecución directa: node server/seed.js [--vacio]
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const vacio = process.argv.includes('--vacio');
  for (const f of [config.dbFile, `${config.dbFile}.tmp`]) if (fs.existsSync(f)) fs.rmSync(f);
  if (fs.existsSync(config.uploadsDir)) {
    for (const f of fs.readdirSync(config.uploadsDir)) if (f !== '.gitkeep') fs.rmSync(path.join(config.uploadsDir, f));
  }
  const db = await openDatabase(config.dbFile);
  const r = await sembrar(db, { demo: !vacio });
  db.close();
  console.log(`Base de datos creada en ${config.dbFile}`);
  console.log(
    `Comunidad ${config.comunidad.nombre}, ${r.sectores.length} sectores${vacio ? ' (sin historia de demostración)' : ''}`
  );
  console.log(`Contraseña de todas las cuentas de prueba: ${CLAVE_DEMO}`);
}
