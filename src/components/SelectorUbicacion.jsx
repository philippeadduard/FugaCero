// HU1: elegir la ubicación del problema con el GPS del celular o tocando el mapa.
import { useState } from 'react';
import { Marker } from 'react-leaflet';
import { LocateFixed, MapPin } from 'lucide-react';
import { sectorDe } from '../lib/geo.js';
import { AjustarA, CapaSectores, MapaBase, VolarA, iconoYo } from './Mapa.jsx';

export default function SelectorUbicacion({ sectores, centro, valor, onCambio }) {
  const [buscando, setBuscando] = useState(false);
  const [mensaje, setMensaje] = useState(null);
  const sector = valor ? sectorDe(sectores, valor.lat, valor.lng) : null;

  function usarGps() {
    if (!navigator.geolocation) {
      setMensaje('Tu navegador no permite usar el GPS. Toca el mapa para marcar el lugar.');
      return;
    }
    setBuscando(true);
    setMensaje(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBuscando(false);
        const punto = { lat: pos.coords.latitude, lng: pos.coords.longitude, precision: Math.round(pos.coords.accuracy) };
        if (!sectorDe(sectores, punto.lat, punto.lng)) {
          setMensaje('Tu ubicación actual está fuera del área de la comunidad. Toca el mapa para marcar dónde está el problema.');
          return;
        }
        onCambio(punto);
      },
      (err) => {
        setBuscando(false);
        setMensaje(
          err.code === 1
            ? 'No diste permiso para usar tu ubicación. Toca el mapa para marcar el lugar.'
            : 'No pudimos obtener tu ubicación. Toca el mapa para marcar el lugar.'
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
    );
  }

  return (
    <div className="filas" style={{ gap: '0.6rem' }}>
      <div className="acciones-fila">
        <button type="button" className="boton boton-primario" onClick={usarGps} disabled={buscando}>
          <LocateFixed size={18} />
          {buscando ? 'Buscando tu ubicación…' : 'Usar mi ubicación (GPS)'}
        </button>
      </div>
      <div style={{ height: 300 }}>
        <MapaBase centro={centro} zoom={15} alClic={(p) => onCambio(p)} etiqueta="Mapa para marcar el lugar del problema">
          <AjustarA poligonos={sectores.map((s) => s.poligono)} relleno={10} />
          <CapaSectores sectores={sectores.map((s) => ({ ...s, calidad: 'sin_datos' }))} />
          {valor && (
            <>
              <Marker position={[valor.lat, valor.lng]} icon={iconoYo()} />
              <VolarA punto={valor} zoom={17} />
            </>
          )}
        </MapaBase>
      </div>
      {mensaje && <p className="error-form">{mensaje}</p>}
      {valor ? (
        <p className="pequeno" style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
          <MapPin size={16} aria-hidden="true" />
          {sector ? (
            <span>
              Marcado en <strong>{sector.nombre}</strong>
              {valor.precision ? `, con una precisión de ${valor.precision} m` : ''}. Si no es exacto, toca el lugar correcto en
              el mapa.
            </span>
          ) : (
            <span className="error-form" style={{ padding: '0.3rem 0.6rem' }}>
              Ese punto está fuera del área de la comunidad.
            </span>
          )}
        </p>
      ) : (
        <p className="pequeno secundario">Toca el mapa para marcar dónde está el problema.</p>
      )}
    </div>
  );
}
