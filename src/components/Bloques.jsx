// Bloques de contenido: aviso, línea de tiempo, medidor y pasos del reporte.
import { useEffect, useState } from 'react';
import { Check, AlertTriangle } from 'lucide-react';
import { NIVELES_AVISO, TIPOS_AVISO } from '../lib/etiquetas.js';
import { diaHora, fechaHora, hace, hora } from '../lib/formato.js';

// HU2: aviso de corte o riesgo.
export function AvisoTarjeta({ aviso, acciones }) {
  const Icono = TIPOS_AVISO[aviso.tipo]?.icono || NIVELES_AVISO[aviso.nivel]?.icono;
  const futuro = new Date(aviso.inicio).getTime() > Date.now();
  let cuando;
  if (aviso.tipo === 'corte_programado' || futuro) {
    cuando = aviso.fin ? `${diaHora(aviso.inicio)} hasta las ${hora(aviso.fin)}` : `Desde ${diaHora(aviso.inicio)}`;
  } else {
    cuando = `Publicado ${hace(aviso.inicio)}`;
  }
  // Los avisos programados muestran cuándo ocurren; los demás, cuándo se publicaron.
  return (
    <article className={`aviso ${aviso.nivel}`}>
      <div className="aviso-icono" aria-hidden="true">
        {Icono && <Icono size={19} />}
      </div>
      <div>
        <h3>{aviso.titulo}</h3>
        <p>{aviso.mensaje}</p>
        <div className="meta">
          {aviso.sector_nombre ? `Sector ${aviso.sector_nombre}` : 'Toda la comunidad'}. {cuando}.
        </div>
        {acciones && (
          <div className="acciones-fila" style={{ marginTop: '0.6rem' }}>
            {acciones}
          </div>
        )}
      </div>
    </article>
  );
}

const NOMBRE_EVENTO = {
  creada: 'Reporte recibido',
  confirmada: 'Confirmado por un vecino',
  priorizada: 'Priorizada',
  asignada: 'Asignada a cuadrilla',
  reasignada: 'Reasignada',
  iniciada: 'Reparación iniciada',
  resuelta: 'Agua restablecida',
  validada: 'Reparación validada por la comunidad',
  persiste: 'Un vecino indica que persiste',
  reabierta: 'Reabierta',
  descartada: 'Descartada',
};

// Seguimiento de la incidencia (línea de tiempo).
export function LineaTiempo({ eventos }) {
  return (
    <ol className="linea-tiempo">
      {eventos.map((e, i) => {
        const alerta = ['persiste', 'reabierta', 'descartada'].includes(e.tipo);
        return (
          <li key={i}>
            <span className={`punto ${alerta ? 'alerta' : 'hecho'}`} aria-hidden="true">
              {alerta ? <AlertTriangle size={12} /> : <Check size={12} strokeWidth={3} />}
            </span>
            <div>
              <strong>{NOMBRE_EVENTO[e.tipo] || e.tipo}</strong>
              <span>
                {fechaHora(e.created_at)}
                {e.usuario_nombre ? `, ${e.usuario_nombre}` : ''}
              </span>
              {e.detalle && !['creada', 'asignada', 'iniciada', 'confirmada', 'validada'].includes(e.tipo) && (
                <span style={{ display: 'block' }}>{e.detalle}</span>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const PASOS = ['Recibido', 'Asignado', 'En reparación', 'Restablecido'];

// Avance del reporte visto por el vecino.
export function PasosReporte({ estado }) {
  const paso = { reportada: 1, asignada: 2, en_reparacion: 3, resuelta: 4 }[estado] || 0;
  return (
    <div style={{ display: 'grid', gap: '0.35rem' }} aria-label={`Avance: ${PASOS[paso - 1] || 'Descartado'}`}>
      <div className={`pasos ${paso === 4 ? 'listo' : ''}`}>
        {PASOS.map((p, i) => (
          <div key={p} className={i < paso ? 'hecho' : ''} />
        ))}
      </div>
      <div className="pasos-texto" aria-hidden="true">
        {PASOS.map((p, i) => (
          <span key={p} className={i === paso - 1 ? 'actual' : ''}>
            {p}
          </span>
        ))}
      </div>
    </div>
  );
}

// El registro de un medidor de agua: ruedas negras para los m³ y una roja para la décima.
export function Registro({ valor, enteros = 5 }) {
  const [mostrado, setMostrado] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setMostrado(valor || 0), 60);
    return () => clearTimeout(t);
  }, [valor]);
  const decimas = Math.round(Math.max(0, mostrado) * 10);
  const texto = String(decimas)
    .padStart(enteros + 1, '0')
    .slice(-(enteros + 1));
  const digitos = texto.split('').map(Number);
  return (
    <div className="registro" role="img" aria-label={`${String(valor ?? 0).replace('.', ',')} metros cúbicos`}>
      {digitos.map((d, i) => (
        <div key={i} className={`rueda ${i === digitos.length - 1 ? 'roja' : ''}`} aria-hidden="true">
          <div className="cinta" style={{ transform: `translateY(-${d * 10}%)` }}>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
              <span key={n}>{n}</span>
            ))}
          </div>
        </div>
      ))}
      <span className="registro-unidad" aria-hidden="true">
        m³
      </span>
    </div>
  );
}
