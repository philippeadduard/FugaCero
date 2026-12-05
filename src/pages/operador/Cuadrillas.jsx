// Cuadrillas: carga de trabajo actual y creación de cuentas nuevas.
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useTitulo } from '../../lib/config.jsx';
import { useApi } from '../../lib/useApi.js';
import { Cargando, ErrorCaja, useAccion } from '../../components/Ui.jsx';

export default function Cuadrillas() {
  useTitulo('Cuadrillas');
  const { datos, error, cargando, recargar } = useApi('/cuadrillas', { cadaSegundos: 60 });
  const { datos: sectores } = useApi('/sectores');
  const [creando, setCreando] = useState(false);
  const [form, setForm] = useState({ nombre: '', email: '', password: '', sector_id: '', telefono: '' });
  const [ejecutar, ocupado] = useAccion();
  const cambiar = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="filas">
      <div className="seccion-cabeza">
        <p className="secundario">El sector base se usa para sugerir la cuadrilla más cercana a cada zona.</p>
        <button type="button" className="boton boton-primario" onClick={() => setCreando((v) => !v)}>
          <Plus size={18} /> Nueva cuadrilla
        </button>
      </div>
      {creando && (
        <form
          className="panel panel-cuerpo filas"
          style={{ maxWidth: 640 }}
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await ejecutar(
              () => api('/cuadrillas', { method: 'POST', body: { ...form, sector_id: Number(form.sector_id) } }),
              'Cuadrilla creada. Ya puede iniciar sesión con su correo.'
            );
            if (r) {
              setCreando(false);
              setForm({ nombre: '', email: '', password: '', sector_id: '', telefono: '' });
              recargar({ silencioso: true });
            }
          }}
        >
          <div className="dos-columnas">
            <div className="campo">
              <label htmlFor="nombre">Nombre</label>
              <input
                id="nombre"
                className="entrada"
                value={form.nombre}
                onChange={cambiar('nombre')}
                required
                placeholder="Cuadrilla Poniente"
              />
            </div>
            <div className="campo">
              <label htmlFor="sector">Sector base</label>
              <select id="sector" className="entrada" value={form.sector_id} onChange={cambiar('sector_id')} required>
                <option value="">Elige</option>
                {sectores?.items.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div className="campo">
              <label htmlFor="email">Correo de acceso</label>
              <input id="email" type="email" className="entrada" value={form.email} onChange={cambiar('email')} required />
            </div>
            <div className="campo">
              <label htmlFor="clave">Contraseña inicial</label>
              <input
                id="clave"
                type="text"
                className="entrada"
                value={form.password}
                onChange={cambiar('password')}
                required
                minLength={6}
              />
            </div>
            <div className="campo">
              <label htmlFor="tel">Teléfono</label>
              <input id="tel" type="tel" className="entrada" value={form.telefono} onChange={cambiar('telefono')} />
            </div>
          </div>
          <button type="submit" className="boton boton-primario" disabled={ocupado} style={{ width: 'fit-content' }}>
            Crear cuadrilla
          </button>
        </form>
      )}
      <ErrorCaja error={error} onReintentar={recargar} />
      {cargando && !datos ? (
        <Cargando />
      ) : (
        <div className="panel tabla-envoltura">
          <table className="tabla">
            <thead>
              <tr>
                <th>Cuadrilla</th>
                <th>Sector base</th>
                <th>Contacto</th>
                <th className="num">Trabajos activos</th>
              </tr>
            </thead>
            <tbody>
              {(datos?.items || []).map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong>{c.nombre}</strong>
                  </td>
                  <td>{c.sector_nombre}</td>
                  <td className="pequeno">
                    {c.email}
                    {c.telefono ? (
                      <>
                        <br />
                        {c.telefono}
                      </>
                    ) : null}
                  </td>
                  <td className="num">{c.activas}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
