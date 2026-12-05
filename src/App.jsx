// Rutas de la aplicación por rol. Cada pantalla indica la historia de usuario (HU) que cumple.
import { Component, Suspense, lazy } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  ClipboardList,
  Droplet,
  FlaskConical,
  History,
  House,
  LayoutDashboard,
  ListChecks,
  Map,
  Megaphone,
  Newspaper,
  Plus,
  Siren,
  Users,
} from 'lucide-react';
import { RUTA_INICIO, useSesion } from './lib/auth.jsx';
import { ShellEquipo, ShellMovil } from './components/Shells.jsx';
import { Cargando } from './components/Ui.jsx';

const Inicio = lazy(() => import('./pages/Inicio.jsx'));
const Registro = lazy(() => import('./pages/Registro.jsx'));
const MapaPublico = lazy(() => import('./pages/MapaPublico.jsx'));
const ResumenPublico = lazy(() => import('./pages/ResumenPublico.jsx'));
const Historias = lazy(() => import('./pages/Historias.jsx'));

const VecinoInicio = lazy(() => import('./pages/vecino/VecinoInicio.jsx'));
const Reportar = lazy(() => import('./pages/vecino/Reportar.jsx'));
const MisReportes = lazy(() => import('./pages/vecino/MisReportes.jsx'));
const MiSector = lazy(() => import('./pages/vecino/MiSector.jsx'));

const Trabajos = lazy(() => import('./pages/cuadrilla/Trabajos.jsx'));

const Panel = lazy(() => import('./pages/operador/Panel.jsx'));
const Zonas = lazy(() => import('./pages/operador/Zonas.jsx'));
const Calidad = lazy(() => import('./pages/operador/Calidad.jsx'));
const AvisosAdmin = lazy(() => import('./pages/operador/AvisosAdmin.jsx'));
const Puntos = lazy(() => import('./pages/operador/Puntos.jsx'));
const Cuadrillas = lazy(() => import('./pages/operador/Cuadrillas.jsx'));

const Tablero = lazy(() => import('./pages/municipio/Tablero.jsx'));
const Historial = lazy(() => import('./pages/comun/Historial.jsx'));
const Metricas = lazy(() => import('./pages/comun/Metricas.jsx'));
const Resumen = lazy(() => import('./pages/comun/Resumen.jsx'));

// Si una pantalla falla, se muestra un mensaje en vez de dejar la app en blanco.
class LimiteDeError extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    console.error(error);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="vacio" style={{ minHeight: '60vh', alignContent: 'center' }}>
        <strong>Esta pantalla tuvo un problema</strong>
        <p>Recarga la página. Si se repite, vuelve al inicio.</p>
        <div className="acciones-fila" style={{ justifyContent: 'center' }}>
          <button type="button" className="boton boton-primario" onClick={() => window.location.reload()}>
            Recargar
          </button>
          <a className="boton" href="/">
            Ir al inicio
          </a>
        </div>
      </div>
    );
  }
}

function Protegida({ rol, children }) {
  const { usuario } = useSesion();
  const ubicacion = useLocation();
  if (!usuario) return <Navigate to="/" replace state={{ volverA: ubicacion.pathname + ubicacion.search }} />;
  if (rol && usuario.rol !== rol) return <Navigate to={RUTA_INICIO[usuario.rol]} replace />;
  return children;
}

const PESTANAS_VECINO = [
  { to: '/vecino', icono: House, texto: 'Inicio', fin: true },
  { to: '/vecino/sector', icono: Users, texto: 'Mi sector' },
  { to: '/vecino/reportar', icono: Plus, texto: 'Reportar', destacada: true },
  { to: '/vecino/reportes', icono: ClipboardList, texto: 'Mis reportes' },
  { to: '/vecino/mapa', icono: Map, texto: 'Mapa' },
];

const PESTANAS_CUADRILLA = [
  { to: '/cuadrilla', icono: ListChecks, texto: 'Mis trabajos', fin: true },
  { to: '/cuadrilla/mapa', icono: Map, texto: 'Mapa' },
];

const MENU_OPERADOR = [
  {
    titulo: 'Operación diaria',
    enlaces: [
      { to: '/operador', icono: LayoutDashboard, texto: 'Panel de incidencias', fin: true },
      { to: '/operador/zonas', icono: Siren, texto: 'Zonas críticas' },
      { to: '/operador/calidad', icono: FlaskConical, texto: 'Calidad del agua' },
      { to: '/operador/avisos', icono: Megaphone, texto: 'Avisos a vecinos' },
    ],
  },
  {
    titulo: 'Seguimiento',
    enlaces: [
      { to: '/operador/historial', icono: History, texto: 'Historial por sector' },
      { to: '/operador/metricas', icono: Activity, texto: 'Tiempos de reparación' },
      { to: '/operador/resumen', icono: Newspaper, texto: 'Resumen semanal' },
    ],
  },
  {
    titulo: 'Configuración',
    enlaces: [
      { to: '/operador/puntos', icono: Droplet, texto: 'Puntos de agua' },
      { to: '/operador/cuadrillas', icono: Users, texto: 'Cuadrillas' },
    ],
  },
];

const MENU_MUNICIPIO = [
  {
    titulo: 'Territorio',
    enlaces: [
      { to: '/municipio', icono: BarChart3, texto: 'Tablero de agua limpia', fin: true },
      { to: '/municipio/historial', icono: History, texto: 'Historial por sector' },
      { to: '/municipio/metricas', icono: Activity, texto: 'Tiempos de reparación' },
      { to: '/municipio/zonas', icono: Siren, texto: 'Zonas críticas' },
      { to: '/municipio/resumen', icono: Newspaper, texto: 'Resumen semanal' },
      { to: '/municipio/avisos', icono: Bell, texto: 'Avisos emitidos' },
    ],
  },
];

export default function App() {
  const { pathname } = useLocation();
  return (
    <LimiteDeError key={pathname}>
      <Suspense fallback={<Cargando />}>
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/registro" element={<Registro />} />
          <Route path="/mapa" element={<MapaPublico />} />
          <Route path="/resumen" element={<ResumenPublico />} />
          <Route path="/historias" element={<Historias />} />

          <Route
            path="/vecino"
            element={
              <Protegida rol="vecino">
                <ShellMovil pestanas={PESTANAS_VECINO} inicio="/vecino" />
              </Protegida>
            }
          >
            <Route index element={<VecinoInicio />} />
            <Route path="reportar" element={<Reportar />} />
            <Route path="reportes" element={<MisReportes />} />
            <Route path="sector" element={<MiSector />} />
            <Route path="mapa" element={<MapaPublico incrustado />} />
          </Route>

          <Route
            path="/cuadrilla"
            element={
              <Protegida rol="cuadrilla">
                <ShellMovil pestanas={PESTANAS_CUADRILLA} inicio="/cuadrilla" />
              </Protegida>
            }
          >
            <Route index element={<Trabajos />} />
            <Route path="mapa" element={<MapaPublico incrustado />} />
          </Route>

          <Route
            path="/operador"
            element={
              <Protegida rol="operador">
                <ShellEquipo grupos={MENU_OPERADOR} />
              </Protegida>
            }
          >
            <Route index element={<Panel />} />
            <Route path="zonas" element={<Zonas />} />
            <Route path="calidad" element={<Calidad />} />
            <Route path="avisos" element={<AvisosAdmin />} />
            <Route path="puntos" element={<Puntos />} />
            <Route path="cuadrillas" element={<Cuadrillas />} />
            <Route path="historial" element={<Historial />} />
            <Route path="metricas" element={<Metricas />} />
            <Route path="resumen" element={<Resumen />} />
          </Route>

          <Route
            path="/municipio"
            element={
              <Protegida rol="municipio">
                <ShellEquipo grupos={MENU_MUNICIPIO} />
              </Protegida>
            }
          >
            <Route index element={<Tablero />} />
            <Route path="historial" element={<Historial />} />
            <Route path="metricas" element={<Metricas />} />
            <Route path="zonas" element={<Zonas soloLectura />} />
            <Route path="resumen" element={<Resumen />} />
            <Route path="avisos" element={<AvisosAdmin soloLectura />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </LimiteDeError>
  );
}
