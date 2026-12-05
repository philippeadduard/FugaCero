// HU10: resumen semanal visible para toda la comunidad, por sector o general.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useTitulo } from '../lib/config.jsx';
import { fechaInput } from '../lib/formato.js';
import { useApi } from '../lib/useApi.js';
import { TarjetaResumen } from '../components/ResumenSemanal.jsx';
import { Marca } from '../components/Shells.jsx';
import { Cargando, ErrorCaja } from '../components/Ui.jsx';

export default function ResumenPublico() {
  useTitulo('Resumen semanal');
  const [sector, setSector] = useState('');
  const [fecha, setFecha] = useState('');
  const { datos: sectores } = useApi('/sectores');
  const params = new URLSearchParams();
  if (sector) params.set('sector_id', sector);
  if (fecha) params.set('fecha', new Date(`${fecha}T12:00:00`).toISOString());
  const { datos, error, cargando, recargar } = useApi(`/resumen-semanal?${params}`);

  return (
    <div className="app-movil" style={{ gridTemplateRows: 'auto 1fr' }}>
      <header className="barra-superior">
        <Link to="/" className="boton boton-fantasma boton-icono" aria-label="Volver al inicio">
          <ArrowLeft size={22} />
        </Link>
        <Link to="/" style={{ textDecoration: 'none' }}>
          <Marca />
        </Link>
      </header>
      <main className="contenido-movil" style={{ paddingBottom: '2rem' }}>
        <div className="titulo-pagina">
          <h1>Resumen semanal del agua</h1>
          <p>Lo que pasó con el agua en la comunidad: reportes, reparaciones, calidad y próximos cortes.</p>
        </div>
        <div className="filtros">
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
        </div>
        <ErrorCaja error={error} onReintentar={recargar} />
        {cargando && !datos ? (
          <Cargando />
        ) : (
          <div className={cargando ? 'atenuado' : ''}>{datos && <TarjetaResumen resumen={datos} />}</div>
        )}
      </main>
    </div>
  );
}
