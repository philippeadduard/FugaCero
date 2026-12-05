// Detalle de una incidencia: foto, datos, plazo, validaciones y línea de tiempo.
import { Phone, Users, ThumbsUp, ThumbsDown, Navigation } from 'lucide-react';
import { MAGNITUDES, TIPOS } from '../lib/etiquetas.js';
import { fechaHora, hace } from '../lib/formato.js';
import { enlaceRuta } from '../lib/geo.js';
import { LineaTiempo } from './Bloques.jsx';
import { EstadoChip, IconoTipo, Plazo, Prioridad } from './Ui.jsx';

export default function DetalleIncidencia({ inc, meta = 4, mostrarContacto = false, children }) {
  const cerrada = inc.estado === 'resuelta';
  return (
    <div className="filas">
      <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
        <IconoTipo tipo={inc.tipo} size={20} />
        <div style={{ display: 'grid', gap: '0.1rem' }}>
          <strong style={{ fontSize: 'var(--t-l)' }}>
            {TIPOS[inc.tipo]?.nombre}
            {inc.magnitud ? ` ${MAGNITUDES[inc.magnitud]?.nombre.toLowerCase()}` : ''}
          </strong>
          <span className="pequeno secundario">
            {inc.codigo}, {inc.sector_nombre}
          </span>
        </div>
      </div>

      <div className="acciones-fila" style={{ alignItems: 'center' }}>
        <EstadoChip estado={inc.estado} />
        {inc.abierta && <Prioridad valor={inc.prioridad_efectiva} sugerida={!inc.prioridad} />}
        {inc.cuadrilla_nombre && <span className="chip contorno">{inc.cuadrilla_nombre}</span>}
      </div>

      {inc.estado !== 'descartada' && <Plazo horas={inc.horas_transcurridas} meta={meta} cerrada={cerrada} />}

      {/* Las acciones del rol (asignar, cerrar, validar) van arriba, antes de la foto. */}
      {children}

      {inc.foto && (
        <a className="foto" href={inc.foto} target="_blank" rel="noreferrer" aria-label="Abrir la foto del reporte">
          <img src={inc.foto} alt={`Foto del reporte ${inc.codigo}`} />
        </a>
      )}

      <dl className="filas" style={{ gap: '0.5rem', margin: 0 }}>
        {inc.descripcion && (
          <div>
            <dt className="etiqueta">Descripción</dt>
            <dd style={{ margin: 0 }}>{inc.descripcion}</dd>
          </div>
        )}
        {inc.referencia && (
          <div>
            <dt className="etiqueta">Referencia</dt>
            <dd style={{ margin: 0 }}>{inc.referencia}</dd>
          </div>
        )}
        <div>
          <dt className="etiqueta">Reportada</dt>
          <dd style={{ margin: 0 }}>
            {fechaHora(inc.created_at)} ({hace(inc.created_at)})
            {inc.reportado_por_nombre ? `, por ${inc.reportado_por_nombre}` : ''}
          </dd>
        </div>
        {mostrarContacto && inc.reportado_por_telefono && (
          <div>
            <dt className="etiqueta">Contacto</dt>
            <dd style={{ margin: 0 }}>
              <a href={`tel:${inc.reportado_por_telefono.replace(/\s/g, '')}`}>
                <Phone size={14} style={{ verticalAlign: '-2px' }} /> {inc.reportado_por_telefono}
              </a>
            </dd>
          </div>
        )}
        {inc.motivos_prioridad?.length > 0 && inc.abierta && (
          <div>
            <dt className="etiqueta">Por qué esta prioridad</dt>
            <dd style={{ margin: 0 }}>{inc.motivos_prioridad.join('. ')}.</dd>
          </div>
        )}
        {inc.nota_cierre && (
          <div>
            <dt className="etiqueta">Nota de la cuadrilla</dt>
            <dd style={{ margin: 0 }}>{inc.nota_cierre}</dd>
          </div>
        )}
        {inc.motivo_descarte && (
          <div>
            <dt className="etiqueta">Motivo del descarte</dt>
            <dd style={{ margin: 0 }}>{inc.motivo_descarte}</dd>
          </div>
        )}
      </dl>

      {inc.foto_cierre && (
        <div className="filas" style={{ gap: '0.4rem' }}>
          <span className="etiqueta">Foto de la reparación</span>
          <a className="foto" href={inc.foto_cierre} target="_blank" rel="noreferrer">
            <img src={inc.foto_cierre} alt={`Foto de la reparación de ${inc.codigo}`} />
          </a>
        </div>
      )}

      <div className="acciones-fila pequeno" style={{ gap: '0.4rem 1rem' }} aria-label="Validación comunitaria">
        <span style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}>
          <Users size={16} aria-hidden="true" />
          {inc.confirmaciones} {inc.confirmaciones === 1 ? 'vecino confirmó' : 'vecinos confirmaron'} el reporte
        </span>
        {inc.estado === 'resuelta' && (
          <>
            <span style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}>
              <ThumbsUp size={16} aria-hidden="true" /> {inc.validaciones_ok} validan la reparación
            </span>
            {inc.validaciones_persiste > 0 && (
              <span className="chip riesgo">
                <ThumbsDown aria-hidden="true" /> {inc.validaciones_persiste} dicen que persiste
              </span>
            )}
          </>
        )}
      </div>

      <a className="pequeno" href={enlaceRuta(inc.lat, inc.lng)} target="_blank" rel="noreferrer">
        <Navigation size={14} style={{ verticalAlign: '-2px' }} /> Cómo llegar
      </a>

      {inc.eventos?.length > 0 && (
        <section className="filas" style={{ gap: '0.6rem' }}>
          <h3 style={{ fontSize: 'var(--t-m)' }}>Seguimiento</h3>
          <LineaTiempo eventos={inc.eventos} />
        </section>
      )}
    </div>
  );
}
