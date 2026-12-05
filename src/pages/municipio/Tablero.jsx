// HU12: tablero municipal de agua limpia. Se organiza con la cadena de valor del informe:
// entrega (lo que la app hace), resultado (el cambio medible) e impacto (el efecto en la comunidad).
import { useMemo, useState } from 'react';
import { api } from '../../lib/api.js';
import { useConfig, useTitulo } from '../../lib/config.jsx';
import { horas, numero, pct } from '../../lib/formato.js';
import { useApi } from '../../lib/useApi.js';
import { Registro } from '../../components/Bloques.jsx';
import { GraficoBarras, GraficoLinea } from '../../components/Grafico.jsx';
import { AjustarA, CapaSectores, MapaBase } from '../../components/Mapa.jsx';
import { CalidadChip, Cargando, ErrorCaja, NivelChip, useAccion } from '../../components/Ui.jsx';

const PERIODOS = [
  { semanas: 4, nombre: '4 semanas' },
  { semanas: 8, nombre: '8 semanas' },
  { semanas: 12, nombre: '12 semanas' },
];

function inicioPeriodo(semanas) {
  const d = new Date();
  d.setDate(d.getDate() - 7 * (semanas - 1));
  const dia = (d.getDay() + 6) % 7; // lunes = 0
  d.setDate(d.getDate() - dia);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function Metas({ metas, alGuardar }) {
  const [m, setM] = useState({
    horasAtencionFuga: metas.horasAtencionFuga,
    reduccionAguaPerdidaPct: metas.reduccionAguaPerdidaPct,
    horasLineaBase: metas.horasLineaBase,
    pequena: metas.caudalLitrosMinuto?.pequena,
    mediana: metas.caudalLitrosMinuto?.mediana,
    grande: metas.caudalLitrosMinuto?.grande,
  });
  const [ejecutar, ocupado] = useAccion();
  const campo = (k, etiqueta, ayuda) => (
    <div className="campo">
      <label htmlFor={k}>{etiqueta}</label>
      <input
        id={k}
        type="number"
        step="0.5"
        min="0"
        className="entrada"
        value={m[k]}
        onChange={(e) => setM({ ...m, [k]: e.target.value })}
      />
      {ayuda && <span className="ayuda">{ayuda}</span>}
    </div>
  );
  return (
    <form
      className="filas"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await ejecutar(
          () =>
            api('/config/metas', {
              method: 'PATCH',
              body: {
                horasAtencionFuga: Number(m.horasAtencionFuga),
                reduccionAguaPerdidaPct: Number(m.reduccionAguaPerdidaPct),
                horasLineaBase: Number(m.horasLineaBase),
                caudalLitrosMinuto: { pequena: Number(m.pequena), mediana: Number(m.mediana), grande: Number(m.grande) },
              },
            }),
          'Metas actualizadas.'
        );
        if (r) alGuardar();
      }}
    >
      <div className="rejilla-3">
        {campo('horasAtencionFuga', 'Meta de atención de fugas (horas)')}
        {campo('reduccionAguaPerdidaPct', 'Meta de reducción de agua perdida (%)')}
        {campo('horasLineaBase', 'Línea base: horas que duraba una fuga antes', 'Reemplázala con el dato real del piloto.')}
        {campo('pequena', 'Caudal fuga pequeña (L/min)')}
        {campo('mediana', 'Caudal fuga mediana (L/min)')}
        {campo('grande', 'Caudal fuga grande (L/min)')}
      </div>
      <button type="submit" className="boton" disabled={ocupado} style={{ width: 'fit-content' }}>
        Guardar metas
      </button>
    </form>
  );
}

export default function Tablero() {
  useTitulo('Tablero de agua limpia');
  const { comunidad, recargar: recargarConfig } = useConfig();
  const [semanas, setSemanas] = useState(8);
  const desde = useMemo(() => inicioPeriodo(semanas), [semanas]);
  const { datos, error, cargando, recargar } = useApi(`/metricas/tablero?desde=${encodeURIComponent(desde)}`, {
    cadaSegundos: 120,
  });

  if (cargando && !datos) return <Cargando texto="Calculando indicadores…" />;
  if (!datos) return <ErrorCaja error={error} onReintentar={recargar} />;

  const { metas, entrega, resultado, impacto, validacion, semanas: serie } = datos;
  const pctMeta = resultado.pct_fugas_en_meta;
  const reduccion = resultado.agua.reduccion_pct;
  const cumpleReduccion = reduccion !== null && reduccion >= metas.reduccionAguaPerdidaPct;
  const filas = serie.map((s) => ({ ...s, mediana: s.mediana_total_h, reduccion: s.reduccion_pct }));

  return (
    <div className={`filas ${cargando ? 'atenuado' : ''}`} style={{ gap: '1.5rem' }}>
      <div className="filtros" style={{ justifyContent: 'space-between' }}>
        <p className="secundario" style={{ maxWidth: '70ch' }}>
          {comunidad.nombre}: {numero(impacto.poblacion_total, 0)} habitantes en {datos.por_sector.length} sectores. El valor se
          mide por el cambio en la comunidad, no por la cantidad de funciones.
        </p>
        <div className="segmentos" role="group" aria-label="Período">
          {PERIODOS.map((p) => (
            <button key={p.semanas} type="button" aria-pressed={semanas === p.semanas} onClick={() => setSemanas(p.semanas)}>
              {p.nombre}
            </button>
          ))}
        </div>
      </div>

      <div className="cadena">
        <section className="eslabon" aria-labelledby="t-entrega">
          <header>
            <h2 id="t-entrega">Entrega</h2>
            <p>Lo que la aplicación está haciendo</p>
          </header>
          <div>
            <div className="fila-dato">
              <span>Vecinos registrados</span>
              <strong>{numero(entrega.vecinos_registrados, 0)}</strong>
            </div>
            <div className="fila-dato">
              <span>Reportes recibidos</span>
              <strong>{numero(entrega.reportes_recibidos, 0)}</strong>
            </div>
            <div className="fila-dato">
              <span>Mediciones de calidad</span>
              <strong>{numero(entrega.mediciones_registradas, 0)}</strong>
            </div>
            <div className="fila-dato">
              <span>Incidencias abiertas ahora</span>
              <strong>{entrega.abiertas_ahora}</strong>
            </div>
            <div className="fila-dato">
              <span>Reparaciones validadas por vecinos</span>
              <strong>{validacion.pct_confirmadas === null ? '—' : pct(validacion.pct_confirmadas)}</strong>
            </div>
          </div>
          <p className="mini secundario">
            {validacion.con_validacion} de {validacion.reparaciones} reparaciones recibieron la opinión de algún vecino.
          </p>
        </section>

        <section className="eslabon" aria-labelledby="t-resultado">
          <header>
            <h2 id="t-resultado">Resultado</h2>
            <p>El cambio medible frente a las metas del proyecto</p>
          </header>
          <div className="cifra-meta">
            <span className="grande">{pctMeta === null ? '—' : pct(Math.round(pctMeta))}</span>
            <span className="contexto">
              de las fugas se atendió en menos de {metas.horasAtencionFuga} h ({resultado.fugas_resueltas} fugas; mediana{' '}
              {horas(resultado.mediana_total_h)})
            </span>
            <div className="meta-barra" aria-hidden="true">
              <span className="relleno" style={{ width: `${Math.min(100, pctMeta || 0)}%` }} />
            </div>
          </div>
          <div className="medidor">
            <div className="medidor-titulo">
              <h2>Agua perdida por fugas</h2>
              <p>Estimación del período</p>
            </div>
            <Registro valor={resultado.agua.m3_perdidos} />
            <div className="medidor-pie">
              <span>
                Sin FugaCero habrían sido <strong>{numero(resultado.agua.m3_linea_base)} m³</strong>
              </span>
              <span>
                Reducción <strong>{reduccion === null ? '—' : pct(reduccion)}</strong> (meta {metas.reduccionAguaPerdidaPct} %)
                {reduccion !== null && (cumpleReduccion ? ', cumplida' : ', aún no se cumple')}
              </span>
            </div>
          </div>
          <p className="mini secundario">
            Caudal referencial por magnitud de fuga multiplicado por el tiempo entre el reporte y el agua restablecida. La línea
            base supone que una fuga duraba {metas.horasLineaBase} h antes de la app.
          </p>
        </section>

        <section className="eslabon" aria-labelledby="t-impacto">
          <header>
            <h2 id="t-impacto">Impacto</h2>
            <p>Salud pública y acceso al agua segura</p>
          </header>
          <div className="cifra-meta">
            <span className="grande">
              {impacto.pct_calidad_dentro_norma === null ? '—' : pct(impacto.pct_calidad_dentro_norma)}
            </span>
            <span className="contexto">de las mediciones de turbidez y cloro dentro de norma</span>
          </div>
          <div>
            <div className="fila-dato">
              <span>Personas afectadas ahora por cortes o riesgo</span>
              <strong>{numero(impacto.poblacion_afectada, 0)}</strong>
            </div>
            <div className="fila-dato">
              <span>Puntos con agua segura</span>
              <strong>
                {impacto.puntos_seguros} de {impacto.puntos_totales}
              </strong>
            </div>
            <div className="fila-dato">
              <span>Alertas de calidad activas</span>
              <strong>{impacto.alertas_calidad_activas}</strong>
            </div>
            <div className="fila-dato">
              <span>Cortes en curso</span>
              <strong>{impacto.cortes_en_curso}</strong>
            </div>
            <div className="fila-dato">
              <span>Cortes programados</span>
              <strong>{impacto.cortes_programados}</strong>
            </div>
          </div>
          {impacto.sectores_afectados.length > 0 && (
            <p className="mini secundario">Sectores afectados ahora: {impacto.sectores_afectados.join(', ')}.</p>
          )}
        </section>
      </div>

      <div className="rejilla-2">
        <section className="panel panel-cuerpo">
          <GraficoLinea
            titulo="Horas para atender una fuga, por semana"
            subtitulo="Mediana entre el reporte y el agua restablecida. Bajo la línea se cumple la meta."
            datos={filas}
            x="etiqueta"
            y="mediana"
            nombre="Mediana (horas)"
            formato={(v) => horas(v)}
            meta={{ valor: metas.horasAtencionFuga, etiqueta: `Meta ${metas.horasAtencionFuga} h` }}
          />
        </section>
        <section className="panel panel-cuerpo">
          <GraficoLinea
            titulo="Reducción del agua perdida, por semana"
            subtitulo="Frente a la línea base. Sobre la línea se cumple la meta."
            datos={filas}
            x="etiqueta"
            y="reduccion"
            nombre="Reducción (%)"
            formato={(v) => pct(v)}
            meta={{ valor: metas.reduccionAguaPerdidaPct, etiqueta: `Meta ${metas.reduccionAguaPerdidaPct} %` }}
            dominio={[0, 100]}
          />
        </section>
      </div>

      <section className="panel">
        <div className="panel-cabeza">
          <h2>Sectores</h2>
          <span className="pequeno secundario">Nivel según incidencias abiertas, plazos, calidad y cortes</span>
        </div>
        <div className="rejilla-sectores">
          <div className="filas" style={{ gap: '0.5rem' }}>
            <div style={{ height: 340 }}>
              <MapaBase centro={comunidad.centro} etiqueta="Mapa de sectores por nivel de criticidad">
                <AjustarA poligonos={datos.por_sector.map((s) => s.poligono)} relleno={12} />
                <CapaSectores sectores={datos.por_sector} colorearPor="nivel" />
              </MapaBase>
            </div>
            <div className="leyenda-mapa">
              <span>
                <i style={{ background: '#c9d5db', borderRadius: 3 }} /> Normal
              </span>
              <span>
                <i style={{ background: 'var(--nivel-1)', borderRadius: 3 }} /> Moderado
              </span>
              <span>
                <i style={{ background: 'var(--nivel-2)', borderRadius: 3 }} /> Alto
              </span>
              <span>
                <i style={{ background: 'var(--nivel-3)', borderRadius: 3 }} /> Crítico
              </span>
            </div>
          </div>
          <div className="tabla-envoltura">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Sector</th>
                  <th className="num">Reportes</th>
                  <th className="num">Por 1.000 hab.</th>
                  <th className="num">Mediana</th>
                  <th>Calidad</th>
                  <th>Nivel</th>
                </tr>
              </thead>
              <tbody>
                {[...datos.por_sector]
                  .sort((a, b) => (b.por_mil_habitantes || 0) - (a.por_mil_habitantes || 0))
                  .map((s) => (
                    <tr key={s.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <strong>{s.nombre}</strong>
                        <br />
                        <span className="mini secundario">{numero(s.poblacion, 0)} hab.</span>
                      </td>
                      <td className="num">{s.incidencias}</td>
                      <td className="num">{numero(s.por_mil_habitantes)}</td>
                      <td className="num" style={{ whiteSpace: 'nowrap' }}>
                        {horas(s.mediana_total_h)}
                      </td>
                      <td>
                        <CalidadChip estado={s.calidad} texto={s.calidad === 'ok' ? 'En norma' : undefined} />
                      </td>
                      <td>
                        <NivelChip nivel={s.nivel} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="panel panel-cuerpo" style={{ maxWidth: 860 }}>
        <GraficoBarras
          titulo="Reportes por tipo"
          subtitulo={`Período de ${semanas} semanas`}
          datos={datos.por_tipo}
          x="nombre"
          y="cantidad"
          nombre="Reportes"
        />
      </section>

      <details className="panel">
        <summary className="panel-cuerpo" style={{ cursor: 'pointer', fontWeight: 700 }}>
          Metas y supuestos del cálculo
        </summary>
        <div className="panel-cuerpo" style={{ paddingTop: 0 }}>
          <Metas
            metas={metas}
            alGuardar={() => {
              recargar();
              recargarConfig();
            }}
          />
        </div>
      </details>
    </div>
  );
}
