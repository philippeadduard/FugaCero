// Reduce la foto del celular antes de subirla (máx. 1600 px, JPEG): sube más rápido con datos móviles.
export async function prepararFoto(archivo, ladoMax = 1600, calidad = 0.82) {
  if (!archivo || !archivo.type?.startsWith('image/')) return archivo;
  try {
    const imagen = await createImageBitmap(archivo);
    const escala = Math.min(1, ladoMax / Math.max(imagen.width, imagen.height));
    if (escala === 1 && archivo.size < 1.5 * 1024 * 1024 && archivo.type === 'image/jpeg') return archivo;
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(imagen.width * escala);
    lienzo.height = Math.round(imagen.height * escala);
    lienzo.getContext('2d').drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    const blob = await new Promise((ok) => lienzo.toBlob(ok, 'image/jpeg', calidad));
    if (!blob) return archivo;
    return new File([blob], 'foto.jpg', { type: 'image/jpeg' });
  } catch {
    // Formatos que el navegador no puede leer (por ejemplo HEIC en algunos equipos): se envía tal cual.
    return archivo;
  }
}
