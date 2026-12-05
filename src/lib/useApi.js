// Hook para leer datos de la API con estado de carga, error, recarga y consulta periódica opcional.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

export function useApi(ruta, { cadaSegundos = 0, activo = true } = {}) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  const [cargando, setCargando] = useState(Boolean(ruta && activo));
  const control = useRef(null);

  const cargar = useCallback(
    async ({ silencioso = false } = {}) => {
      if (!ruta || !activo) return;
      control.current?.abort();
      const c = new AbortController();
      control.current = c;
      if (!silencioso) setCargando(true);
      try {
        const r = await api(ruta, { signal: c.signal });
        setDatos(r);
        setError(null);
      } catch (err) {
        if (err.name !== 'AbortError') setError(err);
      } finally {
        if (control.current === c) setCargando(false);
      }
    },
    [ruta, activo]
  );

  useEffect(() => {
    cargar();
    return () => control.current?.abort();
  }, [cargar]);

  useEffect(() => {
    if (!cadaSegundos || !activo) return undefined;
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') cargar({ silencioso: true });
    }, cadaSegundos * 1000);
    return () => clearInterval(id);
  }, [cadaSegundos, cargar, activo]);

  return { datos, error, cargando, recargar: cargar, setDatos };
}
