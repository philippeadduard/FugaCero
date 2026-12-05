// HU10 (equipo): revisar el resumen semanal y publicarlo a toda la comunidad.
// También se publica solo los lunes a las 08:00 si el servidor está encendido.
import { useState } from 'react';
import { Send } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useSesion } from '../../lib/auth.jsx';
import { useTitulo } from '../../lib/config.jsx';
import { fechaHora, fechaInput } from '../../lib/formato.js';
import { useApi } from '../../lib/useApi.js';
import { TarjetaResumen } from '../../components/ResumenSemanal.jsx';
import { Cargando, ErrorCaja, useAccion, useToast } from '../../components/Ui.jsx';

export default function Resumen() {
  useTitulo('Resumen semanal');
  const { usuario } = useSesion();
  const [fecha, setFecha] = useState('');
  const [sector, setSector] = useState('');
  const { datos: sectores } = useApi('/sectores');
  const params = new URLSearchParams();
  if (fecha) params.set('fecha', new Date(`${fecha}T12:00:00`).toISOString());
  if (sector) params.set('sector_id', sector);
  const resumen = useApi(`/resumen-semanal?${params}`);
  const publicados = useApi('/resumen-semanal/publicados');
  const [ejecutar, ocupado] = useAccion();
  const toast = useToast();

  async function publicar() {
    const r = await ejecutar(() =>
      api('/resumen-semanal/publicar', {
        method: 'POST',
        body: { fecha: fecha ? new Date(`${fecha}T12:00:00`).toISOString() : undefined },
      })
    );
    if (r) {
      publicados.recargar({ silencioso: true });
    }
    return r;
  }

  return (
    <div className="rejilla-2" style={{ alignItems: 'start' }}>
      <div className="filas">
        <div className="filtros">
          <div className="campo">
            <label htmlFor="fecha">Semana del día</label>
            <input
              id="fecha"
              type="date"
              className="entrada"
              max={fechaInput()}
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
            />
          </div>
          <div className="campo">
            <label htmlFor="sector">Sector</label>
            <select id="sector" className="entrada" value={sector} onChange={(e) => setSector(e.target.value)}>
              <option value="">Toda la comunidad</option>
              {sectores?.items.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
            </select>
          </div>
        </div>
        <ErrorCaja error={resumen.error} onReintentar={resumen.recargar} />
        {resumen.cargando && !resumen.datos ? <Cargando /> : <TarjetaResumen resumen={resumen.datos} />}
        {usuario?.rol === 'operador' && !sector && (
          <div className="panel panel-cuerpo filas">
            <p className="pequeno secundario">
              Publicar envía este resumen como aviso a todos los vecinos. Cada semana se publica una sola vez; si no lo haces, se
              publica solo el lunes a las 08:00.
            </p>
            <button
              type="button"
              className="boton boton-primario"
              disabled={ocupado}
              style={{ width: 'fit-content' }}
              onClick={async () => {
                const r = await publicar();
                if (r)
                  toast(
                    r.publicado
                      ? 'Resumen publicado. Los vecinos lo verán en su campana.'
                      : 'El resumen de esa semana ya estaba publicado.'
                  );
              }}
            >
              <Send size={18} /> Publicar a la comunidad
            </button>
          </div>
        )}
      </div>
      <section className="panel">
        <div className="panel-cabeza">
          <h2>Resúmenes publicados</h2>
        </div>
        <div>
          {(publicados.datos?.items || []).length === 0 && (
            <p className="panel-cuerpo secundario pequeno">Aún no se publica ninguno.</p>
          )}
          {(publicados.datos?.items || []).map((p) => (
            <details key={p.id} className="notif" style={{ cursor: 'pointer' }}>
              <summary>
                <strong>{p.titulo}</strong>
                <span style={{ display: 'block' }}>
                  Publicado {fechaHora(p.created_at)}
                  {p.automatico ? ', automáticamente' : ''}
                </span>
              </summary>
              <div className="texto-preformateado" style={{ marginTop: '0.5rem' }}>
                {p.mensaje}
              </div>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
