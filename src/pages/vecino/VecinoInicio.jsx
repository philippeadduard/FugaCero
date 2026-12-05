// Inicio del vecino: avisos de su sector (HU2), acceso a reportar (HU1), seguimiento,
// reparaciones por validar (HU8) y resumen semanal de su sector (HU10).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BellRing, CheckCircle2, ChevronRight, Plus } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useSesion } from '../../lib/auth.jsx';
import { useTitulo } from '../../lib/config.jsx';
import { TIPOS } from '../../lib/etiquetas.js';
import { hace } from '../../lib/formato.js';
import { useApi } from '../../lib/useApi.js';
import { AvisoTarjeta, PasosReporte } from '../../components/Bloques.jsx';
import { TarjetaResumen } from '../../components/ResumenSemanal.jsx';
import { Cargando, ErrorCaja, IconoTipo, useAccion } from '../../components/Ui.jsx';

export default function VecinoInicio() {
  useTitulo('Inicio');
  const { usuario, refrescarUsuario } = useSesion();
  const avisos = useApi('/avisos/vigentes', { cadaSegundos: 30 });
  const mias = useApi('/incidencias/mias');
  const sector = useApi('/incidencias/mi-sector');
  const resumen = useApi(usuario?.sector_id ? `/resumen-semanal?sector_id=${usuario.sector_id}` : null);
  const sectores = useApi('/sectores');
  const [cambiando, setCambiando] = useState(false);
  const [ejecutar] = useAccion();
  const [permiso, setPermiso] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');

  const listaAvisos = (avisos.datos?.items || []).filter((a) => a.tipo !== 'resumen_semanal');
  const enCurso = (mias.datos?.items || []).filter((i) => i.abierta);
  // Solo se pide validar lo que la persona reportó o confirmó.
  const porValidar = (sector.datos?.items || []).filter(
    (i) =>
      i.estado === 'resuelta' &&
      (i.es_propia || i.mis_validaciones?.includes('confirma_reporte')) &&
      !i.mis_validaciones?.some((t) => t === 'confirma_solucion' || t === 'persiste_problema')
  );
  const primerNombre = usuario?.nombre?.split(' ')[0];

  async function cambiarSector(e) {
    const id = Number(e.target.value);
    await ejecutar(async () => {
      await api('/auth/yo', { method: 'PATCH', body: { sector_id: id } });
      await refrescarUsuario();
      avisos.recargar();
      sector.recargar();
    }, 'Sector actualizado. Recibirás los avisos de tu nuevo sector.');
    setCambiando(false);
  }

  return (
    <>
      <div className="titulo-pagina">
        <h1>Hola, {primerNombre}</h1>
        {cambiando ? (
          <div className="campo" style={{ maxWidth: 320 }}>
            <label htmlFor="sector">Tu sector</label>
            <select id="sector" className="entrada" defaultValue={usuario?.sector_id} onChange={cambiarSector}>
              {sectores.datos?.items.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <p>
            Sector {usuario?.sector_nombre}.{' '}
            <button
              type="button"
              className="boton boton-fantasma"
              style={{ minHeight: 0, padding: '0 0.25rem' }}
              onClick={() => setCambiando(true)}
            >
              Cambiar
            </button>
          </p>
        )}
      </div>

      <section className="filas" style={{ gap: '0.6rem' }} aria-label="Avisos de tu sector">
        <ErrorCaja error={avisos.error} onReintentar={avisos.recargar} />
        {avisos.cargando && !avisos.datos ? (
          <Cargando texto="Revisando avisos…" />
        ) : listaAvisos.length ? (
          listaAvisos.map((a) => <AvisoTarjeta key={a.id} aviso={a} />)
        ) : (
          <div className="aviso info">
            <div className="aviso-icono" aria-hidden="true">
              <CheckCircle2 size={19} />
            </div>
            <div>
              <h3>Sin cortes ni alertas en tu sector</h3>
              <p>Si se programa un corte o hay un riesgo en la calidad del agua, aparecerá aquí y en la campana.</p>
            </div>
          </div>
        )}
      </section>

      <Link
        to="/vecino/reportar"
        className="boton boton-primario boton-grande boton-bloque"
        style={{ minHeight: 72, fontSize: 'var(--t-l)' }}
      >
        <Plus size={26} /> Reportar un problema
      </Link>
      <p className="pequeno secundario" style={{ marginTop: '-0.6rem', textAlign: 'center' }}>
        Fugas, cortes, agua turbia o baja presión. Toma menos de un minuto.
      </p>

      {permiso === 'default' && (
        <div className="panel panel-cuerpo" style={{ display: 'flex', gap: '0.8rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <BellRing size={22} aria-hidden="true" style={{ color: 'var(--agua)' }} />
          <p style={{ flex: '1 1 220px' }} className="pequeno">
            Activa los avisos en este dispositivo para enterarte de cortes y riesgos aunque estés en otra pestaña.
          </p>
          <button type="button" className="boton" onClick={async () => setPermiso(await Notification.requestPermission())}>
            Activar avisos
          </button>
        </div>
      )}

      {porValidar.length > 0 && (
        <Link
          to="/vecino/sector"
          className="panel panel-cuerpo"
          style={{ display: 'flex', gap: '0.8rem', alignItems: 'center', textDecoration: 'none', color: 'inherit' }}
        >
          <CheckCircle2 size={24} aria-hidden="true" style={{ color: 'var(--ok)' }} />
          <span style={{ flex: 1 }}>
            <strong>
              {porValidar.length === 1 ? 'Una reparación espera' : `${porValidar.length} reparaciones esperan`} tu confirmación
            </strong>
            <br />
            <span className="pequeno secundario">Cuéntanos si el problema quedó solucionado.</span>
          </span>
          <ChevronRight aria-hidden="true" />
        </Link>
      )}

      <section className="seccion">
        <div className="seccion-cabeza">
          <h2>Tus reportes en curso</h2>
          <Link to="/vecino/reportes" className="pequeno">
            Ver todos
          </Link>
        </div>
        {mias.cargando && !mias.datos ? (
          <Cargando />
        ) : enCurso.length === 0 ? (
          <p className="secundario pequeno">No tienes reportes abiertos.</p>
        ) : (
          enCurso.map((i) => (
            <Link
              key={i.id}
              to={`/vecino/reportes?incidencia=${i.id}`}
              className="panel panel-cuerpo filas"
              style={{ textDecoration: 'none', color: 'inherit', gap: '0.7rem' }}
            >
              <div style={{ display: 'flex', gap: '0.7rem', alignItems: 'center' }}>
                <IconoTipo tipo={i.tipo} />
                <span style={{ flex: 1 }}>
                  <strong>{TIPOS[i.tipo].nombre}</strong>
                  <br />
                  <span className="pequeno secundario">
                    {i.codigo}, reportado {hace(i.created_at)}
                  </span>
                </span>
                <ChevronRight aria-hidden="true" />
              </div>
              <PasosReporte estado={i.estado} />
            </Link>
          ))
        )}
      </section>

      {resumen.datos && (
        <section className="seccion">
          <div className="seccion-cabeza">
            <h2>Tu sector la semana pasada</h2>
            <Link to="/resumen" className="pequeno">
              Ver resumen completo
            </Link>
          </div>
          <TarjetaResumen resumen={resumen.datos} compacto />
        </section>
      )}
    </>
  );
}
