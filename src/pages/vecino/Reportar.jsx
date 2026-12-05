// HU1: reportar una fuga (o un corte, agua turbia, baja presión) con foto y ubicación GPS.
// Antes de enviar, se buscan reportes iguales cerca para confirmarlos en vez de duplicarlos (HU8).
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, CheckCircle2, Trash2, Users } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useConfig, useTitulo } from '../../lib/config.jsx';
import { MAGNITUDES, TIPOS } from '../../lib/etiquetas.js';
import { hace } from '../../lib/formato.js';
import { prepararFoto } from '../../lib/foto.js';
import { sectorDe } from '../../lib/geo.js';
import { useApi } from '../../lib/useApi.js';
import { PasosReporte } from '../../components/Bloques.jsx';
import SelectorUbicacion from '../../components/SelectorUbicacion.jsx';
import { Cargando, EstadoChip, IconoTipo, useAccion } from '../../components/Ui.jsx';

export default function Reportar() {
  useTitulo('Reportar un problema');
  const { comunidad } = useConfig();
  const { datos: sectores } = useApi('/sectores');
  const [tipo, setTipo] = useState('');
  const [magnitud, setMagnitud] = useState('mediana');
  const [foto, setFoto] = useState(null);
  const [vista, setVista] = useState(null);
  const [ubicacion, setUbicacion] = useState(null);
  const [referencia, setReferencia] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [cercanas, setCercanas] = useState([]);
  const [ignorarCercanas, setIgnorarCercanas] = useState(false);
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [creado, setCreado] = useState(null);
  const [confirmado, setConfirmado] = useState(null);
  const [ejecutar, ocupado] = useAccion();
  const entradaFoto = useRef(null);

  // Busca reportes abiertos del mismo tipo a menos de 150 m.
  useEffect(() => {
    if (!ubicacion || !tipo) return;
    const c = new AbortController();
    api(`/incidencias/cercanas?lat=${ubicacion.lat}&lng=${ubicacion.lng}&radio=150`, { signal: c.signal })
      .then((r) => setCercanas(r.items.filter((i) => i.tipo === tipo && !i.es_propia)))
      .catch(() => {});
    return () => c.abort();
  }, [ubicacion, tipo]);

  useEffect(() => () => vista && URL.revokeObjectURL(vista), [vista]);

  async function elegirFoto(e) {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    const lista = await prepararFoto(archivo);
    setFoto(lista);
    setVista(URL.createObjectURL(lista));
  }

  function quitarFoto() {
    setFoto(null);
    setVista(null);
    if (entradaFoto.current) entradaFoto.current.value = '';
  }

  const sector = ubicacion && sectores ? sectorDe(sectores.items, ubicacion.lat, ubicacion.lng) : null;
  const conY = (lista) => (lista.length > 1 ? `${lista.slice(0, -1).join(', ')} y ${lista[lista.length - 1]}` : lista[0]);
  const faltantes = [];
  if (!tipo) faltantes.push('el tipo de problema');
  if (tipo === 'fuga' && !foto) faltantes.push('una foto de la fuga');
  if (!ubicacion || !sector) faltantes.push('la ubicación');

  async function enviar(e) {
    e.preventDefault();
    if (faltantes.length) {
      setError(`Falta ${conY(faltantes)}.`);
      return;
    }
    setError(null);
    setEnviando(true);
    try {
      const form = new FormData();
      form.append('tipo', tipo);
      if (tipo === 'fuga') form.append('magnitud', magnitud);
      form.append('lat', ubicacion.lat);
      form.append('lng', ubicacion.lng);
      if (referencia) form.append('referencia', referencia);
      if (descripcion) form.append('descripcion', descripcion);
      if (foto) form.append('foto', foto, 'foto.jpg');
      const r = await api('/incidencias', { method: 'POST', form });
      setCreado(r);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err.message);
    } finally {
      setEnviando(false);
    }
  }

  async function confirmarExistente(inc) {
    const r = await ejecutar(
      () => api(`/incidencias/${inc.id}/validar`, { method: 'POST', body: { tipo: 'confirma_reporte' } }),
      'Gracias. Sumaste tu confirmación al reporte.'
    );
    if (r) setConfirmado(r);
  }

  if (creado || confirmado) {
    const inc = creado || confirmado;
    return (
      <div className="filas" style={{ gap: '1.2rem' }}>
        <div className="panel panel-cuerpo filas" style={{ justifyItems: 'start' }}>
          <CheckCircle2 size={40} style={{ color: 'var(--ok)' }} aria-hidden="true" />
          <h1 style={{ fontSize: 'var(--t-xl)' }}>{creado ? 'Reporte enviado' : 'Confirmación enviada'}</h1>
          <p>
            {creado
              ? `Tu reporte ${inc.codigo} llegó al operador de ${comunidad.nombre}. Te avisaremos cuando una cuadrilla lo tome y cuando el agua vuelva.`
              : `Confirmaste el reporte ${inc.codigo}. Con más confirmaciones, el operador lo atiende antes.`}
          </p>
          <div style={{ width: '100%' }}>
            <PasosReporte estado={inc.estado} />
          </div>
          <div className="acciones-fila">
            <Link to={`/vecino/reportes${creado ? `?incidencia=${inc.id}` : ''}`} className="boton boton-primario">
              Ver mis reportes
            </Link>
            <Link to="/vecino" className="boton">
              Volver al inicio
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!sectores) return <Cargando />;

  return (
    <form className="filas" style={{ gap: '1.4rem' }} onSubmit={enviar} noValidate>
      <div className="titulo-pagina">
        <h1>Reportar un problema</h1>
        <p>Con foto y ubicación la cuadrilla encuentra el lugar más rápido.</p>
      </div>

      <fieldset className="seccion" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="etiqueta" style={{ fontSize: 'var(--t-l)', fontWeight: 750, marginBottom: '0.6rem' }}>
          ¿Qué está pasando?
        </legend>
        <div className="opciones">
          {Object.entries(TIPOS).map(([clave, t]) => {
            const Icono = t.icono;
            return (
              <label key={clave} className="opcion">
                <input type="radio" name="tipo" value={clave} checked={tipo === clave} onChange={() => setTipo(clave)} />
                <strong>
                  <Icono size={20} aria-hidden="true" /> {t.nombre}
                </strong>
                <span>{t.ayuda}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {tipo === 'fuga' && (
        <fieldset className="seccion" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="etiqueta" style={{ fontSize: 'var(--t-l)', fontWeight: 750, marginBottom: '0.6rem' }}>
            ¿Qué tan grande es?
          </legend>
          <div className="opciones">
            {Object.entries(MAGNITUDES).map(([clave, m]) => (
              <label key={clave} className="opcion">
                <input
                  type="radio"
                  name="magnitud"
                  value={clave}
                  checked={magnitud === clave}
                  onChange={() => setMagnitud(clave)}
                />
                <strong>{m.nombre}</strong>
                <span>{m.ayuda}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <section className="seccion">
        <h2 style={{ fontSize: 'var(--t-l)' }}>Foto{tipo === 'fuga' ? '' : ' (opcional)'}</h2>
        {vista ? (
          <div className="vista-previa">
            <img src={vista} alt="Foto que vas a enviar" />
            <button type="button" className="boton" onClick={quitarFoto} style={{ position: 'absolute', top: 8, right: 8 }}>
              <Trash2 size={16} /> Quitar
            </button>
          </div>
        ) : (
          <label className="cargar-foto">
            <Camera size={30} aria-hidden="true" />
            <strong>Tomar o subir una foto</strong>
            <span className="pequeno">
              {tipo === 'fuga' ? 'Obligatoria para fugas.' : 'Ayuda a la cuadrilla a preparar la reparación.'}
            </span>
            <input
              ref={entradaFoto}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={elegirFoto}
              className="sr-only"
            />
          </label>
        )}
      </section>

      <section className="seccion">
        <h2 style={{ fontSize: 'var(--t-l)' }}>¿Dónde?</h2>
        <SelectorUbicacion sectores={sectores.items} centro={comunidad.centro} valor={ubicacion} onCambio={setUbicacion} />
        <div className="campo">
          <label htmlFor="referencia">Dirección o referencia</label>
          <input
            id="referencia"
            className="entrada"
            value={referencia}
            onChange={(e) => setReferencia(e.target.value)}
            maxLength={200}
            placeholder="Ej.: Calle Los Aromos 1180, frente al almacén"
          />
        </div>
      </section>

      {cercanas.length > 0 && !ignorarCercanas && (
        <section className="panel" aria-live="polite">
          <div className="panel-cabeza">
            <h2 style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <Users size={20} aria-hidden="true" /> ¿Es alguno de estos?
            </h2>
          </div>
          <div className="panel-cuerpo filas">
            <p className="pequeno secundario">
              Ya hay {cercanas.length === 1 ? 'un reporte' : `${cercanas.length} reportes`} de {TIPOS[tipo].nombre.toLowerCase()}{' '}
              muy cerca. Si es el mismo problema, confírmalo: así sube su prioridad y no se duplica el trabajo.
            </p>
            {cercanas.map((i) => (
              <div key={i.id} className="ficha" style={{ cursor: 'default' }}>
                <div className="ficha-arriba">
                  <span className="ficha-titulo">
                    <IconoTipo tipo={i.tipo} /> {TIPOS[i.tipo].nombre}
                  </span>
                  <EstadoChip estado={i.estado} />
                </div>
                <span className="ficha-lugar">
                  A {i.distancia_m} m de tu punto{i.referencia ? `, ${i.referencia}` : ''}. Reportado {hace(i.created_at)},{' '}
                  {i.confirmaciones} {i.confirmaciones === 1 ? 'confirmación' : 'confirmaciones'}.
                </span>
                <div className="acciones-fila">
                  {i.mis_validaciones?.includes('confirma_reporte') ? (
                    <span className="chip ok">Ya lo confirmaste</span>
                  ) : (
                    <button
                      type="button"
                      className="boton boton-primario"
                      disabled={ocupado}
                      onClick={() => confirmarExistente(i)}
                    >
                      Sí, es este. Confirmar
                    </button>
                  )}
                </div>
              </div>
            ))}
            <button type="button" className="boton" onClick={() => setIgnorarCercanas(true)}>
              No, es otro problema
            </button>
          </div>
        </section>
      )}

      <section className="seccion">
        <div className="campo">
          <label htmlFor="descripcion">Algo más que debamos saber (opcional)</label>
          <textarea
            id="descripcion"
            className="entrada"
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            maxLength={500}
            placeholder="Desde cuándo pasa, si hay agua corriendo por la calle, si afecta a más casas…"
          />
        </div>
      </section>

      {error && (
        <p className="error-form" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="boton boton-primario boton-grande boton-bloque" disabled={enviando}>
        {enviando ? 'Enviando reporte…' : 'Enviar reporte'}
      </button>
      {faltantes.length > 0 && (
        <p className="pequeno secundario" style={{ marginTop: '-0.8rem' }}>
          Falta {conY(faltantes)}.
        </p>
      )}
    </form>
  );
}
