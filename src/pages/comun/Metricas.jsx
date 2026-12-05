// HU11: métricas de tiempo de reparación frente a la meta de atender las fugas en menos de 4 horas.
import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useConfig, useTitulo } from '../../lib/config.jsx';
import { TIPOS } from '../../lib/etiquetas.js';
import { horas, numero, pct } from '../../lib/formato.js';
import { useApi } from '../../lib/useApi.js';
import { GraficoColumnas, GraficoLinea } from '../../components/Grafico.jsx';
import { Cargando, ErrorCaja } from '../../components/Ui.jsx';

const PERIODOS = [
  { semanas: 4, nombre: '4 semanas' },
  { semanas: 8, nombre: '8 semanas' },
  { semanas: 12, nombre: '12 semanas' },
];

function inicioPeriodo(semanas) {
  const d = new Date();
  d.setDate(d.getDate() - 7 * (semanas - 1));
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function TablaGrupo({ titulo, filas, meta }) {
  return (
    <section className="panel">
      <div className="panel-cabeza">
        <h2>{titulo}</h2>
      </div>
      <div className="tabla-envoltura">
        <table className="tabla">
          <thead>
            <tr>
              <th>{titulo.replace('Por ', '').replace(/^\w/, (c) => c.toUpperCase())}</th>
              <th className="num">Resueltas</th>
              <th className="num">Mediana</th>
              <th className="num">Promedio</th>
              <th className="num">Fugas en {meta} h</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.id}>
                <td>
                  <strong>{f.nombre}</strong>
                </td>
                <td className="num">{f.resueltas}</td>
                <td className="num">{horas(f.mediana_total_h)}</td>
                <td className="num">{horas(f.promedio_total_h)}</td>
                <td className="num">
                  {f.pct_fugas_en_meta === null ? '—' : pct(Math.round(f.pct_fugas_en_meta))}
                  {f.fugas_resueltas ? <span className="mini secundario"> de {f.fugas_resueltas}</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function Metricas() {
  useTitulo('Tiempos de reparación');
  const { metas } = useConfig();
  const base = useLocation().pathname.startsWith('/municipio') ? '/municipio' : '/operador';
  const [semanas, setSemanas] = useState(8);
  const desde = useMemo(() => inicioPeriodo(semanas), [semanas]);
  const { datos, error, cargando, recargar } = useApi(`/metricas/reparacion?desde=${encodeURIComponent(desde)}`, {
    cadaSegundos: 120,
  });

  if (cargando && !datos) return <Cargando texto="Calculando tiempos…" />;
  if (!datos) return <ErrorCaja error={error} onReintentar={recargar} />;
  const g = datos.general;
  const meta = datos.meta_horas;

  return (
    <div className={`filas ${cargando ? 'atenuado' : ''}`} style={{ gap: '1.25rem' }}>
      <div className="filtros" style={{ justifyContent: 'space-between' }}>
        <p className="secundario" style={{ maxWidth: '70ch' }}>
          Tiempo de atención: desde que el vecino reporta hasta que la cuadrilla confirma el agua restablecida. Meta del proyecto:
          fugas atendidas en menos de {meta} horas.
        </p>
        <div className="segmentos" role="group" aria-label="Período">
          {PERIODOS.map((p) => (
            <button key={p.semanas} type="button" aria-pressed={semanas === p.semanas} onClick={() => setSemanas(p.semanas)}>
              {p.nombre}
            </button>
          ))}
        </div>
      </div>

      <div className="indicadores">
        <div className="indicador">
          <span className="valor">{g.pct_fugas_en_meta === null ? '—' : pct(Math.round(g.pct_fugas_en_meta))}</span>
          <span className="etiqueta">fugas atendidas en menos de {meta} h</span>
          <span className="detalle">
            {g.fugas_en_meta} de {g.fugas_resueltas} fugas resueltas
          </span>
        </div>
        <div className="indicador">
          <span className="valor">{horas(g.mediana_total_h)}</span>
          <span className="etiqueta">mediana de atención</span>
          <span className="detalle">Todas las incidencias. Promedio {horas(g.promedio_total_h)}</span>
        </div>
        <div className="indicador">
          <span className="valor">{horas(g.p90_total_h)}</span>
          <span className="etiqueta">plazo en que se atiende el 90 %</span>
          <span className="detalle">El 10 % restante son los casos más lentos</span>
        </div>
        <div className="indicador">
          <span className="valor">{horas(g.promedio_respuesta_h)}</span>
          <span className="etiqueta">promedio hasta asignar</span>
          <span className="detalle">En terreno: {horas(g.promedio_terreno_h)}</span>
        </div>
        <div className={`indicador ${datos.fuera_de_plazo.length ? 'alerta' : ''}`}>
          <span className="valor">{datos.fuera_de_plazo.length}</span>
          <span className="etiqueta">abiertas fuera de plazo ahora</span>
          <span className="detalle">
            {datos.fuera_de_plazo.length ? (
              <Link to={base === '/operador' ? '/operador' : '/municipio/zonas'}>Revisar</Link>
            ) : (
              'Todo dentro de la meta'
            )}
          </span>
        </div>
      </div>

      <div className="rejilla-2">
        <section className="panel panel-cuerpo">
          <GraficoLinea
            titulo="Mediana de atención por semana"
            subtitulo="Horas entre el reporte y el agua restablecida. Bajo la línea se cumple la meta."
            datos={datos.tendencia}
            x="etiqueta"
            y="mediana_total_h"
            nombre="Mediana (horas)"
            formato={(v) => horas(v)}
            meta={{ valor: meta, etiqueta: `Meta ${meta} h` }}
          />
        </section>
        <section className="panel panel-cuerpo">
          <GraficoColumnas
            titulo="Fugas por tiempo de atención"
            subtitulo={`Cuántas fugas se resolvieron en cada tramo de tiempo (${g.fugas_resueltas} en el período)`}
            datos={datos.distribucion}
            x="tramo"
            y="fugas"
            nombre="Fugas"
            colorDe={(d) => (d.dentro_meta ? '#2e7d46' : '#c42b2b')}
            leyenda={[
              { nombre: `Dentro de la meta de ${meta} h`, color: '#2e7d46' },
              { nombre: 'Fuera de la meta', color: '#c42b2b' },
            ]}
          />
        </section>
      </div>

      {datos.fuera_de_plazo.length > 0 && (
        <section className="panel">
          <div className="panel-cabeza">
            <h2>Abiertas fuera de plazo ahora</h2>
          </div>
          <div className="tabla-envoltura">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Tipo</th>
                  <th>Sector</th>
                  <th>Cuadrilla</th>
                  <th className="num">Abierta hace</th>
                </tr>
              </thead>
              <tbody>
                {datos.fuera_de_plazo.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <strong>{i.codigo}</strong>
                    </td>
                    <td>{TIPOS[i.tipo].nombre}</td>
                    <td>{i.sector_nombre}</td>
                    <td>{i.cuadrilla_nombre || 'Sin asignar'}</td>
                    <td className="num" style={{ color: 'var(--riesgo-texto)', fontWeight: 700 }}>
                      {horas(i.horas)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className="rejilla-2" style={{ alignItems: 'start' }}>
        <TablaGrupo titulo="Por cuadrilla" filas={datos.por_cuadrilla} meta={meta} />
        <TablaGrupo titulo="Por sector" filas={datos.por_sector} meta={meta} />
      </div>
      <div className="rejilla-2" style={{ alignItems: 'start' }}>
        <TablaGrupo titulo="Por tipo de problema" filas={datos.por_tipo} meta={meta} />
        <section className="panel">
          <div className="panel-cabeza">
            <h2>Las 5 atenciones más lentas</h2>
          </div>
          <div className="tabla-envoltura">
            <table className="tabla">
              <tbody>
                {datos.mas_lentas.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <strong>{i.codigo}</strong>
                      <br />
                      <span className="mini secundario">
                        {TIPOS[i.tipo].nombre}, {i.sector_nombre}, {i.cuadrilla_nombre}
                      </span>
                    </td>
                    <td className="num">{horas(i.horas)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="panel-cuerpo mini secundario">
            Revisa si son reportes nocturnos, zonas sin cuadrilla cercana o incidencias reabiertas. Período de {semanas} semanas;
            meta configurada: {numero(metas.horasAtencionFuga)} h.
          </p>
        </section>
      </div>
    </div>
  );
}
