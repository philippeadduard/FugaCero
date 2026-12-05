// Sesión del usuario (token + datos) disponible en toda la app.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, cuandoExpireSesion, guardarSesion, leerSesion } from './api.js';

const ContextoSesion = createContext(null);

export const RUTA_INICIO = {
  vecino: '/vecino',
  operador: '/operador',
  cuadrilla: '/cuadrilla',
  municipio: '/municipio',
};

export function ProveedorSesion({ children }) {
  const [sesion, setSesion] = useState(() => leerSesion());

  const actualizar = useCallback((nueva) => {
    guardarSesion(nueva);
    setSesion(nueva);
  }, []);

  const entrar = useCallback(
    async (email, password) => {
      const r = await api('/auth/login', { method: 'POST', body: { email, password } });
      actualizar(r);
      return r.usuario;
    },
    [actualizar]
  );

  const registrar = useCallback(
    async (datos) => {
      const r = await api('/auth/registro', { method: 'POST', body: datos });
      actualizar(r);
      return r.usuario;
    },
    [actualizar]
  );

  const salir = useCallback(() => actualizar(null), [actualizar]);

  const refrescarUsuario = useCallback(async () => {
    const r = await api('/auth/yo');
    const actual = leerSesion();
    if (actual) actualizar({ ...actual, usuario: r.usuario });
    return r.usuario;
  }, [actualizar]);

  useEffect(() => {
    cuandoExpireSesion(() => actualizar(null));
  }, [actualizar]);

  // Al abrir la app se valida que el token siga vigente.
  useEffect(() => {
    if (sesion?.token) refrescarUsuario().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const valor = useMemo(
    () => ({ usuario: sesion?.usuario || null, token: sesion?.token || null, entrar, registrar, salir, refrescarUsuario }),
    [sesion, entrar, registrar, salir, refrescarUsuario]
  );
  return <ContextoSesion.Provider value={valor}>{children}</ContextoSesion.Provider>;
}

export const useSesion = () => useContext(ContextoSesion);
