// Pruebas de aceptación de la API, organizadas por historia de usuario.
// Ejecutar con: npm test
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Carpeta temporal para fotos: las pruebas no tocan los datos reales.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fugacero-test-'));
process.env.UPLOADS_DIR = tmp;

const { openDatabase } = await import('../db.js');
const { crearApp } = await import('../app.js');
const { sembrar, CLAVE_DEMO } = await import('../seed.js');

// Imagen JPEG mínima válida para simular la foto del celular.
const JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64'
);

async function levantar({ demo }) {
  const db = await openDatabase(':memory:');
  const datos = await sembrar(db, { demo });
  const app = crearApp({ db, uploadsDir: tmp });
  const server = await new Promise((ok) => {
    const s = app.listen(0, () => ok(s));
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;

  async function api(metodo, ruta, { token, body, form } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    let cuerpo;
    if (form) {
      cuerpo = new FormData();
      for (const [k, v] of Object.entries(form)) {
        if (v instanceof Blob) cuerpo.append(k, v, 'foto.jpg');
        else if (v !== undefined) cuerpo.append(k, String(v));
      }
    } else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      cuerpo = JSON.stringify(body);
    }
    const res = await fetch(base + ruta, { method: metodo, headers, body: cuerpo });
    const tipo = res.headers.get('content-type') || '';
    const data = tipo.includes('json') ? await res.json() : await res.text();
    return { status: res.status, data };
  }

  async function login(email) {
    const r = await api('POST', '/auth/login', { body: { email, password: CLAVE_DEMO } });
    assert.equal(r.status, 200, `login ${email}`);
    return r.data.token;
  }

  return { db, datos, server, api, login };
}

const fotoBlob = () => new Blob([JPEG], { type: 'image/jpeg' });

describe('FugaCero (sin historia de demostración)', () => {
  let ctx;
  const t = {};
  let aromos;
  let estacion;

  before(async () => {
    ctx = await levantar({ demo: false });
    aromos = ctx.datos.sectores.find((s) => s.nombre === 'Los Aromos');
    estacion = ctx.datos.sectores.find((s) => s.nombre === 'La Estación');
    t.vecina = await ctx.login('vecina@fugacero.cl');
    t.vecino = await ctx.login('vecino@fugacero.cl');
    t.operador = await ctx.login('operador@fugacero.cl');
    t.norte = await ctx.login('cuadrilla.norte@fugacero.cl');
    t.sur = await ctx.login('cuadrilla.sur@fugacero.cl');
    t.municipio = await ctx.login('municipio@fugacero.cl');
    // Una segunda vecina del sector Los Aromos para la validación comunitaria.
    const r = await ctx.api('POST', '/auth/registro', {
      body: { nombre: 'Rosa Fuentes', email: 'rosa@ejemplo.cl', password: 'clave123', sector_id: aromos.id },
    });
    assert.equal(r.status, 201);
    t.rosa = r.data.token;
  });

  after(() => ctx.server.close());

  describe('Cuentas y acceso', () => {
    test('rechaza una contraseña incorrecta', async () => {
      const r = await ctx.api('POST', '/auth/login', { body: { email: 'vecina@fugacero.cl', password: 'otra' } });
      assert.equal(r.status, 401);
    });
    test('no permite registrar dos veces el mismo correo', async () => {
      const r = await ctx.api('POST', '/auth/registro', {
        body: { nombre: 'Copia', email: 'rosa@ejemplo.cl', password: 'clave123', sector_id: aromos.id },
      });
      assert.equal(r.status, 409);
    });
    test('las rutas del equipo exigen el rol correcto', async () => {
      assert.equal((await ctx.api('GET', '/incidencias')).status, 401);
      assert.equal((await ctx.api('GET', '/incidencias', { token: t.vecina })).status, 403);
      assert.equal((await ctx.api('GET', '/metricas/tablero', { token: t.vecina })).status, 403);
    });
  });

  let fuga;
  describe('HU1 · Reportar fuga con foto y GPS', () => {
    test('la vecina reporta una fuga con foto y ubicación', async () => {
      const r = await ctx.api('POST', '/incidencias', {
        token: t.vecina,
        form: {
          tipo: 'fuga',
          magnitud: 'grande',
          descripcion: 'Sale mucha agua',
          referencia: 'Calle Los Aromos 100',
          lat: aromos.centro_lat,
          lng: aromos.centro_lng,
          foto: fotoBlob(),
        },
      });
      assert.equal(r.status, 201, JSON.stringify(r.data));
      fuga = r.data;
      assert.equal(fuga.estado, 'reportada');
      assert.equal(fuga.sector_nombre, 'Los Aromos');
      assert.match(fuga.codigo, /^FC-\d{4}$/);
      assert.ok(fuga.foto.startsWith('/uploads/'));
      assert.equal(fuga.prioridad_sugerida, 'alta');
      assert.ok(fs.existsSync(path.join(tmp, path.basename(fuga.foto))));
    });
    test('una fuga sin foto se rechaza', async () => {
      const r = await ctx.api('POST', '/incidencias', {
        token: t.vecina,
        form: { tipo: 'fuga', lat: aromos.centro_lat, lng: aromos.centro_lng },
      });
      assert.equal(r.status, 400);
      assert.match(r.data.error, /foto/i);
    });
    test('una ubicación fuera de la comunidad se rechaza', async () => {
      const r = await ctx.api('POST', '/incidencias', {
        token: t.vecina,
        form: { tipo: 'corte', lat: -33.45, lng: -70.66 },
      });
      assert.equal(r.status, 400);
      assert.match(r.data.error, /fuera del área/);
    });
    test('el operador recibe una notificación del nuevo reporte', async () => {
      const r = await ctx.api('GET', '/notificaciones', { token: t.operador });
      assert.ok(r.data.items.some((n) => n.titulo.includes(fuga.codigo)));
    });
    test('el vecino ve su reporte en «Mis reportes»', async () => {
      const r = await ctx.api('GET', '/incidencias/mias', { token: t.vecina });
      assert.ok(r.data.items.some((i) => i.id === fuga.id));
    });
  });

  describe('HU8 · Validación comunitaria (confirmar el reporte)', () => {
    test('otra vecina encuentra la fuga cercana y la confirma', async () => {
      const cerca = await ctx.api('GET', `/incidencias/cercanas?lat=${aromos.centro_lat}&lng=${aromos.centro_lng}&radio=100`, {
        token: t.rosa,
      });
      assert.ok(cerca.data.items.some((i) => i.id === fuga.id));
      const r = await ctx.api('POST', `/incidencias/${fuga.id}/validar`, { token: t.rosa, body: { tipo: 'confirma_reporte' } });
      assert.equal(r.status, 200);
      assert.equal(r.data.confirmaciones, 1);
      assert.equal(r.data.foto, undefined, 'otros vecinos no ven la foto');
    });
    test('no se puede confirmar dos veces ni confirmar el propio reporte', async () => {
      assert.equal(
        (await ctx.api('POST', `/incidencias/${fuga.id}/validar`, { token: t.rosa, body: { tipo: 'confirma_reporte' } })).status,
        409
      );
      assert.equal(
        (await ctx.api('POST', `/incidencias/${fuga.id}/validar`, { token: t.vecina, body: { tipo: 'confirma_reporte' } }))
          .status,
        409
      );
    });
  });

  describe('HU3 · Panel técnico de incidencias', () => {
    test('el operador ve las incidencias abiertas con prioridad sugerida', async () => {
      const r = await ctx.api('GET', '/incidencias?estado=abiertas', { token: t.operador });
      assert.equal(r.status, 200);
      const item = r.data.items.find((i) => i.id === fuga.id);
      assert.ok(item);
      assert.equal(item.prioridad_efectiva, 'alta');
      assert.ok(item.motivos_prioridad.length > 0);
      assert.equal(item.reportado_por_nombre, 'María González');
    });
    test('el operador fija la prioridad y queda en la línea de tiempo', async () => {
      const r = await ctx.api('PATCH', `/incidencias/${fuga.id}/prioridad`, { token: t.operador, body: { prioridad: 'media' } });
      assert.equal(r.status, 200);
      assert.equal(r.data.prioridad, 'media');
      assert.ok(r.data.eventos.some((e) => e.tipo === 'priorizada'));
    });
    test('el detalle sugiere una cuadrilla', async () => {
      const r = await ctx.api('GET', `/incidencias/${fuga.id}`, { token: t.operador });
      assert.ok(r.data.cuadrilla_sugerida?.id);
    });
  });

  describe('HU7 · Asignación por zona crítica', () => {
    test('el ranking de zonas incluye puntaje, nivel y cuadrilla sugerida', async () => {
      const r = await ctx.api('GET', '/sectores/criticidad', { token: t.operador });
      assert.equal(r.status, 200);
      assert.equal(r.data.items[0].nombre, 'Los Aromos');
      assert.ok(r.data.items[0].puntaje > 0);
      assert.ok(r.data.items[0].cuadrilla_sugerida);
    });
    test('el operador asigna la incidencia a una cuadrilla', async () => {
      const norte = ctx.datos.usuarios.norte;
      const r = await ctx.api('POST', `/incidencias/${fuga.id}/asignar`, { token: t.operador, body: { cuadrilla_id: norte } });
      assert.equal(r.status, 200);
      assert.equal(r.data.estado, 'asignada');
      assert.equal(r.data.cuadrilla_nombre, 'Cuadrilla Norte');
      const n = await ctx.api('GET', '/notificaciones', { token: t.norte });
      assert.ok(n.data.items.some((x) => x.titulo.includes(fuga.codigo)));
    });
    test('asignación masiva de los reportes pendientes de una zona', async () => {
      for (const tipo of ['baja_presion', 'otro']) {
        const r = await ctx.api('POST', '/incidencias', {
          token: t.vecino,
          form: { tipo, lat: estacion.centro_lat, lng: estacion.centro_lng },
        });
        assert.equal(r.status, 201);
      }
      const r = await ctx.api('POST', '/incidencias/asignar-zona', {
        token: t.operador,
        body: { sector_id: estacion.id, cuadrilla_id: ctx.datos.usuarios.oriente },
      });
      assert.equal(r.status, 200);
      assert.equal(r.data.asignadas, 2);
    });
  });

  describe('HU4 · Confirmar agua restablecida', () => {
    test('otra cuadrilla no puede cerrar el trabajo', async () => {
      const r = await ctx.api('POST', `/incidencias/${fuga.id}/iniciar`, { token: t.sur });
      assert.equal(r.status, 403);
    });
    test('la cuadrilla asignada inicia y confirma el agua restablecida', async () => {
      const ini = await ctx.api('POST', `/incidencias/${fuga.id}/iniciar`, { token: t.norte });
      assert.equal(ini.data.estado, 'en_reparacion');
      const r = await ctx.api('POST', `/incidencias/${fuga.id}/resolver`, {
        token: t.norte,
        form: { nota: 'Cambio de abrazadera', foto: fotoBlob() },
      });
      assert.equal(r.status, 200, JSON.stringify(r.data));
      assert.equal(r.data.estado, 'resuelta');
      assert.ok(r.data.resuelta_at);
      assert.ok(r.data.foto_cierre);
    });
    test('quien reportó y quien confirmó reciben el aviso de cierre', async () => {
      for (const token of [t.vecina, t.rosa]) {
        const n = await ctx.api('GET', '/notificaciones', { token });
        assert.ok(n.data.items.some((x) => x.titulo.startsWith('Agua restablecida')));
      }
    });
  });

  describe('HU8 · Validación comunitaria (validar la reparación)', () => {
    test('la vecina confirma que se solucionó', async () => {
      const r = await ctx.api('POST', `/incidencias/${fuga.id}/validar`, {
        token: t.vecina,
        body: { tipo: 'confirma_solucion' },
      });
      assert.equal(r.status, 200);
      assert.equal(r.data.validaciones_ok, 1);
    });
    test('si otra vecina dice que persiste, el operador es avisado y puede reabrir', async () => {
      const r = await ctx.api('POST', `/incidencias/${fuga.id}/validar`, {
        token: t.rosa,
        body: { tipo: 'persiste_problema', comentario: 'Sigue saliendo agua' },
      });
      assert.equal(r.data.validaciones_persiste, 1);
      const n = await ctx.api('GET', '/notificaciones', { token: t.operador });
      assert.ok(n.data.items.some((x) => x.titulo.includes('sigue con problemas')));
      const re = await ctx.api('POST', `/incidencias/${fuga.id}/reabrir`, { token: t.operador, body: {} });
      assert.equal(re.data.estado, 'asignada');
      assert.equal(re.data.ciclo, 2);
      assert.equal(re.data.validaciones_ok, 0, 'las validaciones del ciclo anterior ya no cuentan');
    });
  });

  describe('HU2 · Aviso web de corte o riesgo', () => {
    let aviso;
    test('el operador publica un corte programado para un sector', async () => {
      const r = await ctx.api('POST', '/avisos', {
        token: t.operador,
        body: {
          tipo: 'corte_programado',
          titulo: 'Corte por mantención',
          mensaje: 'Mañana de 9 a 13 h.',
          sector_id: aromos.id,
          inicio: new Date(Date.now() + 86400000).toISOString(),
          fin: new Date(Date.now() + 86400000 + 4 * 3600000).toISOString(),
        },
      });
      assert.equal(r.status, 201);
      aviso = r.data;
      assert.ok(aviso.enviados >= 2, 'llega a los vecinos del sector');
    });
    test('solo los vecinos del sector lo reciben', async () => {
      const vecina = await ctx.api('GET', '/avisos/vigentes', { token: t.vecina });
      const vecino = await ctx.api('GET', '/avisos/vigentes', { token: t.vecino });
      assert.ok(vecina.data.items.some((a) => a.id === aviso.id));
      assert.ok(!vecino.data.items.some((a) => a.id === aviso.id));
    });
    test('al cerrar el aviso deja de estar vigente', async () => {
      await ctx.api('POST', `/avisos/${aviso.id}/cerrar`, { token: t.operador });
      const r = await ctx.api('GET', '/avisos/vigentes', { token: t.vecina });
      assert.ok(!r.data.items.some((a) => a.id === aviso.id));
    });
    test('un vecino no puede publicar avisos', async () => {
      const r = await ctx.api('POST', '/avisos', {
        token: t.vecina,
        body: { tipo: 'informativo', titulo: 'Hola', mensaje: 'Hola' },
      });
      assert.equal(r.status, 403);
    });
  });

  describe('HU5 · Registro de turbidez y cloro', () => {
    let punto;
    test('una medición fuera de norma genera una alerta temprana al sector', async () => {
      const puntos = await ctx.api('GET', '/puntos', { token: t.operador });
      punto = puntos.data.items.find((p) => p.nombre === 'Sede vecinal La Estación');
      const r = await ctx.api('POST', '/mediciones', {
        token: t.operador,
        body: { punto_id: punto.id, turbidez: 6, cloro: 0.1 },
      });
      assert.equal(r.status, 201);
      assert.equal(r.data.estado, 'riesgo');
      assert.equal(r.data.motivos.length, 2);
      assert.equal(r.data.alerta.nivel, 'critico');
      const avisos = await ctx.api('GET', '/avisos/vigentes', { token: t.vecino });
      assert.ok(avisos.data.items.some((a) => a.tipo === 'riesgo_calidad' && a.sector_id === estacion.id));
      const n = await ctx.api('GET', '/notificaciones', { token: t.vecino });
      assert.ok(n.data.items.some((x) => x.titulo.startsWith('Riesgo en la calidad')));
    });
    test('una medición dentro de norma cierra la alerta y avisa la normalización', async () => {
      const r = await ctx.api('POST', '/mediciones', {
        token: t.operador,
        body: { punto_id: punto.id, turbidez: 0.5, cloro: 0.6 },
      });
      assert.equal(r.data.estado, 'ok');
      const avisos = await ctx.api('GET', '/avisos/vigentes', { token: t.vecino });
      assert.ok(!avisos.data.items.some((a) => a.tipo === 'riesgo_calidad'));
      assert.ok(avisos.data.items.some((a) => a.tipo === 'restablecimiento'));
    });
    test('valida los datos de entrada', async () => {
      const r = await ctx.api('POST', '/mediciones', {
        token: t.operador,
        body: { punto_id: punto.id, turbidez: -1, cloro: 0.5 },
      });
      assert.equal(r.status, 400);
    });
  });

  describe('HU6 · Mapa público de puntos seguros', () => {
    test('el mapa se ve sin iniciar sesión y muestra el estado de cada punto', async () => {
      const r = await ctx.api('GET', '/publico/mapa');
      assert.equal(r.status, 200);
      assert.equal(r.data.sectores.length, 6);
      const sede = r.data.puntos.find((p) => p.nombre === 'Sede vecinal La Estación');
      assert.equal(sede.estado, 'seguro');
      assert.ok(r.data.puntos.some((p) => p.estado === 'sin_datos'));
      assert.ok(
        r.data.incidencias.every((i) => i.descripcion === undefined),
        'no expone descripciones'
      );
    });
    test('el operador agrega un camión aljibe al mapa', async () => {
      const r = await ctx.api('POST', '/puntos', {
        token: t.operador,
        body: {
          nombre: 'Camión aljibe plaza',
          tipo: 'camion_aljibe',
          lat: aromos.centro_lat,
          lng: aromos.centro_lng,
          horario: '9 a 13 h',
        },
      });
      assert.equal(r.status, 201);
      const mapa = await ctx.api('GET', '/publico/mapa');
      assert.ok(mapa.data.puntos.some((p) => p.nombre === 'Camión aljibe plaza'));
    });
  });

  describe('HU9 · Historial de incidencias por sector', () => {
    test('filtra por sector y tipo', async () => {
      const r = await ctx.api('GET', `/incidencias?sector_id=${estacion.id}&tipo=otro`, { token: t.municipio });
      assert.equal(r.status, 200);
      assert.equal(r.data.total, 1);
      assert.ok(r.data.items.every((i) => i.sector_id === estacion.id && i.tipo === 'otro'));
    });
    test('resume el historial por sector', async () => {
      const r = await ctx.api('GET', '/sectores/historial', { token: t.municipio });
      const fila = r.data.items.find((s) => s.nombre === 'La Estación');
      assert.equal(fila.total, 2);
      assert.equal(fila.por_tipo.baja_presion, 1);
    });
    test('exporta a CSV', async () => {
      const r = await ctx.api('GET', '/incidencias/exportar', { token: t.municipio });
      assert.equal(r.status, 200);
      const lineas = r.data.trim().split('\r\n');
      assert.match(lineas[0], /Código;Tipo/);
      assert.equal(lineas.length, 1 + 3);
    });
  });

  describe('HU10 · Resumen semanal a la comunidad', () => {
    test('genera el resumen de la semana con texto para compartir', async () => {
      const r = await ctx.api('GET', `/resumen-semanal?fecha=${new Date().toISOString()}`);
      assert.equal(r.status, 200);
      assert.equal(r.data.reportadas, 3);
      assert.match(r.data.texto, /Resumen semanal/);
      assert.match(r.data.texto, /3 problemas reportados/);
    });
    test('el operador lo publica a toda la comunidad una sola vez por semana', async () => {
      const r1 = await ctx.api('POST', '/resumen-semanal/publicar', { token: t.operador, body: {} });
      assert.equal(r1.data.publicado, true);
      const r2 = await ctx.api('POST', '/resumen-semanal/publicar', { token: t.operador, body: {} });
      assert.equal(r2.data.publicado, false);
      const n = await ctx.api('GET', '/notificaciones', { token: t.vecino });
      assert.ok(n.data.items.some((x) => x.titulo.startsWith('Resumen semanal')));
    });
  });

  describe('HU11 · Métricas de tiempo de reparación', () => {
    test('calcula tiempos y el cumplimiento de la meta de 4 h', async () => {
      // Se resuelve una de las incidencias de La Estación para tener datos.
      const lista = await ctx.api('GET', `/incidencias?sector_id=${estacion.id}`, { token: t.operador });
      const inc = lista.data.items[0];
      const oriente = await ctx.login('cuadrilla.oriente@fugacero.cl');
      await ctx.api('POST', `/incidencias/${inc.id}/resolver`, { token: oriente, form: { nota: 'Listo' } });
      const r = await ctx.api('GET', '/metricas/reparacion', { token: t.operador });
      assert.equal(r.status, 200);
      assert.equal(r.data.meta_horas, 4);
      assert.equal(r.data.general.resueltas, 1);
      assert.ok(r.data.general.mediana_total_h < 1);
      assert.ok(Array.isArray(r.data.tendencia) && r.data.tendencia.length >= 1);
    });
  });

  describe('HU12 · Tablero municipal de agua limpia', () => {
    test('muestra entrega, resultado e impacto con las metas', async () => {
      const r = await ctx.api('GET', '/metricas/tablero', { token: t.municipio });
      assert.equal(r.status, 200);
      assert.equal(r.data.metas.horasAtencionFuga, 4);
      assert.equal(r.data.metas.reduccionAguaPerdidaPct, 40);
      assert.ok('pct_fugas_en_meta' in r.data.resultado);
      assert.ok('pct_calidad_dentro_norma' in r.data.impacto);
      assert.equal(r.data.por_sector.length, 6);
    });
    test('el municipio ajusta la línea base y solo él puede hacerlo', async () => {
      const r = await ctx.api('PATCH', '/config/metas', { token: t.municipio, body: { horasLineaBase: 12 } });
      assert.equal(r.status, 200);
      assert.equal(r.data.horasLineaBase, 12);
      assert.equal(r.data.horasAtencionFuga, 4);
      assert.equal((await ctx.api('PATCH', '/config/metas', { token: t.operador, body: { horasLineaBase: 1 } })).status, 403);
    });
  });
});

describe('FugaCero (con 8 semanas de demostración)', () => {
  let ctx;
  before(async () => {
    ctx = await levantar({ demo: true });
  });
  after(() => ctx.server.close());

  test('el seed deja incidencias abiertas, una alerta de calidad y un resumen publicado', async () => {
    const token = await ctx.login('operador@fugacero.cl');
    const abiertas = await ctx.api('GET', '/incidencias?estado=abiertas', { token });
    assert.equal(abiertas.data.total, 6);
    const mapa = await ctx.api('GET', '/publico/mapa');
    assert.ok(mapa.data.avisos.some((a) => a.tipo === 'riesgo_calidad'));
    const publicados = await ctx.api('GET', '/resumen-semanal/publicados');
    assert.ok(publicados.data.items.length >= 3);
  });

  test('las métricas y el tablero entregan porcentajes válidos', async () => {
    const token = await ctx.login('municipio@fugacero.cl');
    const m = await ctx.api('GET', '/metricas/reparacion', { token });
    assert.ok(m.data.general.resueltas > 50);
    const pctMeta = m.data.general.pct_fugas_en_meta;
    assert.ok(pctMeta >= 0 && pctMeta <= 100);
    const tab = await ctx.api('GET', '/metricas/tablero', { token });
    const red = tab.data.resultado.agua.reduccion_pct;
    assert.ok(red > 0 && red < 100);
    assert.ok(tab.data.semanas.length >= 8);
    assert.ok(tab.data.validacion.pct_confirmadas > 0);
  });

  test('la vecina demo tiene un reporte por validar y avisos sin leer', async () => {
    const token = await ctx.login('vecina@fugacero.cl');
    const sector = await ctx.api('GET', '/incidencias/mi-sector', { token });
    assert.ok(sector.data.items.some((i) => i.estado === 'resuelta' && i.es_propia && !i.mis_validaciones.length));
    const n = await ctx.api('GET', '/notificaciones', { token });
    assert.ok(n.data.no_leidas >= 2);
  });
});
