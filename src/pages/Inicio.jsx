// Portada: inicio de sesión, cuentas de demostración y estado actual del agua en la comunidad.
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BookOpen, Map as MapaIcono, Newspaper } from 'lucide-react';
import { RUTA_INICIO, useSesion } from '../lib/auth.jsx';
import { useConfig, useTitulo } from '../lib/config.jsx';
import { ROLES } from '../lib/etiquetas.js';
import { useApi } from '../lib/useApi.js';
import { AvisoTarjeta } from '../components/Bloques.jsx';
import { AjustarA, CapaSectores, MapaBase, MarcadorIncidencia, MarcadorPunto } from '../components/Mapa.jsx';
import { Marca } from '../components/Shells.jsx';

const DEMO = [
  { email: 'vecina@fugacero.cl', rol: 'Vecina', nombre: 'María González' },
  { email: 'operador@fugacero.cl', rol: 'Operadora', nombre: 'Carolina Muñoz' },
  { email: 'cuadrilla.norte@fugacero.cl', rol: 'Cuadrilla', nombre: 'Cuadrilla Norte' },
  { email: 'municipio@fugacero.cl', rol: 'Municipio', nombre: 'Rodrigo Pérez' },
];
const CLAVE_DEMO = 'fugacero123';

export default function Inicio() {
  useTitulo('');
  const { usuario, entrar, salir } = useSesion();
  const { comunidad } = useConfig();
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const { datos: mapa } = useApi('/publico/mapa', { cadaSegundos: 60 });
  // En escritorio el recuadro «Ahora en…» tapa la parte baja del mapa: se deja espacio al encuadrar.
  const [ancho, setAncho] = useState(() => window.innerWidth);
  useEffect(() => {
    const h = () => setAncho(window.innerWidth);
    window.addEventListener('resize', h);
    return () => window.removeEventListener('resize', h);
  }, []);
  const espacioInferior = ancho > 900 ? 300 : 24;

  async function ingresar(correo, clave) {
    setError(null);
    setEnviando(true);
    try {
      const u = await entrar(correo, clave);
      const volverA = ubicacion.state?.volverA;
      navegar(volverA && volverA.startsWith(RUTA_INICIO[u.rol]) ? volverA : RUTA_INICIO[u.rol]);
    } catch (err) {
      setError(err.message);
    } finally {
      setEnviando(false);
    }
  }

  const avisos = mapa?.avisos || [];
  const abiertas = mapa?.incidencias?.length ?? 0;
  const seguros = mapa?.puntos?.filter((p) => p.estado === 'seguro').length ?? 0;
  const totalPuntos = mapa?.puntos?.length ?? 0;
  const urgentes = avisos.filter((a) => a.nivel === 'critico').slice(0, 1);

  return (
    <div className="portada">
      <section className="portada-izq">
        <Marca />
        <div className="filas" style={{ gap: '0.75rem' }}>
          <h1>Reporta fugas, cortes y agua turbia en {comunidad.nombre}</h1>
          <p className="bajada">
            Envía una foto y la ubicación. El operador la prioriza, una cuadrilla la repara y te avisamos cuando el agua vuelva.
          </p>
        </div>

        {usuario ? (
          <div className="panel panel-cuerpo filas" style={{ maxWidth: 460 }}>
            <p>
              Sesión iniciada como <strong>{usuario.nombre}</strong> ({ROLES[usuario.rol].toLowerCase()}).
            </p>
            <div className="acciones-fila">
              <Link className="boton boton-primario" to={RUTA_INICIO[usuario.rol]}>
                Ir a mi panel
              </Link>
              <button type="button" className="boton" onClick={salir}>
                Cerrar sesión
              </button>
            </div>
          </div>
        ) : (
          <div className="filas" style={{ maxWidth: 460 }}>
            <form
              className="panel panel-cuerpo filas"
              onSubmit={(e) => {
                e.preventDefault();
                ingresar(email, password);
              }}
            >
              <h2 style={{ fontSize: 'var(--t-l)' }}>Iniciar sesión</h2>
              <div className="campo">
                <label htmlFor="email">Correo</label>
                <input
                  id="email"
                  className="entrada"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="campo">
                <label htmlFor="clave">Contraseña</label>
                <input
                  id="clave"
                  className="entrada"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              {error && (
                <p className="error-form" role="alert">
                  {error}
                </p>
              )}
              <button className="boton boton-primario boton-grande" type="submit" disabled={enviando}>
                {enviando ? 'Entrando…' : 'Entrar'}
              </button>
              <p className="pequeno">
                ¿Vives en {comunidad.nombre} y no tienes cuenta? <Link to="/registro">Crea tu cuenta de vecino</Link>
              </p>
            </form>

            <div className="filas" style={{ gap: '0.5rem' }}>
              <h2 style={{ fontSize: 'var(--t-m)' }}>Probar con una cuenta de demostración</h2>
              <div className="demo-cuentas">
                {DEMO.map((d) => (
                  <button
                    key={d.email}
                    type="button"
                    className="boton"
                    disabled={enviando}
                    onClick={() => ingresar(d.email, CLAVE_DEMO)}
                  >
                    <span>
                      {d.rol}
                      <small>{d.nombre}</small>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <nav className="acciones-fila" aria-label="Información pública">
          <Link className="boton boton-fantasma" to="/mapa">
            <MapaIcono size={18} /> Mapa de puntos seguros
          </Link>
          <Link className="boton boton-fantasma" to="/resumen">
            <Newspaper size={18} /> Resumen semanal
          </Link>
          <Link className="boton boton-fantasma" to="/historias">
            <BookOpen size={18} /> Historias de usuario
          </Link>
        </nav>
        <p className="pie-demo">
          Datos de demostración de una comunidad ficticia. Contraseña de las cuentas de prueba: {CLAVE_DEMO}.
        </p>
      </section>

      <section className="portada-der" aria-label={`Estado actual del agua en ${comunidad.nombre}`}>
        {mapa && (
          <MapaBase centro={mapa.comunidad.centro} zoom={14} etiqueta="Mapa del estado del agua">
            <AjustarA poligonos={mapa.sectores.map((s) => s.poligono)} relleno={32} rellenoInferior={espacioInferior} />
            <CapaSectores sectores={mapa.sectores} />
            {mapa.puntos.map((p) => (
              <MarcadorPunto key={p.id} punto={p} />
            ))}
            {mapa.incidencias.map((i) => (
              <MarcadorIncidencia key={i.id} inc={i} />
            ))}
          </MapaBase>
        )}
        <div className="estado-ahora">
          <h2>Ahora en {comunidad.nombre}</h2>
          <div className="cifras">
            <span>
              <strong>{abiertas}</strong>
              {abiertas === 1 ? 'problema en atención' : 'problemas en atención'}
            </span>
            <span>
              <strong>{avisos.length}</strong>
              {avisos.length === 1 ? 'aviso vigente' : 'avisos vigentes'}
            </span>
            <span>
              <strong>
                {seguros} de {totalPuntos}
              </strong>
              puntos con agua segura
            </span>
          </div>
          {urgentes.map((a) => (
            <AvisoTarjeta key={a.id} aviso={a} />
          ))}
          <Link to="/mapa" className="boton" style={{ width: 'fit-content' }}>
            Ver el mapa completo
          </Link>
        </div>
      </section>
    </div>
  );
}
