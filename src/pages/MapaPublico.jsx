// HU6: mapa público de puntos seguros. Se puede ver sin iniciar sesión.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, LocateFixed } from 'lucide-react';
import { Marker } from 'react-leaflet';
import { useConfig, useTitulo } from '../lib/config.jsx';
import { TIPOS, TIPOS_PUNTO } from '../lib/etiquetas.js';
import { fechaHora, hace, numero } from '../lib/formato.js';
import { distanciaMetros, enlaceRuta, textoDistancia } from '../lib/geo.js';
import { useApi } from '../lib/useApi.js';
import { AvisoTarjeta } from '../components/Bloques.jsx';
import {
  AjustarA,
  CapaSectores,
  LeyendaCalidad,
  MapaBase,
  MarcadorIncidencia,
  MarcadorPunto,
  VolarA,
  iconoYo,
} from '../components/Mapa.jsx';
import { Marca } from '../components/Shells.jsx';
import { CalidadChip, Cargando, ErrorCaja } from '../components/Ui.jsx';

function PopupPunto({ p }) {
  const Icono = TIPOS_PUNTO[p.tipo]?.icono;
  return (
    <div style={{ display: 'grid', gap: 6, minWidth: 200 }}>
      <strong>{p.nombre}</strong>
      <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        {Icono && <Icono size={14} />} {TIPOS_PUNTO[p.tipo]?.nombre}
      </span>
      <CalidadChip estado={p.estado} />
      {p.turbidez !== null && (
        <span>
          Turbidez {numero(p.turbidez, 2)} UNT, cloro {numero(p.cloro, 2)} mg/L
          <br />
          <span style={{ color: 'var(--tinta-2)' }}>Medido {hace(p.medido_at)}</span>
        </span>
      )}
      {p.horario && <span>Horario: {p.horario}</span>}
      <a href={enlaceRuta(p.lat, p.lng)} target="_blank" rel="noreferrer">
        Cómo llegar
      </a>
    </div>
  );
}

export default function MapaPublico({ incrustado = false }) {
  useTitulo('Mapa de puntos seguros');
  const { comunidad } = useConfig();
  const { datos, error, recargar } = useApi('/publico/mapa', { cadaSegundos: 60 });
  const [yo, setYo] = useState(null);
  const [foco, setFoco] = useState(null);
  const [msgGps, setMsgGps] = useState(null);

  const puntos = useMemo(() => {
    if (!datos) return [];
    const lista = datos.puntos.map((p) => ({ ...p, distancia: yo ? distanciaMetros(yo.lat, yo.lng, p.lat, p.lng) : null }));
    const orden = { seguro: 0, precaucion: 1, sin_datos: 2, no_seguro: 3 };
    return lista.sort((a, b) =>
      yo ? a.distancia - b.distancia : orden[a.estado] - orden[b.estado] || a.nombre.localeCompare(b.nombre)
    );
  }, [datos, yo]);

  function ubicarme() {
    setMsgGps(null);
    navigator.geolocation?.getCurrentPosition(
      (pos) => setYo({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setMsgGps('No pudimos obtener tu ubicación.'),
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }

  const lateral = (
    <>
      {!incrustado && (
        <div className="titulo-pagina">
          <h1 style={{ fontSize: 'var(--t-xl)' }}>Dónde hay agua segura</h1>
          <p className="pequeno">
            Puntos de agua de {comunidad.nombre} según la última medición de turbidez y cloro. Se actualiza cada minuto.
          </p>
        </div>
      )}
      {incrustado && <h1 style={{ fontSize: 'var(--t-xl)' }}>Dónde hay agua segura</h1>}
      <LeyendaCalidad />
      {datos?.avisos?.length > 0 && (
        <section className="filas" style={{ gap: '0.6rem' }} aria-label="Avisos vigentes">
          <h2 style={{ fontSize: 'var(--t-m)' }}>Avisos vigentes</h2>
          {datos.avisos.map((a) => (
            <AvisoTarjeta key={a.id} aviso={a} />
          ))}
        </section>
      )}
      <section className="filas" style={{ gap: '0.6rem' }} aria-label="Puntos de agua">
        <div className="seccion-cabeza">
          <h2 style={{ fontSize: 'var(--t-m)' }}>Puntos de agua</h2>
          <button type="button" className="boton boton-fantasma" onClick={ubicarme}>
            <LocateFixed size={18} /> {yo ? 'Ordenados por cercanía' : 'Ordenar por cercanía'}
          </button>
        </div>
        {msgGps && <p className="error-form">{msgGps}</p>}
        <div className="lista-puntos">
          {puntos.map((p) => {
            const Icono = TIPOS_PUNTO[p.tipo]?.icono;
            return (
              <button key={p.id} type="button" className="punto-item" onClick={() => setFoco(p)}>
                <span className="icono-tipo" aria-hidden="true">
                  {Icono && <Icono size={18} />}
                </span>
                <span className="filas" style={{ gap: '0.25rem' }}>
                  <strong>{p.nombre}</strong>
                  <span className="pequeno secundario">
                    {TIPOS_PUNTO[p.tipo]?.nombre}, {p.sector_nombre}
                    {p.distancia !== null ? `, a ${textoDistancia(p.distancia)}` : ''}
                  </span>
                  <span className="acciones-fila" style={{ alignItems: 'center', gap: '0.5rem' }}>
                    <CalidadChip estado={p.estado} />
                    {p.horario && <span className="mini secundario">{p.horario}</span>}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>
      {datos?.incidencias?.length > 0 && (
        <section className="filas" style={{ gap: '0.4rem' }}>
          <h2 style={{ fontSize: 'var(--t-m)' }}>Problemas en atención</h2>
          <p className="pequeno secundario">
            {datos.incidencias.length} reportes están siendo atendidos. Los ves en el mapa con su ícono de tipo.
          </p>
        </section>
      )}
    </>
  );

  const mapa = datos && (
    <MapaBase centro={datos.comunidad.centro} zoom={14} etiqueta="Mapa de puntos de agua y avisos">
      <AjustarA poligonos={datos.sectores.map((s) => s.poligono)} relleno={30} />
      <CapaSectores sectores={datos.sectores} />
      {datos.incidencias.map((i) => (
        <MarcadorIncidencia
          key={`i${i.id}`}
          inc={i}
          popup={
            <div style={{ display: 'grid', gap: 4 }}>
              <strong>{TIPOS[i.tipo]?.nombre}</strong>
              <span>
                {i.codigo}, {i.sector_nombre}
              </span>
              <span>Reportado {hace(i.created_at)}</span>
            </div>
          }
        />
      ))}
      {puntos.map((p) => (
        <MarcadorPunto key={`p${p.id}`} punto={p} popup={<PopupPunto p={p} />} />
      ))}
      {yo && <Marker position={[yo.lat, yo.lng]} icon={iconoYo()} />}
      {foco && <VolarA punto={foco} zoom={17} />}
    </MapaBase>
  );

  if (incrustado) {
    return (
      <>
        <ErrorCaja error={error} onReintentar={recargar} />
        {!datos ? <Cargando /> : <div style={{ height: '52vh', minHeight: 320 }}>{mapa}</div>}
        {datos && lateral}
      </>
    );
  }

  return (
    <div className="pagina-mapa">
      <header className="barra-superior">
        <Link to="/" className="boton boton-fantasma boton-icono" aria-label="Volver al inicio">
          <ArrowLeft size={22} />
        </Link>
        <Link to="/" style={{ textDecoration: 'none' }}>
          <Marca />
        </Link>
        <span className="espacio" />
        {datos && (
          <span className="mini" style={{ color: '#b9cdd8' }}>
            Actualizado {fechaHora(new Date().toISOString())}
          </span>
        )}
      </header>
      <div className="mapa-con-lateral">
        <aside className="lateral-mapa">
          <ErrorCaja error={error} onReintentar={recargar} />
          {datos ? lateral : <Cargando />}
        </aside>
        {mapa || <div className="mapa" />}
      </div>
    </div>
  );
}
