// Estructuras de página por rol.
//  - ShellMovil: vecino y cuadrilla (celular primero, pestañas abajo).
//  - ShellEquipo: operador y municipio (barra lateral, pensada para computador).
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, UserRound } from 'lucide-react';
import { useSesion } from '../lib/auth.jsx';
import { useConfig, useTituloActual } from '../lib/config.jsx';
import { ROLES } from '../lib/etiquetas.js';
import Campana from './Campana.jsx';

export function Marca({ subtitulo }) {
  const { comunidad } = useConfig();
  return (
    <span className="marca">
      <img src="/favicon.svg" alt="" width="30" height="30" />
      <span>
        FugaCero
        <small>{subtitulo ?? comunidad.nombre}</small>
      </span>
    </span>
  );
}

function MenuUsuario({ claro = false }) {
  const { usuario, salir } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const caja = useRef(null);
  const navegar = useNavigate();
  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => !caja.current?.contains(e.target) && setAbierto(false);
    document.addEventListener('mousedown', fuera);
    return () => document.removeEventListener('mousedown', fuera);
  }, [abierto]);
  return (
    <div ref={caja} style={{ position: 'relative' }}>
      <button
        type="button"
        className="boton boton-fantasma boton-icono"
        aria-label="Mi cuenta"
        aria-expanded={abierto}
        onClick={() => setAbierto((v) => !v)}
        style={claro ? undefined : { color: '#fff' }}
      >
        <UserRound size={22} />
      </button>
      {abierto && (
        <div className="menu-flotante" style={{ width: 260 }}>
          <div className="panel-cuerpo filas" style={{ gap: '0.25rem' }}>
            <strong>{usuario?.nombre}</strong>
            <span className="pequeno secundario">{usuario?.email}</span>
            <span className="pequeno secundario">
              {ROLES[usuario?.rol]}
              {usuario?.sector_nombre ? `, sector ${usuario.sector_nombre}` : ''}
            </span>
          </div>
          <hr className="separador" />
          <div className="panel-cuerpo" style={{ paddingTop: '0.6rem', paddingBottom: '0.6rem' }}>
            <button
              type="button"
              className="boton boton-fantasma boton-bloque"
              style={{ justifyContent: 'flex-start' }}
              onClick={() => {
                salir();
                navegar('/');
              }}
            >
              <LogOut size={18} /> Cerrar sesión
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ShellMovil({ pestanas, inicio }) {
  return (
    <div className="app-movil">
      <header className="barra-superior">
        <Link to={inicio} style={{ textDecoration: 'none' }}>
          <Marca />
        </Link>
        <span className="espacio" />
        <Campana />
        <MenuUsuario />
      </header>
      <nav className="pestanas" aria-label="Secciones">
        {pestanas.map(({ to, icono: Icono, texto, destacada, fin }) => (
          <NavLink key={to} to={to} end={fin} className={destacada ? 'destacada' : ''}>
            {destacada ? (
              <span className="icono-reportar">
                <Icono size={22} aria-hidden="true" />
              </span>
            ) : (
              <Icono size={22} aria-hidden="true" />
            )}
            <span>{texto}</span>
          </NavLink>
        ))}
      </nav>
      <main className="contenido-movil" id="contenido">
        <Outlet />
      </main>
    </div>
  );
}

export function ShellEquipo({ grupos }) {
  const { usuario, salir } = useSesion();
  const titulo = useTituloActual();
  const [abierto, setAbierto] = useState(false);
  const ubicacion = useLocation();
  const navegar = useNavigate();
  useEffect(() => setAbierto(false), [ubicacion.pathname]);
  return (
    <div className="app-equipo">
      {abierto && <div className="velo" style={{ zIndex: 955 }} onClick={() => setAbierto(false)} />}
      <aside className={`lateral ${abierto ? 'abierto' : ''}`} aria-label="Menú principal">
        <Link to="/" style={{ textDecoration: 'none' }}>
          <Marca subtitulo={ROLES[usuario?.rol]} />
        </Link>
        <nav>
          {grupos.map((g) => (
            <div key={g.titulo} style={{ display: 'grid', gap: 2 }}>
              <div className="grupo">{g.titulo}</div>
              {g.enlaces.map(({ to, icono: Icono, texto, fin }) => (
                <NavLink key={to} to={to} end={fin}>
                  <Icono size={19} aria-hidden="true" />
                  {texto}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="usuario">
          <div>
            <strong>{usuario?.nombre}</strong>
            <br />
            <small>{usuario?.email}</small>
          </div>
          <button
            type="button"
            className="boton boton-fantasma"
            onClick={() => {
              salir();
              navegar('/');
            }}
          >
            <LogOut size={18} /> Cerrar sesión
          </button>
        </div>
      </aside>
      <div className="principal">
        <header className="cabecera">
          <button
            type="button"
            className="boton boton-fantasma boton-icono boton-menu"
            aria-label="Abrir menú"
            onClick={() => setAbierto(true)}
          >
            <Menu size={22} />
          </button>
          <h1>{titulo}</h1>
          <span className="espacio" />
          <div className="acciones">
            <Campana />
          </div>
        </header>
        <main className="cuerpo" id="contenido">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
