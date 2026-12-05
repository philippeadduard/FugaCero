// HU8: validación comunitaria. Los vecinos confirman los reportes de su sector
// y validan las reparaciones de los últimos 14 días.
import { useMemo } from 'react';
import { CheckCircle2, Users } from 'lucide-react';
import { useSesion } from '../../lib/auth.jsx';
import { useConfig, useTitulo } from '../../lib/config.jsx';
import { TIPOS } from '../../lib/etiquetas.js';
import { hace } from '../../lib/formato.js';
import { useApi } from '../../lib/useApi.js';
import DetalleIncidencia from '../../components/DetalleIncidencia.jsx';
import { AjustarA, CapaSectores, LeyendaPrioridad, MapaBase, MarcadorIncidencia } from '../../components/Mapa.jsx';
import { ConfirmarReporte, ValidarReparacion } from '../../components/ValidacionVecino.jsx';
import { Cajon, Cargando, EstadoChip, ErrorCaja, IconoTipo, Vacio } from '../../components/Ui.jsx';
import { useDetalle } from './MisReportes.jsx';

export default function MiSector() {
  useTitulo('Mi sector');
  const { usuario } = useSesion();
  const { comunidad, metas } = useConfig();
  const { datos, error, cargando, recargar } = useApi('/incidencias/mi-sector', { cadaSegundos: 45 });
  const { datos: sectores } = useApi('/sectores');
  const { detalle, setDetalle, abrir, cerrar } = useDetalle();
  const items = datos?.items || [];
  const abiertas = items.filter((i) => i.abierta);
  const resueltas = items.filter((i) => i.estado === 'resuelta');
  const miSector = useMemo(() => sectores?.items.filter((s) => s.id === usuario?.sector_id) || [], [sectores, usuario]);

  const actualizar = (r) => {
    recargar({ silencioso: true });
    if (detalle?.id === r.id) setDetalle(r);
  };

  return (
    <>
      <div className="titulo-pagina">
        <h1>Sector {usuario?.sector_nombre}</h1>
        <p>
          Confirma lo que también ves y cuéntanos si las reparaciones funcionaron. Así la información es confiable para todos.
        </p>
      </div>
      <ErrorCaja error={error} onReintentar={recargar} />
      {miSector.length > 0 && (
        <div className="filas" style={{ gap: '0.5rem' }}>
          <div style={{ height: 240 }}>
            <MapaBase centro={comunidad.centro} etiqueta={`Mapa del sector ${usuario?.sector_nombre}`}>
              <AjustarA poligonos={miSector.map((s) => s.poligono)} relleno={16} />
              <CapaSectores sectores={miSector.map((s) => ({ ...s, calidad: 'sin_datos' }))} mostrarNombre={false} />
              {items.map((i) => (
                <MarcadorIncidencia key={i.id} inc={i} onClick={() => abrir(i.id)} />
              ))}
            </MapaBase>
          </div>
          <LeyendaPrioridad />
        </div>
      )}
      {cargando && !datos ? (
        <Cargando />
      ) : (
        <>
          <section className="seccion">
            <div className="seccion-cabeza">
              <h2>Problemas en atención</h2>
              <p>{abiertas.length === 1 ? '1 abierto' : `${abiertas.length} abiertos`}</p>
            </div>
            {abiertas.length === 0 ? (
              <p className="pequeno secundario">No hay problemas abiertos en tu sector.</p>
            ) : (
              abiertas.map((i) => (
                <article key={i.id} className={`ficha ${i.prioridad_efectiva}`} style={{ cursor: 'default' }}>
                  <div className="ficha-arriba">
                    <span className="ficha-titulo">
                      <IconoTipo tipo={i.tipo} /> {TIPOS[i.tipo].nombre}
                    </span>
                    <EstadoChip estado={i.estado} />
                  </div>
                  <span className="ficha-lugar">
                    {i.referencia || 'Sin referencia'}. Reportado {hace(i.created_at)}.
                  </span>
                  <span className="ficha-pie">
                    <Users size={14} aria-hidden="true" /> {i.confirmaciones}{' '}
                    {i.confirmaciones === 1 ? 'vecino lo confirmó' : 'vecinos lo confirmaron'}
                  </span>
                  <div className="acciones-fila">
                    <ConfirmarReporte inc={i} alConfirmar={actualizar} />
                    <button type="button" className="boton boton-fantasma" onClick={() => abrir(i.id)}>
                      Ver detalle
                    </button>
                  </div>
                </article>
              ))
            )}
          </section>

          <section className="seccion">
            <div className="seccion-cabeza">
              <h2>Reparaciones recientes</h2>
              <p>Últimos 14 días</p>
            </div>
            {resueltas.length === 0 ? (
              <Vacio icono={CheckCircle2} titulo="No hay reparaciones por validar" />
            ) : (
              resueltas.map((i) => (
                <article key={i.id} className="ficha cerrada" style={{ cursor: 'default' }}>
                  <div className="ficha-arriba">
                    <span className="ficha-titulo">
                      <IconoTipo tipo={i.tipo} /> {TIPOS[i.tipo].nombre}
                    </span>
                    <EstadoChip estado="resuelta" />
                  </div>
                  <span className="ficha-lugar">
                    {i.referencia || 'Sin referencia'}. Agua restablecida {hace(i.resuelta_at)}
                    {i.es_propia ? '. Tú lo reportaste.' : '.'}
                  </span>
                  <ValidarReparacion inc={i} alValidar={actualizar} />
                </article>
              ))
            )}
          </section>
        </>
      )}

      {detalle && (
        <Cajon titulo={`Reporte ${detalle.codigo}`} onCerrar={cerrar}>
          <DetalleIncidencia inc={detalle} meta={metas.horasAtencionFuga}>
            <div className="panel panel-cuerpo">
              {detalle.estado === 'resuelta' ? (
                <ValidarReparacion inc={detalle} alValidar={actualizar} />
              ) : detalle.abierta ? (
                <ConfirmarReporte inc={detalle} alConfirmar={actualizar} />
              ) : null}
            </div>
          </DetalleIncidencia>
        </Cajon>
      )}
    </>
  );
}
