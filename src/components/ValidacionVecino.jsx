// HU8: el vecino valida si la reparación funcionó o confirma un reporte de otra persona.
import { useState } from 'react';
import { ThumbsDown, ThumbsUp, Users } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAccion } from './Ui.jsx';

export function ValidarReparacion({ inc, alValidar }) {
  const [ejecutar, ocupado] = useAccion();
  const [comentando, setComentando] = useState(false);
  const [comentario, setComentario] = useState('');
  const mia = inc.mis_validaciones?.find((t) => t === 'confirma_solucion' || t === 'persiste_problema');

  async function enviar(tipo) {
    const r = await ejecutar(
      () => api(`/incidencias/${inc.id}/validar`, { method: 'POST', body: { tipo, comentario: comentario || undefined } }),
      tipo === 'confirma_solucion' ? 'Gracias por confirmar la reparación.' : 'Avisamos al operador que el problema sigue.'
    );
    if (r) {
      setComentando(false);
      alValidar?.(r);
    }
  }

  if (mia && !comentando) {
    return (
      <div className="acciones-fila" style={{ alignItems: 'center' }}>
        <span className={`chip ${mia === 'confirma_solucion' ? 'ok' : 'riesgo'}`}>
          {mia === 'confirma_solucion' ? <ThumbsUp aria-hidden="true" /> : <ThumbsDown aria-hidden="true" />}
          {mia === 'confirma_solucion' ? 'Confirmaste que se solucionó' : 'Indicaste que el problema sigue'}
        </span>
        <button type="button" className="boton boton-fantasma" onClick={() => setComentando(true)}>
          Cambiar respuesta
        </button>
      </div>
    );
  }

  return (
    <div className="filas" style={{ gap: '0.6rem' }}>
      <strong>¿Se solucionó el problema?</strong>
      <div className="acciones-fila">
        <button type="button" className="boton boton-exito" disabled={ocupado} onClick={() => enviar('confirma_solucion')}>
          <ThumbsUp size={18} /> Sí, se solucionó
        </button>
        <button
          type="button"
          className="boton boton-peligro"
          disabled={ocupado}
          onClick={() => (comentando ? enviar('persiste_problema') : setComentando(true))}
        >
          <ThumbsDown size={18} /> {comentando ? 'Enviar: sigue el problema' : 'No, sigue el problema'}
        </button>
      </div>
      {comentando && (
        <div className="campo">
          <label htmlFor={`com-${inc.id}`}>¿Qué sigue pasando? (opcional)</label>
          <textarea
            id={`com-${inc.id}`}
            className="entrada"
            maxLength={300}
            value={comentario}
            onChange={(e) => setComentario(e.target.value)}
            placeholder="Ej.: sigue saliendo agua, aunque menos"
          />
        </div>
      )}
    </div>
  );
}

export function ConfirmarReporte({ inc, alConfirmar }) {
  const [ejecutar, ocupado] = useAccion();
  if (inc.es_propia) return <span className="chip contorno">Tu reporte</span>;
  if (inc.mis_validaciones?.includes('confirma_reporte')) {
    return (
      <span className="chip ok">
        <Users aria-hidden="true" /> Lo confirmaste
      </span>
    );
  }
  return (
    <button
      type="button"
      className="boton"
      disabled={ocupado}
      onClick={async () => {
        const r = await ejecutar(
          () => api(`/incidencias/${inc.id}/validar`, { method: 'POST', body: { tipo: 'confirma_reporte' } }),
          'Gracias. Tu confirmación ayuda a priorizar.'
        );
        if (r) alConfirmar?.(r);
      }}
    >
      <Users size={18} /> Yo también lo veo
    </button>
  );
}
