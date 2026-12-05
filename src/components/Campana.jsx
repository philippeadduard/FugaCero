// Campana de notificaciones (HU2). Consulta cada 30 s y, si la persona lo permite,
// muestra también una notificación del navegador cuando llega un aviso nuevo.
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, BellRing } from 'lucide-react';
import { api } from '../lib/api.js';
import { hace } from '../lib/formato.js';
import { useApi } from '../lib/useApi.js';

const puedeNotificar = () => typeof window !== 'undefined' && 'Notification' in window;

export default function Campana() {
  const { datos, recargar } = useApi('/notificaciones', { cadaSegundos: 30 });
  const [abierta, setAbierta] = useState(false);
  const [permiso, setPermiso] = useState(puedeNotificar() ? Notification.permission : 'unsupported');
  const vistas = useRef(null);
  const caja = useRef(null);
  const navegar = useNavigate();
  const items = datos?.items || [];
  const noLeidas = datos?.no_leidas || 0;

  // Notificación del navegador para avisos nuevos (solo los que llegan con la app abierta).
  useEffect(() => {
    if (!datos) return;
    const ids = new Set(items.map((n) => n.id));
    if (vistas.current && permiso === 'granted') {
      const nuevas = items.filter((n) => !n.leida && !vistas.current.has(n.id));
      for (const n of nuevas.slice(0, 3)) {
        try {
          const notif = new Notification(n.titulo, { body: n.mensaje || '', tag: `fugacero-${n.id}`, icon: '/favicon.svg' });
          notif.onclick = () => {
            window.focus();
            if (n.enlace) navegar(n.enlace);
          };
        } catch {
          /* algunos navegadores solo permiten notificaciones desde un service worker */
        }
      }
    }
    vistas.current = ids;
  }, [datos]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!abierta) return undefined;
    const fuera = (e) => !caja.current?.contains(e.target) && setAbierta(false);
    document.addEventListener('mousedown', fuera);
    return () => document.removeEventListener('mousedown', fuera);
  }, [abierta]);

  async function marcarTodas() {
    await api('/notificaciones/leer', { method: 'POST', body: { todas: true } });
    recargar({ silencioso: true });
  }

  async function abrir(n) {
    setAbierta(false);
    if (!n.leida) {
      api('/notificaciones/leer', { method: 'POST', body: { ids: [n.id] } }).then(() => recargar({ silencioso: true }));
    }
  }

  async function activarNavegador() {
    if (!puedeNotificar()) return;
    const r = await Notification.requestPermission();
    setPermiso(r);
  }

  return (
    <div className="campana" ref={caja} style={{ position: 'relative' }}>
      <button
        type="button"
        className="boton boton-fantasma boton-icono"
        aria-label={noLeidas ? `Notificaciones, ${noLeidas} sin leer` : 'Notificaciones'}
        aria-expanded={abierta}
        onClick={() => setAbierta((v) => !v)}
        style={{ position: 'relative' }}
      >
        {noLeidas ? <BellRing size={22} /> : <Bell size={22} />}
        {noLeidas > 0 && <span className="burbuja">{noLeidas > 9 ? '9+' : noLeidas}</span>}
      </button>
      {abierta && (
        <div className="menu-flotante" role="dialog" aria-label="Notificaciones">
          <div className="panel-cabeza">
            <h3>Notificaciones</h3>
            {noLeidas > 0 && (
              <button type="button" className="boton boton-fantasma" onClick={marcarTodas}>
                Marcar como leídas
              </button>
            )}
          </div>
          {permiso === 'default' && (
            <div className="panel-cuerpo" style={{ borderBottom: '1px solid var(--linea-suave)' }}>
              <p className="pequeno secundario">Recibe los avisos de corte y riesgo aunque estés en otra pestaña.</p>
              <button type="button" className="boton boton-primario" style={{ marginTop: '0.5rem' }} onClick={activarNavegador}>
                Activar avisos en este dispositivo
              </button>
            </div>
          )}
          {items.length === 0 && <p className="panel-cuerpo secundario pequeno">No tienes notificaciones.</p>}
          {items.map((n) =>
            n.enlace ? (
              <Link key={n.id} to={n.enlace} className={`notif ${n.leida ? '' : `nueva ${n.nivel}`}`} onClick={() => abrir(n)}>
                <strong>{n.titulo}</strong>
                {n.mensaje && <span>{n.mensaje}</span>}
                <span>{hace(n.created_at)}</span>
              </Link>
            ) : (
              <button
                type="button"
                key={n.id}
                className={`notif ${n.leida ? '' : `nueva ${n.nivel}`}`}
                style={{ border: 0, width: '100%', textAlign: 'left', background: 'transparent' }}
                onClick={() => abrir(n)}
              >
                <strong>{n.titulo}</strong>
                {n.mensaje && <span>{n.mensaje}</span>}
                <span>{hace(n.created_at)}</span>
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}
