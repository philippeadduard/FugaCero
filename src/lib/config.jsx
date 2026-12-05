// Configuración pública (comunidad, metas y umbrales) y título de la página.
import { createContext, useContext, useEffect, useState } from 'react';
import { useApi } from './useApi.js';

const ContextoConfig = createContext(null);

export function ProveedorConfig({ children }) {
  const { datos, recargar } = useApi('/config');
  const valor = {
    comunidad: datos?.comunidad || { nombre: 'la comunidad', centro: { lat: -33.8075, lng: -70.7405 } },
    metas: datos?.metas || { horasAtencionFuga: 4, reduccionAguaPerdidaPct: 40, horasLineaBase: 8, caudalLitrosMinuto: {} },
    umbrales: datos?.umbrales || { turbidezMax: 2, turbidezRiesgo: 4, cloroMin: 0.2, cloroMax: 2 },
    listo: Boolean(datos),
    recargar,
  };
  return <ContextoConfig.Provider value={valor}>{children}</ContextoConfig.Provider>;
}

export const useConfig = () => useContext(ContextoConfig);

const ContextoTitulo = createContext({ titulo: '', setTitulo: () => {} });

export function ProveedorTitulo({ children }) {
  const [titulo, setTitulo] = useState('');
  return <ContextoTitulo.Provider value={{ titulo, setTitulo }}>{children}</ContextoTitulo.Provider>;
}

export function useTitulo(texto) {
  const { setTitulo } = useContext(ContextoTitulo);
  useEffect(() => {
    setTitulo(texto);
    document.title = texto ? `${texto} · FugaCero` : 'FugaCero';
  }, [texto, setTitulo]);
}

export const useTituloActual = () => useContext(ContextoTitulo).titulo;
