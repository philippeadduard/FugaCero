// Lectura y escritura de la configuración editable (metas y umbrales) guardada en la base de datos.
import { CONFIG_INICIAL } from '../config.js';

export function leerConfig(db, clave) {
  const fila = db.get('SELECT valor FROM configuracion WHERE clave = ?', [clave]);
  const base = structuredClone(CONFIG_INICIAL[clave] ?? {});
  if (!fila) return base;
  try {
    return { ...base, ...JSON.parse(fila.valor) };
  } catch {
    return base;
  }
}

export function guardarConfig(db, clave, valor) {
  db.run('INSERT INTO configuracion (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor', [
    clave,
    JSON.stringify(valor),
  ]);
  return leerConfig(db, clave);
}
