// Seguimiento de los reportes del vecino, con la validación de la reparación (HU8).
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, ClipboardList } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useConfig, useTitulo } from '../../lib/config.jsx';
import { TIPOS } from '../../lib/etiquetas.js';
import { hace } from '../../lib/formato.js';
import { useApi } from '../../lib/useApi.js';
import { PasosReporte } from '../../components/Bloques.jsx';
import DetalleIncidencia from '../../components/DetalleIncidencia.jsx';
import { ValidarReparacion } from '../../components/ValidacionVecino.jsx';
import { Cajon, Cargando, EstadoChip, ErrorCaja, IconoTipo, Vacio } from '../../components/Ui.jsx';

export function useDetalle() {
  const [params, setParams] = useSearchParams();
  const id = params.get('incidencia');
  const [detalle, setDetalle] = useState(null);
  useEffect(() => {
    if (!id) {
      setDetalle(null);
      return;
    }
    api(`/incidencias/${id}`)
      .then(setDetalle)
      .catch(() => setDetalle(null));
  }, [id]);
  const abrir = (incId) => setParams((p) => ({ ...Object.fromEntries(p), incidencia: incId }));
  const cerrar = () =>
    setParams((p) => {
      const q = Object.fromEntries(p);
      delete q.incidencia;
      return q;
    });
  return { id, detalle, setDetalle, abrir, cerrar };
}

export default function MisReportes() {
  useTitulo('Mis reportes');
  const { metas } = useConfig();
  const { datos, error, cargando, recargar } = useApi('/incidencias/mias', { cadaSegundos: 45 });
  const { detalle, setDetalle, abrir, cerrar } = useDetalle();
  const items = datos?.items || [];

  return (
    <>
      <div className="titulo-pagina">
        <h1>Mis reportes</h1>
        <p>Sigue cada reporte desde que llega hasta que el agua vuelve.</p>
      </div>
      <ErrorCaja error={error} onReintentar={recargar} />
      {cargando && !datos ? (
        <Cargando />
      ) : items.length === 0 ? (
        <Vacio icono={ClipboardList} titulo="Aún no has reportado problemas">
          <Link to="/vecino/reportar" className="boton boton-primario" style={{ marginTop: '0.5rem' }}>
            Reportar un problema
          </Link>
        </Vacio>
      ) : (
        <div className="lista-fichas">
          {items.map((i) => (
            <button
              key={i.id}
              type="button"
              className={`ficha ${i.estado === 'resuelta' ? 'cerrada' : i.prioridad_efectiva}`}
              onClick={() => abrir(i.id)}
            >
              <div className="ficha-arriba">
                <span className="ficha-titulo">
                  <IconoTipo tipo={i.tipo} /> {TIPOS[i.tipo].nombre}
                </span>
                <ChevronRight size={20} aria-hidden="true" />
              </div>
              <span className="ficha-lugar">
                {i.codigo}, {i.sector_nombre}. Reportado {hace(i.created_at)}.
              </span>
              {i.estado === 'descartada' ? <EstadoChip estado="descartada" /> : <PasosReporte estado={i.estado} />}
              {i.estado === 'resuelta' &&
                i.validaciones_ok === 0 &&
                i.validaciones_persiste === 0 &&
                Date.now() - new Date(i.resuelta_at).getTime() < 14 * 86400000 && (
                  <span className="chip agua">Cuéntanos si se solucionó</span>
                )}
            </button>
          ))}
        </div>
      )}

      {detalle && (
        <Cajon titulo={`Reporte ${detalle.codigo}`} onCerrar={cerrar}>
          <DetalleIncidencia inc={detalle} meta={metas.horasAtencionFuga}>
            {detalle.estado === 'resuelta' && (
              <div className="panel panel-cuerpo">
                <ValidarReparacion
                  inc={detalle}
                  alValidar={(r) => {
                    setDetalle(r);
                    recargar({ silencioso: true });
                  }}
                />
              </div>
            )}
          </DetalleIncidencia>
        </Cajon>
      )}
    </>
  );
}
