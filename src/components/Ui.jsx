// Piezas pequeñas reutilizadas en toda la app.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, Inbox, X } from 'lucide-react';
import { CALIDAD, ESTADOS, NIVELES, PRIORIDADES, TIPOS } from '../lib/etiquetas.js';
import { horas as textoHoras } from '../lib/formato.js';

export function Cargando({ texto = 'Cargando…' }) {
  return (
    <div className="cargando" role="status">
      {texto}
    </div>
  );
}

export function Vacio({ icono: Icono = Inbox, titulo, children }) {
  return (
    <div className="vacio">
      <Icono size={32} aria-hidden="true" />
      <strong>{titulo}</strong>
      {children && <div className="pequeno">{children}</div>}
    </div>
  );
}

export function ErrorCaja({ error, onReintentar }) {
  if (!error) return null;
  return (
    <div className="error-form" role="alert">
      {error.message || String(error)}
      {onReintentar && (
        <>
          {' '}
          <button type="button" className="boton boton-fantasma" onClick={() => onReintentar()}>
            Reintentar
          </button>
        </>
      )}
    </div>
  );
}

export function IconoTipo({ tipo, size = 18 }) {
  const Icono = TIPOS[tipo]?.icono;
  return (
    <span className="icono-tipo" aria-hidden="true">
      {Icono && <Icono size={size} />}
    </span>
  );
}

export function EstadoChip({ estado }) {
  const e = ESTADOS[estado];
  if (!e) return null;
  const Icono = e.icono;
  const clase = estado === 'resuelta' ? 'ok' : estado === 'descartada' ? 'contorno' : estado === 'reportada' ? '' : 'agua';
  return (
    <span className={`chip ${clase}`}>
      <Icono aria-hidden="true" />
      {e.nombre}
    </span>
  );
}

export function CalidadChip({ estado, texto }) {
  const c = CALIDAD[estado] || CALIDAD.sin_datos;
  const Icono = c.icono;
  return (
    <span className={`chip ${c.clase}`}>
      <Icono aria-hidden="true" />
      {texto || c.nombre}
    </span>
  );
}

export function NivelChip({ nivel }) {
  const n = NIVELES[nivel] || NIVELES.normal;
  return <span className={`chip ${n.clase}`}>{n.nombre}</span>;
}

export function Prioridad({ valor, sugerida = false }) {
  if (!valor) return null;
  return (
    <span className={`prioridad ${valor}`}>
      Prioridad {PRIORIDADES[valor].nombre.toLowerCase()}
      {sugerida && (
        <span className="secundario" style={{ fontWeight: 500 }}>
          (sugerida)
        </span>
      )}
    </span>
  );
}

// Barra del plazo: tiempo transcurrido frente a la meta de atención (4 h por defecto).
export function Plazo({ horas, meta = 4, cerrada = false }) {
  if (horas === null || horas === undefined) return null;
  const fraccion = Math.min(1, horas / meta);
  const clase = horas > meta ? 'vencido' : horas > meta * 0.75 ? 'cerca' : '';
  return (
    <div className={`plazo ${clase}`}>
      <div className="plazo-barra" aria-hidden="true">
        <span style={{ width: `${Math.max(4, fraccion * 100)}%` }} />
      </div>
      <div className="plazo-texto">
        <span>
          {cerrada ? 'Atendida en ' : 'Abierta hace '}
          <strong>{textoHoras(horas)}</strong>
        </span>
        <span>{horas > meta ? `Fuera de la meta de ${meta} h` : `Meta: ${meta} h`}</span>
      </div>
    </div>
  );
}

export function Modal({ titulo, onCerrar, children }) {
  useEscape(onCerrar);
  return createPortal(
    <>
      <div className="velo" onClick={onCerrar} />
      <div className="modal" role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="cajon-cabeza">
          <h2 style={{ fontSize: 'var(--t-l)' }}>{titulo}</h2>
          <button type="button" className="boton boton-fantasma boton-icono" onClick={onCerrar} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>
        <div className="modal-cuerpo">{children}</div>
      </div>
    </>,
    document.body
  );
}

export function Cajon({ titulo, onCerrar, children, acciones }) {
  useEscape(onCerrar);
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return createPortal(
    <>
      <div className="velo" onClick={onCerrar} />
      <aside className="cajon" role="dialog" aria-modal="true" aria-label={titulo} tabIndex={-1} ref={ref}>
        <div className="cajon-cabeza">
          <h2 style={{ fontSize: 'var(--t-l)' }}>{titulo}</h2>
          <div className="acciones-fila">
            {acciones}
            <button type="button" className="boton boton-fantasma boton-icono" onClick={onCerrar} aria-label="Cerrar">
              <X size={20} />
            </button>
          </div>
        </div>
        <div className="cajon-cuerpo">{children}</div>
      </aside>
    </>,
    document.body
  );
}

function useEscape(fn) {
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && fn?.();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [fn]);
}

// ---------- Avisos breves (toasts) ----------
const ContextoToast = createContext(() => {});

export function ProveedorToast({ children }) {
  const [lista, setLista] = useState([]);
  const mostrar = useCallback((texto, tipo = 'ok') => {
    const id = Math.random().toString(36).slice(2);
    setLista((l) => [...l, { id, texto, tipo }]);
    setTimeout(() => setLista((l) => l.filter((t) => t.id !== id)), 4200);
  }, []);
  return (
    <ContextoToast.Provider value={mostrar}>
      {children}
      <div className="toasts" aria-live="polite">
        {lista.map((t) => (
          <div key={t.id} className={`toast ${t.tipo === 'error' ? 'error' : ''}`}>
            {t.tipo === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
            {t.texto}
          </div>
        ))}
      </div>
    </ContextoToast.Provider>
  );
}

export const useToast = () => useContext(ContextoToast);

// Ejecuta una acción mostrando un aviso de éxito o de error.
export function useAccion() {
  const toast = useToast();
  const [ocupado, setOcupado] = useState(false);
  const ejecutar = useCallback(
    async (fn, mensajeOk) => {
      setOcupado(true);
      try {
        const r = await fn();
        if (mensajeOk) toast(mensajeOk);
        return r;
      } catch (err) {
        toast(err.message || 'No se pudo completar la acción.', 'error');
        return undefined;
      } finally {
        setOcupado(false);
      }
    },
    [toast]
  );
  return [ejecutar, ocupado];
}
