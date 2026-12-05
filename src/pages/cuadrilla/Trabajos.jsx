// HU4: la cuadrilla ve sus trabajos, inicia la reparación y confirma el agua restablecida.
import { useMemo, useRef, useState } from 'react';
import { Camera, CheckCircle2, Hammer, ListChecks, Navigation } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useSesion } from '../../lib/auth.jsx';
import { useConfig, useTitulo } from '../../lib/config.jsx';
import { TIPOS } from '../../lib/etiquetas.js';
import { hace, hora } from '../../lib/formato.js';
import { prepararFoto } from '../../lib/foto.js';
import { enlaceRuta } from '../../lib/geo.js';
import { useApi } from '../../lib/useApi.js';
import DetalleIncidencia from '../../components/DetalleIncidencia.jsx';
import { useDetalle } from '../vecino/MisReportes.jsx';
import {
  Cajon,
  Cargando,
  EstadoChip,
  ErrorCaja,
  IconoTipo,
  Modal,
  Plazo,
  Prioridad,
  Vacio,
  useAccion,
} from '../../components/Ui.jsx';

const PESO = { alta: 0, media: 1, baja: 2 };

function ConfirmarRestablecido({ inc, onCerrar, alTerminar }) {
  const [nota, setNota] = useState('');
  const [foto, setFoto] = useState(null);
  const [vista, setVista] = useState(null);
  const [ejecutar, ocupado] = useAccion();
  const entrada = useRef(null);

  async function enviar(e) {
    e.preventDefault();
    const form = new FormData();
    if (nota) form.append('nota', nota);
    if (foto) form.append('foto', foto, 'cierre.jpg');
    const r = await ejecutar(
      () => api(`/incidencias/${inc.id}/resolver`, { method: 'POST', form }),
      `${inc.codigo} cerrada. Avisamos a los vecinos.`
    );
    if (r) alTerminar(r);
  }

  return (
    <Modal titulo={`Confirmar agua restablecida en ${inc.codigo}`} onCerrar={onCerrar}>
      <form className="filas" onSubmit={enviar}>
        <p className="secundario">Al confirmar, la incidencia se cierra y se pide a los vecinos que validen la reparación.</p>
        <div className="campo">
          <label htmlFor="nota">¿Qué se hizo?</label>
          <textarea
            id="nota"
            className="entrada"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            maxLength={500}
            placeholder="Ej.: cambio de abrazadera y prueba de presión"
          />
        </div>
        {vista ? (
          <div className="vista-previa">
            <img src={vista} alt="Foto de la reparación" />
          </div>
        ) : (
          <label className="cargar-foto">
            <Camera size={26} aria-hidden="true" />
            <strong>Agregar foto de la reparación (opcional)</strong>
            <input
              ref={entrada}
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const lista = await prepararFoto(f);
                setFoto(lista);
                setVista(URL.createObjectURL(lista));
              }}
            />
          </label>
        )}
        <div className="acciones-fila">
          <button type="submit" className="boton boton-exito boton-grande" disabled={ocupado}>
            <CheckCircle2 size={20} /> {ocupado ? 'Cerrando…' : 'Confirmar agua restablecida'}
          </button>
          <button type="button" className="boton boton-grande" onClick={onCerrar}>
            Cancelar
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function Trabajos() {
  useTitulo('Mis trabajos');
  const { usuario } = useSesion();
  const { metas } = useConfig();
  const activos = useApi('/incidencias?estado=asignada,en_reparacion&por_pagina=100', { cadaSegundos: 30 });
  const inicioHoy = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.toISOString();
  }, []);
  const hechos = useApi(`/incidencias?estado=resuelta&desde=${encodeURIComponent(inicioHoy)}&por_pagina=50`);
  const { detalle, setDetalle, abrir, cerrar } = useDetalle();
  const [cerrando, setCerrando] = useState(null);
  const [ejecutar, ocupado] = useAccion();

  const lista = useMemo(
    () =>
      [...(activos.datos?.items || [])].sort(
        (a, b) => PESO[a.prioridad_efectiva] - PESO[b.prioridad_efectiva] || a.created_at.localeCompare(b.created_at)
      ),
    [activos.datos]
  );

  async function iniciar(inc) {
    const r = await ejecutar(
      () => api(`/incidencias/${inc.id}/iniciar`, { method: 'POST' }),
      'Reparación iniciada. Avisamos al vecino.'
    );
    if (r) {
      activos.recargar({ silencioso: true });
      if (detalle?.id === r.id) setDetalle(r);
    }
  }

  function terminado(r) {
    setCerrando(null);
    activos.recargar({ silencioso: true });
    hechos.recargar({ silencioso: true });
    if (detalle?.id === r.id) setDetalle(r);
  }

  const acciones = (inc) => (
    <div className="acciones-fila">
      {inc.estado === 'asignada' && (
        <button type="button" className="boton boton-primario" disabled={ocupado} onClick={() => iniciar(inc)}>
          <Hammer size={18} /> Iniciar reparación
        </button>
      )}
      <button
        type="button"
        className={`boton ${inc.estado === 'en_reparacion' ? 'boton-exito' : ''}`}
        onClick={() => setCerrando(inc)}
      >
        <CheckCircle2 size={18} /> Agua restablecida
      </button>
      <a className="boton boton-fantasma" href={enlaceRuta(inc.lat, inc.lng)} target="_blank" rel="noreferrer">
        <Navigation size={18} /> Cómo llegar
      </a>
    </div>
  );

  return (
    <>
      <div className="titulo-pagina">
        <h1>{usuario?.nombre}</h1>
        <p>
          {lista.length === 0
            ? 'No tienes trabajos pendientes.'
            : `${lista.length} ${lista.length === 1 ? 'trabajo pendiente' : 'trabajos pendientes'}, ordenados por prioridad.`}
        </p>
      </div>
      <ErrorCaja error={activos.error} onReintentar={activos.recargar} />
      {activos.cargando && !activos.datos ? (
        <Cargando />
      ) : lista.length === 0 ? (
        <Vacio icono={ListChecks} titulo="Todo al día">
          Cuando el operador te asigne un trabajo, aparecerá aquí y en la campana.
        </Vacio>
      ) : (
        <div className="lista-fichas">
          {lista.map((inc) => (
            <article key={inc.id} className={`ficha ${inc.prioridad_efectiva}`} style={{ cursor: 'default' }}>
              <div className="ficha-arriba">
                <span className="ficha-titulo">
                  <IconoTipo tipo={inc.tipo} /> {TIPOS[inc.tipo].nombre}
                </span>
                <span className="ficha-codigo">{inc.codigo}</span>
              </div>
              <span className="ficha-lugar">
                <strong>{inc.referencia || 'Sin referencia'}</strong>, {inc.sector_nombre}
                {inc.descripcion ? `. ${inc.descripcion}` : ''}
              </span>
              <div className="acciones-fila" style={{ alignItems: 'center' }}>
                <EstadoChip estado={inc.estado} />
                <Prioridad valor={inc.prioridad_efectiva} />
              </div>
              <Plazo horas={inc.horas_transcurridas} meta={metas.horasAtencionFuga} />
              {acciones(inc)}
              <button
                type="button"
                className="boton boton-fantasma"
                style={{ justifySelf: 'start' }}
                onClick={() => abrir(inc.id)}
              >
                Ver foto y detalle
              </button>
            </article>
          ))}
        </div>
      )}

      <section className="seccion">
        <div className="seccion-cabeza">
          <h2>Cerrados hoy</h2>
          <p>{(hechos.datos?.total ?? 0) === 1 ? '1 trabajo' : `${hechos.datos?.total ?? 0} trabajos`}</p>
        </div>
        {(hechos.datos?.items || []).map((inc) => (
          <button key={inc.id} type="button" className="ficha cerrada" onClick={() => abrir(inc.id)}>
            <div className="ficha-arriba">
              <span className="ficha-titulo">
                <IconoTipo tipo={inc.tipo} /> {TIPOS[inc.tipo].nombre}
              </span>
              <span className="ficha-codigo">{inc.codigo}</span>
            </div>
            <span className="ficha-lugar">
              {inc.referencia}, {inc.sector_nombre}. Cerrado a las {hora(inc.resuelta_at)}, {hace(inc.resuelta_at)}.
            </span>
          </button>
        ))}
      </section>

      {detalle && (
        <Cajon titulo={`Trabajo ${detalle.codigo}`} onCerrar={cerrar}>
          <DetalleIncidencia inc={detalle} meta={metas.horasAtencionFuga} mostrarContacto>
            {detalle.abierta && acciones(detalle)}
          </DetalleIncidencia>
        </Cajon>
      )}
      {cerrando && <ConfirmarRestablecido inc={cerrando} onCerrar={() => setCerrando(null)} alTerminar={terminado} />}
    </>
  );
}
