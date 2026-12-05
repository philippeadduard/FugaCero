// Subida de fotos (HU1 y HU4) con multer.
import fs from 'node:fs';
import crypto from 'node:crypto';
import multer from 'multer';
import { HttpError } from './validar.js';

const EXTENSIONES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

export function crearSubida(carpeta) {
  fs.mkdirSync(carpeta, { recursive: true });
  return multer({
    storage: multer.diskStorage({
      destination: carpeta,
      // Nombre aleatorio: las fotos no se pueden adivinar ni pisar entre sí.
      filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${EXTENSIONES[file.mimetype]}`),
    }),
    limits: { fileSize: 8 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, cb) => {
      if (EXTENSIONES[file.mimetype]) cb(null, true);
      else cb(new HttpError(400, 'La foto debe ser JPG, PNG o WEBP.'));
    },
  });
}

// Borra el archivo subido si la petición falla después de guardarlo.
export function descartarArchivo(file) {
  if (file?.path) fs.unlink(file.path, () => {});
}
