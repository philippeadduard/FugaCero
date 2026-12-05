// Registro de vecinos: eligen su sector para recibir los avisos que les corresponden (HU2).
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSesion } from '../lib/auth.jsx';
import { useConfig, useTitulo } from '../lib/config.jsx';
import { useApi } from '../lib/useApi.js';
import { Marca } from '../components/Shells.jsx';

export default function Registro() {
  useTitulo('Crear cuenta');
  const { registrar } = useSesion();
  const { comunidad } = useConfig();
  const navegar = useNavigate();
  const { datos } = useApi('/sectores');
  const [form, setForm] = useState({ nombre: '', email: '', telefono: '', sector_id: '', password: '' });
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const cambiar = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function enviar(e) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      await registrar({ ...form, sector_id: Number(form.sector_id) });
      navegar('/vecino');
    } catch (err) {
      setError(err.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="app-movil" style={{ gridTemplateRows: 'auto 1fr' }}>
      <header className="barra-superior">
        <Link to="/" style={{ textDecoration: 'none' }}>
          <Marca />
        </Link>
      </header>
      <main className="contenido-movil" style={{ paddingBottom: '2rem' }}>
        <div className="titulo-pagina">
          <h1>Crea tu cuenta de vecino</h1>
          <p>
            Con tu cuenta puedes reportar problemas, seguir su reparación y recibir los avisos de tu sector en {comunidad.nombre}.
          </p>
        </div>
        <form className="panel panel-cuerpo filas" onSubmit={enviar}>
          <div className="campo">
            <label htmlFor="nombre">Nombre y apellido</label>
            <input
              id="nombre"
              className="entrada"
              autoComplete="name"
              value={form.nombre}
              onChange={cambiar('nombre')}
              required
              minLength={3}
            />
          </div>
          <div className="campo">
            <label htmlFor="correo">Correo</label>
            <input
              id="correo"
              className="entrada"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={cambiar('email')}
              required
            />
          </div>
          <div className="campo">
            <label htmlFor="telefono">Teléfono (opcional)</label>
            <input
              id="telefono"
              className="entrada"
              type="tel"
              autoComplete="tel"
              value={form.telefono}
              onChange={cambiar('telefono')}
              placeholder="+56 9 1234 5678"
            />
            <span className="ayuda">Solo lo ven el operador y la cuadrilla, por si necesitan ubicarte.</span>
          </div>
          <div className="campo">
            <label htmlFor="sector">Tu sector</label>
            <select id="sector" className="entrada" value={form.sector_id} onChange={cambiar('sector_id')} required>
              <option value="">Elige tu sector</option>
              {datos?.items.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
            </select>
            <span className="ayuda">Recibirás los avisos de corte y de calidad del agua de este sector.</span>
          </div>
          <div className="campo">
            <label htmlFor="clave">Contraseña</label>
            <input
              id="clave"
              className="entrada"
              type="password"
              autoComplete="new-password"
              value={form.password}
              onChange={cambiar('password')}
              required
              minLength={6}
            />
            <span className="ayuda">Al menos 6 caracteres.</span>
          </div>
          {error && (
            <p className="error-form" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="boton boton-primario boton-grande" disabled={enviando}>
            {enviando ? 'Creando la cuenta…' : 'Crear cuenta'}
          </button>
          <p className="pequeno">
            ¿Ya tienes cuenta? <Link to="/">Inicia sesión</Link>
          </p>
        </form>
      </main>
    </div>
  );
}
