// Utilidades geográficas simples (sin dependencias).

// Distancia en metros entre dos coordenadas (fórmula de haversine).
export function distanciaMetros(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const rad = (g) => (g * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// ¿El punto está dentro del polígono? (polígono = [[lat, lng], ...])
export function puntoEnPoligono(lat, lng, poligono) {
  let dentro = false;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const [yi, xi] = poligono[i];
    const [yj, xj] = poligono[j];
    const cruza = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (cruza) dentro = !dentro;
  }
  return dentro;
}

// Distancia aproximada (m) desde un punto al borde de un polígono.
function distanciaABorde(lat, lng, poligono) {
  const kLat = 111320;
  const kLng = 111320 * Math.cos((lat * Math.PI) / 180);
  const px = lng * kLng;
  const py = lat * kLat;
  let min = Infinity;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const ax = poligono[j][1] * kLng;
    const ay = poligono[j][0] * kLat;
    const bx = poligono[i][1] * kLng;
    const by = poligono[i][0] * kLat;
    const dx = bx - ax;
    const dy = by - ay;
    const largo2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / largo2));
    const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    if (d < min) min = d;
  }
  return min;
}

const poligonoDe = (s) => (typeof s.poligono === 'string' ? JSON.parse(s.poligono) : s.poligono);

// Sector que contiene el punto; si ninguno lo contiene, el más cercano dentro de `toleranciaM`.
export function sectorDePunto(sectores, lat, lng, toleranciaM = 400) {
  for (const s of sectores) {
    if (puntoEnPoligono(lat, lng, poligonoDe(s))) return s;
  }
  let mejor = null;
  let mejorDist = Infinity;
  for (const s of sectores) {
    const d = distanciaABorde(lat, lng, poligonoDe(s));
    if (d < mejorDist) {
      mejorDist = d;
      mejor = s;
    }
  }
  return mejorDist <= toleranciaM ? mejor : null;
}
