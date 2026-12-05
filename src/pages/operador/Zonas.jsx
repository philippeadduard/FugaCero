// HU7: asignación por zona crítica. Ranking de sectores según incidencias abiertas, plazos,
// calidad del agua y cortes, con la cuadrilla sugerida para despachar todo lo pendiente de una vez.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Truck } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useConfig, useTitulo } from '../../lib/config.jsx';
import { NIVELES } from '../../lib/etiquetas.js';
import { numero } from '../../lib/formato.js';
import { useApi } from '../../lib/useApi.js';
import { AjustarA, CapaSectores, MapaBase, MarcadorIncidencia } from '../../components/Mapa.jsx';
import { CalidadChip, Cargando, ErrorCaja, NivelChip, useAccion } from '../../components/Ui.jsx';

function Despacho({ zona, cuadrillas, alTerminar }) {
  const [cuadrilla, setCuadrilla] = useState(zona.cuadrilla_sugerida?.id || '');
  const [ejecutar, ocupado] = useAccion();
  if (!zona.sin_asignar) return <span className="pequeno secundario">Sin reportes pendientes de asignar.</span>;
  return (
    <div className="acciones-fila" style={{ alignItems: 'end' }}>
      <div className="campo" style={{ flex: '1 1 200px' }}>
        <label htmlFor={`c-${zona.id}`}>
          {zona.sin_asignar === 1 ? 'Asignar el reporte pendiente a' : `Asignar los ${zona.sin_asignar} reportes pendientes a`}
        </label>
        <select id={`c-${zona.id}`} className="entrada" value={cuadrilla} onChange={(e) => setCuadrilla(Number(e.target.value))}>
          {cuadrillas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre} ({c.activas} activos){zona.cuadrilla_sugerida?.id === c.id ? ', sugerida' : ''}
            </option>
          ))}
        </select>
      </div>
      <button
        type="button"
        className="boton boton-primario"
        disabled={ocupado || !cuadrilla}
        onClick={async () => {
          const r = await ejecutar(
            () => api('/incidencias/asignar-zona', { method: 'POST', body: { sector_id: zona.id, cuadrilla_id: cuadrilla } }),
            `Asignadas a la cuadrilla. Ya recibió el aviso.`
          );
          if (r) alTerminar();
        }}
      >
        <Truck size={18} /> Despachar
      </button>
    </div>
  );
}

export default function Zonas({ soloLectura = false }) {
  useTitulo('Zonas críticas');
  const { comunidad } = useConfig();
  const { datos, error, cargando, recargar } = useApi('/sectores/criticidad', { cadaSegundos: 30 });
  const zonas = datos?.items || [];
  const incidencias = zonas.flatMap((z) => z.incidencias);

  return (
    <>
      <p className="secundario" style={{ maxWidth: '75ch' }}>
        Cada sector suma puntos por sus incidencias abiertas (alta 3, media 2, baja 1), por las que superan el plazo, por la
        calidad del agua en riesgo y por los cortes en curso. Las zonas con más puntos se atienden primero.
      </p>
      <ErrorCaja error={error} onReintentar={recargar} />
      {cargando && !datos ? (
        <Cargando />
      ) : (
        <div className="rejilla-2" style={{ alignItems: 'start' }}>
          <div className="filas" style={{ gap: '0.75rem' }}>
            {zonas.map((z, i) => (
              <article key={z.id} className="panel">
                <div className="panel-cabeza">
                  <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                    <span
                      className="num"
                      style={{ fontWeight: 800, fontSize: 'var(--t-l)', color: 'var(--tinta-3)', minWidth: '1.5ch' }}
                    >
                      {i + 1}
                    </span>
                    <div>
                      <h3 style={{ fontSize: 'var(--t-l)' }}>{z.nombre}</h3>
                      <span className="pequeno secundario">{numero(z.poblacion, 0)} habitantes</span>
                    </div>
                  </div>
                  <div style={{ display: 'grid', justifyItems: 'end', gap: '0.25rem' }}>
                    <NivelChip nivel={z.nivel} />
                    <span className="mini secundario">{z.puntaje} puntos</span>
                  </div>
                </div>
                <div className="panel-cuerpo filas" style={{ gap: '0.75rem' }}>
                  {z.motivos.length ? (
                    <ul className="lista-simple pequeno">
                      {z.motivos.map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="pequeno secundario">Sin incidencias abiertas ni alertas.</p>
                  )}
                  <div className="acciones-fila" style={{ alignItems: 'center' }}>
                    <CalidadChip
                      estado={z.calidad}
                      texto={`Calidad: ${{ ok: 'dentro de norma', precaucion: 'precaución', riesgo: 'riesgo', sin_datos: 'sin datos' }[z.calidad]}`}
                    />
                    {z.cortes_en_curso > 0 && <span className="chip riesgo">Corte en curso</span>}
                  </div>
                  {!soloLectura && (
                    <Despacho zona={z} cuadrillas={datos.cuadrillas} alTerminar={() => recargar({ silencioso: true })} />
                  )}
                  {!soloLectura && z.abiertas > 0 && (
                    <Link to={`/operador?sector=${z.id}`} className="pequeno">
                      Ver sus incidencias en el panel
                    </Link>
                  )}
                </div>
              </article>
            ))}
          </div>
          <div className="filas" style={{ position: 'sticky', top: 84, gap: '0.5rem' }}>
            <div style={{ height: 460 }}>
              <MapaBase centro={comunidad.centro} etiqueta="Mapa de criticidad por sector">
                <AjustarA poligonos={zonas.map((z) => z.poligono)} relleno={20} />
                <CapaSectores sectores={zonas} colorearPor="nivel" />
                {incidencias.map((inc) => (
                  <MarcadorIncidencia key={inc.id} inc={inc} />
                ))}
              </MapaBase>
            </div>
            <div className="leyenda-mapa">
              {Object.entries(NIVELES).map(([k, n]) => (
                <span key={k}>
                  <i
                    style={{
                      background: {
                        normal: '#c9d5db',
                        moderado: 'var(--nivel-1)',
                        alto: 'var(--nivel-2)',
                        critico: 'var(--nivel-3)',
                      }[k],
                      borderRadius: 3,
                    }}
                  />
                  {n.nombre}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
