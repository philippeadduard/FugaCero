// Mapa con Leaflet + OpenStreetMap: sectores, incidencias y puntos de agua.
import { useEffect, useMemo } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import L from 'leaflet';
import { MapContainer, Marker, Polygon, Popup, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import { TIPOS, TIPOS_PUNTO } from '../lib/etiquetas.js';

const cacheIconos = new Map();

function iconoDiv(clave, html, tamano, ancla) {
  if (!cacheIconos.has(clave)) {
    cacheIconos.set(
      clave,
      L.divIcon({
        html,
        className: '',
        iconSize: [tamano, tamano],
        iconAnchor: ancla || [tamano / 2, tamano / 2],
        popupAnchor: [0, -tamano / 2],
      })
    );
  }
  return cacheIconos.get(clave);
}

export function iconoIncidencia(tipo, clase, seleccion = false) {
  const Icono = TIPOS[tipo]?.icono;
  const svg = Icono ? renderToStaticMarkup(<Icono size={16} strokeWidth={2.4} />) : '';
  return iconoDiv(
    `inc-${tipo}-${clase}-${seleccion}`,
    `<div class="marcador ${clase} ${seleccion ? 'seleccion' : ''}">${svg}</div>`,
    30
  );
}

export function iconoPunto(tipo, estado) {
  const Icono = TIPOS_PUNTO[tipo]?.icono;
  const svg = Icono ? renderToStaticMarkup(<Icono size={16} strokeWidth={2.4} />) : '';
  return iconoDiv(`pt-${tipo}-${estado}`, `<div class="marcador-punto ${estado}">${svg}</div>`, 32, [6, 30]);
}

export const iconoYo = () => iconoDiv('yo', '<div class="marcador-yo"></div>', 18);

export function MapaBase({ centro, zoom = 15, children, alClic, className = '', etiqueta = 'Mapa de la comunidad' }) {
  return (
    <div className={`mapa ${className}`} role="region" aria-label={etiqueta}>
      <MapContainer center={[centro.lat, centro.lng]} zoom={zoom} zoomSnap={0.25} zoomDelta={0.5} scrollWheelZoom zoomControl>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        {alClic && <ClicEnMapa alClic={alClic} />}
        {children}
      </MapContainer>
    </div>
  );
}

function ClicEnMapa({ alClic }) {
  useMapEvents({ click: (e) => alClic({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

// Ajusta la vista para que se vean todos los sectores la primera vez.
export function AjustarA({ poligonos, relleno = 24, rellenoInferior = null }) {
  const map = useMap();
  const clave = useMemo(() => JSON.stringify(poligonos?.map((p) => p[0]) || []), [poligonos]);
  useEffect(() => {
    if (!poligonos?.length) return;
    const limites = L.latLngBounds(poligonos.flat());
    if (!limites.isValid()) return;
    map.invalidateSize({ animate: false });
    map.fitBounds(limites, {
      paddingTopLeft: [relleno, relleno],
      paddingBottomRight: [relleno, rellenoInferior ?? relleno],
      animate: false,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, rellenoInferior]);
  return null;
}

// Centra el mapa en un punto cuando cambia (por ejemplo, al elegir una incidencia).
export function VolarA({ punto, zoom }) {
  const map = useMap();
  useEffect(() => {
    // Sin animación: evita el error de Leaflet cuando el mapa se desmonta a mitad de un zoom animado.
    if (punto) map.setView([punto.lat, punto.lng], zoom || Math.max(map.getZoom(), 16), { animate: false });
  }, [punto?.lat, punto?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

// Recalcula el tamaño si el contenedor cambia (paneles que se abren y cierran).
export function RecalcularTamano({ dep }) {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize({ animate: false }), 150);
    return () => clearTimeout(t);
  }, [dep, map]);
  return null;
}

const ESTILO_CALIDAD = {
  ok: { color: '#2e7d46', fillColor: '#2e7d46', fillOpacity: 0.06 },
  precaucion: { color: '#b57f00', fillColor: '#e3a008', fillOpacity: 0.16 },
  riesgo: { color: '#c42b2b', fillColor: '#c42b2b', fillOpacity: 0.16 },
  sin_datos: { color: '#6c7f89', fillColor: '#8796a0', fillOpacity: 0.05 },
};
const ESTILO_NIVEL = {
  normal: { color: '#6c7f89', fillColor: '#8796a0', fillOpacity: 0.04 },
  moderado: { color: '#c2703f', fillColor: '#efa06e', fillOpacity: 0.22 },
  alto: { color: '#b4501f', fillColor: '#da6331', fillOpacity: 0.28 },
  critico: { color: '#7f1f12', fillColor: '#a82a1a', fillOpacity: 0.34 },
};

export function CapaSectores({ sectores, colorearPor = 'calidad', onClick, mostrarNombre = true }) {
  return sectores.map((s) => {
    const base =
      colorearPor === 'nivel'
        ? ESTILO_NIVEL[s.nivel] || ESTILO_NIVEL.normal
        : ESTILO_CALIDAD[s.calidad] || ESTILO_CALIDAD.sin_datos;
    return (
      <Polygon
        key={s.id}
        positions={s.poligono}
        pathOptions={{ ...base, weight: 1.5 }}
        eventHandlers={onClick ? { click: () => onClick(s) } : undefined}
      >
        {mostrarNombre && (
          <Tooltip direction="center" permanent={false} sticky>
            {s.nombre}
          </Tooltip>
        )}
      </Polygon>
    );
  });
}

export function MarcadorIncidencia({ inc, seleccionada, onClick, popup }) {
  const clase = inc.estado === 'resuelta' ? 'resuelta' : inc.prioridad_efectiva;
  return (
    <Marker
      position={[inc.lat, inc.lng]}
      icon={iconoIncidencia(inc.tipo, clase, seleccionada)}
      zIndexOffset={seleccionada ? 1000 : 0}
      eventHandlers={onClick ? { click: () => onClick(inc) } : undefined}
      title={`${inc.codigo}: ${TIPOS[inc.tipo]?.nombre}`}
    >
      {popup && <Popup>{popup}</Popup>}
    </Marker>
  );
}

export function MarcadorPunto({ punto, onClick, popup }) {
  return (
    <Marker
      position={[punto.lat, punto.lng]}
      icon={iconoPunto(punto.tipo, punto.estado)}
      eventHandlers={onClick ? { click: () => onClick(punto) } : undefined}
      title={punto.nombre}
    >
      {popup && <Popup>{popup}</Popup>}
    </Marker>
  );
}

export function LeyendaCalidad() {
  return (
    <div className="leyenda-mapa" aria-label="Leyenda del mapa">
      <span>
        <i style={{ background: 'var(--ok)' }} /> Agua segura
      </span>
      <span>
        <i style={{ background: '#b57f00' }} /> Precaución
      </span>
      <span>
        <i style={{ background: 'var(--riesgo)' }} /> No segura
      </span>
      <span>
        <i style={{ background: 'var(--neutro)' }} /> Sin medición reciente
      </span>
    </div>
  );
}

export function LeyendaPrioridad() {
  return (
    <div className="leyenda-mapa" aria-label="Leyenda de incidencias">
      <span>
        <i style={{ background: 'var(--riesgo)' }} /> Prioridad alta
      </span>
      <span>
        <i style={{ background: '#b57f00' }} /> Media
      </span>
      <span>
        <i style={{ background: 'var(--agua)' }} /> Baja
      </span>
      <span>
        <i style={{ background: 'var(--ok)' }} /> Resuelta
      </span>
    </div>
  );
}
