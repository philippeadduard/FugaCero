// HU3: panel técnico de incidencias. El operador ve, prioriza y asigna (HU7);
// también descarta duplicados, reabre si la comunidad dice que persiste (HU8) y publica avisos de corte (HU2).
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Megaphone, RotateCcw, Search, XCircle } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useConfig, useTitulo } from '../../lib/config.jsx';
import { PRIORIDADES, TIPOS } from '../../lib/etiquetas.js';
import { hace } from '../../lib/formato.js';
import { useApi } from '../../lib/useApi.js';
import DetalleIncidencia from '../../components/DetalleIncidencia.jsx';
import { AjustarA, CapaSectores, LeyendaPrioridad, MapaBase, MarcadorIncidencia, VolarA } from '../../components/Mapa.jsx';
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
import { useDetalle } from '../vecino/MisReportes.jsx';

const PESO = { alta: 0, media: 1, baja: 2 };
const VISTAS = [
  { clave: 'abiertas', nombre: 'Abiertas' },
  { clave: 'reportada', nombre: 'Sin asignar' },
  { clave: 'en_reparacion', nombre: 'En reparación' },
  { clave: 'resuelta', nombre: 'Resueltas (48 h)' },
];

function AvisoCorte({ inc, onCerrar }) {
  const [ejecutar, ocupado] = useAccion();
  const [titulo, setTitulo] = useState(`Corte imprevisto en ${inc.sector_nombre}`);
  const [mensaje, setMensaje] = useState(
    `${inc.referencia ? `Problema en ${inc.referencia}. ` : ''}Una cuadrilla está trabajando para reponer el suministro. Te avisaremos cuando vuelva el agua.`
  );
  return (
    <Modal titulo="Avisar corte a los vecinos" onCerrar={onCerrar}>
      <form
        className="filas"
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await ejecutar(
            () =>
              api('/avisos', {
                method: 'POST',
                body: { tipo: 'corte_imprevisto', titulo, mensaje, sector_id: inc.sector_id, incidencia_id: inc.id },
              }),
            'Aviso enviado a los vecinos del sector.'
          );
          if (r) onCerrar();
        }}
      >
        <p className="pequeno secundario">
          Se envía a los vecinos de {inc.sector_nombre}. Se cierra solo cuando la cuadrilla confirme el agua restablecida.
        </p>
        <div className="campo">
          <label htmlFor="t">Título</label>
          <input id="t" className="entrada" value={titulo} onChange={(e) => setTitulo(e.target.value)} required maxLength={120} />
        </div>
        <div className="campo">
          <label htmlFor="m">Mensaje</label>
          <textarea
            id="m"
            className="entrada"
            value={mensaje}
            onChange={(e) => setMensaje(e.target.value)}
            required
            maxLength={1000}
          />
        </div>
        <button type="submit" className="boton boton-primario" disabled={ocupado}>
          <Megaphone size={18} /> Enviar aviso
        </button>
      </form>
    </Modal>
  );
}

function AccionesOperador({ inc, cuadrillas, alCambiar }) {
  const [ejecutar, ocupado] = useAccion();
  const [cuadrilla, setCuadrilla] = useState(inc.cuadrilla_id || inc.cuadrilla_sugerida?.id || '');
  const [motivo, setMotivo] = useState('');
  const [descartando, setDescartando] = useState(false);
  const [avisando, setAvisando] = useState(false);

  const llamar = async (fn, ok) => {
    const r = await ejecutar(fn, ok);
    if (r) alCambiar(r);
    return r;
  };

  if (inc.estado === 'descartada') return null;

  if (inc.estado === 'resuelta') {
    return (
      <div className="panel panel-cuerpo filas">
        {inc.validaciones_persiste > 0 && (
          <p className="chip riesgo" style={{ whiteSpace: 'normal' }}>
            <AlertTriangle aria-hidden="true" /> {inc.validaciones_persiste}{' '}
            {inc.validaciones_persiste === 1 ? 'vecino indica' : 'vecinos indican'} que el problema persiste
          </p>
        )}
        <button
          type="button"
          className="boton"
          disabled={ocupado}
          onClick={() =>
            llamar(
              () => api(`/incidencias/${inc.id}/reabrir`, { method: 'POST', body: {} }),
              `${inc.codigo} reabierta y devuelta a ${inc.cuadrilla_nombre || 'la cola'}.`
            )
          }
        >
          <RotateCcw size={18} /> Reabrir incidencia
        </button>
      </div>
    );
  }

  return (
    <div className="panel panel-cuerpo filas">
      <div className="filas" style={{ gap: '0.4rem' }}>
        <span className="etiqueta">Prioridad</span>
        <div className="segmentos" role="group" aria-label="Prioridad">
          {Object.entries(PRIORIDADES).map(([clave, p]) => (
            <button
              key={clave}
              type="button"
              aria-pressed={inc.prioridad === clave}
              disabled={ocupado}
              onClick={() =>
                llamar(
                  () => api(`/incidencias/${inc.id}/prioridad`, { method: 'PATCH', body: { prioridad: clave } }),
                  `Prioridad ${p.nombre.toLowerCase()} para ${inc.codigo}.`
                )
              }
            >
              {p.nombre}
            </button>
          ))}
        </div>
        {!inc.prioridad && <span className="mini secundario">Sugerida: {inc.prioridad_sugerida}. Se fija al asignar.</span>}
      </div>

      <div className="campo">
        <label htmlFor="cuadrilla">{inc.cuadrilla_id ? 'Reasignar a' : 'Asignar a'}</label>
        <div className="acciones-fila" style={{ flexWrap: 'nowrap' }}>
          <select id="cuadrilla" className="entrada" value={cuadrilla} onChange={(e) => setCuadrilla(Number(e.target.value))}>
            <option value="">Elige una cuadrilla</option>
            {cuadrillas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre} ({c.activas} {c.activas === 1 ? 'trabajo' : 'trabajos'})
                {inc.cuadrilla_sugerida?.id === c.id ? ', sugerida' : ''}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="boton boton-primario"
            disabled={ocupado || !cuadrilla || cuadrilla === inc.cuadrilla_id}
            onClick={() =>
              llamar(
                () => api(`/incidencias/${inc.id}/asignar`, { method: 'POST', body: { cuadrilla_id: cuadrilla } }),
                `${inc.codigo} asignada. La cuadrilla ya recibió el aviso.`
              )
            }
          >
            {inc.cuadrilla_id ? 'Reasignar' : 'Asignar'}
          </button>
        </div>
        {inc.cuadrilla_sugerida && (
          <span className="ayuda">Sugerida por cercanía a la zona y carga de trabajo: {inc.cuadrilla_sugerida.nombre}.</span>
        )}
      </div>

      <div className="acciones-fila">
        {(inc.tipo === 'corte' || inc.tipo === 'agua_turbia') && (
          <button type="button" className="boton" onClick={() => setAvisando(true)}>
            <Megaphone size={18} /> Avisar a los vecinos
          </button>
        )}
        {['reportada', 'asignada'].includes(inc.estado) && !descartando && (
          <button type="button" className="boton boton-peligro" onClick={() => setDescartando(true)}>
            <XCircle size={18} /> Descartar
          </button>
        )}
      </div>
      {descartando && (
        <form
          className="filas"
          onSubmit={(e) => {
            e.preventDefault();
            llamar(
              () => api(`/incidencias/${inc.id}/descartar`, { method: 'POST', body: { motivo } }),
              `${inc.codigo} descartada. Avisamos a quien reportó.`
            );
          }}
        >
          <div className="campo">
            <label htmlFor="motivo">Motivo del descarte</label>
            <input
              id="motivo"
              className="entrada"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ej.: duplicado de FC-0129"
              required
              minLength={3}
            />
          </div>
          <div className="acciones-fila">
            <button type="submit" className="boton boton-peligro" disabled={ocupado}>
              Confirmar descarte
            </button>
            <button type="button" className="boton boton-fantasma" onClick={() => setDescartando(false)}>
              Cancelar
            </button>
          </div>
        </form>
      )}
      {avisando && <AvisoCorte inc={inc} onCerrar={() => setAvisando(false)} />}
    </div>
  );
}

export default function Panel() {
  useTitulo('Panel de incidencias');
  const { comunidad, metas } = useConfig();
  const [parametros] = useSearchParams();
  const [vista, setVista] = useState('abiertas');
  const [sector, setSector] = useState(parametros.get('sector') || '');
  const [tipo, setTipo] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const hace48 = useMemo(() => new Date(Date.now() - 48 * 3600 * 1000).toISOString(), []);

  const params = new URLSearchParams({ por_pagina: '200', estado: vista });
  if (vista === 'resuelta') params.set('desde', hace48);
  if (sector) params.set('sector_id', sector);
  if (tipo) params.set('tipo', tipo);
  if (busqueda.trim()) params.set('q', busqueda.trim());
  const lista = useApi(`/incidencias?${params}`, { cadaSegundos: 20 });
  const abiertas = useApi('/incidencias?estado=abiertas&por_pagina=200', { cadaSegundos: 20 });
  const resueltasHoy = useApi(`/incidencias?estado=resuelta&desde=${encodeURIComponent(hace48)}&por_pagina=200`, {
    cadaSegundos: 60,
  });
  const { datos: cuadrillas, recargar: recargarCuadrillas } = useApi('/cuadrillas');
  const { datos: sectores } = useApi('/sectores');
  const { detalle, setDetalle, abrir, cerrar } = useDetalle();

  const items = useMemo(() => {
    const base = lista.datos?.items || [];
    if (vista === 'resuelta')
      return [...base].sort(
        (a, b) => b.validaciones_persiste - a.validaciones_persiste || b.resuelta_at.localeCompare(a.resuelta_at)
      );
    return [...base].sort(
      (a, b) =>
        PESO[a.prioridad_efectiva] - PESO[b.prioridad_efectiva] ||
        Number(b.fuera_de_plazo) - Number(a.fuera_de_plazo) ||
        a.created_at.localeCompare(b.created_at)
    );
  }, [lista.datos, vista]);

  const todasAbiertas = abiertas.datos?.items || [];
  const sinAsignar = todasAbiertas.filter((i) => i.estado === 'reportada').length;
  const fueraPlazo = todasAbiertas.filter((i) => i.fuera_de_plazo).length;
  const enReparacion = todasAbiertas.filter((i) => i.estado === 'en_reparacion').length;
  const inicioHoy = new Date();
  inicioHoy.setHours(0, 0, 0, 0);
  const resueltasDeHoy = (resueltasHoy.datos?.items || []).filter((i) => new Date(i.resuelta_at) >= inicioHoy);
  const persisten = (resueltasHoy.datos?.items || []).filter((i) => i.validaciones_persiste > 0);

  function alCambiar(r) {
    setDetalle(r);
    lista.recargar({ silencioso: true });
    abiertas.recargar({ silencioso: true });
    resueltasHoy.recargar({ silencioso: true });
    recargarCuadrillas();
  }

  return (
    <>
      <div className="indicadores">
        <button
          type="button"
          className="indicador"
          style={{ textAlign: 'left', cursor: 'pointer' }}
          onClick={() => setVista('reportada')}
        >
          <span className="valor">{sinAsignar}</span>
          <span className="etiqueta">sin asignar</span>
          <span className="detalle">Esperan prioridad y cuadrilla</span>
        </button>
        <button
          type="button"
          className={`indicador ${fueraPlazo ? 'alerta' : ''}`}
          style={{ textAlign: 'left', cursor: 'pointer' }}
          onClick={() => setVista('abiertas')}
        >
          <span className="valor">{fueraPlazo}</span>
          <span className="etiqueta">fuera de plazo</span>
          <span className="detalle">Abiertas hace más de {metas.horasAtencionFuga} h</span>
        </button>
        <button
          type="button"
          className="indicador"
          style={{ textAlign: 'left', cursor: 'pointer' }}
          onClick={() => setVista('en_reparacion')}
        >
          <span className="valor">{enReparacion}</span>
          <span className="etiqueta">en reparación</span>
          <span className="detalle">Cuadrillas trabajando ahora</span>
        </button>
        <button
          type="button"
          className="indicador"
          style={{ textAlign: 'left', cursor: 'pointer' }}
          onClick={() => setVista('resuelta')}
        >
          <span className="valor">{resueltasDeHoy.length}</span>
          <span className="etiqueta">resueltas hoy</span>
          <span className="detalle">
            {persisten.length
              ? `${persisten.length} ${persisten.length === 1 ? 'reparación reciente' : 'reparaciones recientes'} con reclamo de vecinos`
              : 'Sin reclamos de vecinos'}
          </span>
        </button>
      </div>

      <div className="filtros">
        <div className="segmentos" role="group" aria-label="Qué incidencias ver">
          {VISTAS.map((v) => (
            <button key={v.clave} type="button" aria-pressed={vista === v.clave} onClick={() => setVista(v.clave)}>
              {v.nombre}
            </button>
          ))}
        </div>
        <div className="campo">
          <label htmlFor="f-sector" className="sr-only">
            Sector
          </label>
          <select id="f-sector" className="entrada" value={sector} onChange={(e) => setSector(e.target.value)}>
            <option value="">Todos los sectores</option>
            {sectores?.items.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="f-tipo" className="sr-only">
            Tipo
          </label>
          <select id="f-tipo" className="entrada" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="">Todos los tipos</option>
            {Object.entries(TIPOS).map(([k, t]) => (
              <option key={k} value={k}>
                {t.nombre}
              </option>
            ))}
          </select>
        </div>
        <div className="campo" style={{ position: 'relative' }}>
          <label htmlFor="f-q" className="sr-only">
            Buscar
          </label>
          <input
            id="f-q"
            className="entrada"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Código o dirección"
            style={{ paddingLeft: '2rem' }}
          />
          <Search size={16} style={{ position: 'absolute', left: 10, top: 12, color: 'var(--tinta-3)' }} aria-hidden="true" />
        </div>
      </div>

      <ErrorCaja error={lista.error} onReintentar={lista.recargar} />
      <div className="panel-operador">
        <div className={`lista-fichas ${lista.cargando && lista.datos ? 'atenuado' : ''}`}>
          {lista.cargando && !lista.datos ? (
            <Cargando />
          ) : items.length === 0 ? (
            <Vacio titulo={vista === 'abiertas' ? 'No hay incidencias abiertas' : 'Nada en esta vista'}>
              Las nuevas aparecerán aquí automáticamente.
            </Vacio>
          ) : (
            items.map((inc) => (
              <button
                key={inc.id}
                type="button"
                className={`ficha ${inc.estado === 'resuelta' ? 'cerrada' : inc.prioridad_efectiva}`}
                aria-current={detalle?.id === inc.id}
                onClick={() => abrir(inc.id)}
              >
                <div className="ficha-arriba">
                  <span className="ficha-titulo">
                    <IconoTipo tipo={inc.tipo} />
                    {TIPOS[inc.tipo].nombre}
                  </span>
                  <span className="ficha-codigo">{inc.codigo}</span>
                </div>
                <span className="ficha-lugar">
                  {inc.sector_nombre}
                  {inc.referencia ? `, ${inc.referencia}` : ''}
                </span>
                <div className="acciones-fila" style={{ alignItems: 'center', gap: '0.4rem 0.8rem' }}>
                  <EstadoChip estado={inc.estado} />
                  {inc.abierta && <Prioridad valor={inc.prioridad_efectiva} sugerida={!inc.prioridad} />}
                  {inc.cuadrilla_nombre && <span className="mini secundario">{inc.cuadrilla_nombre}</span>}
                </div>
                {inc.abierta && <Plazo horas={inc.horas_transcurridas} meta={metas.horasAtencionFuga} />}
                <span className="ficha-pie">
                  {!inc.abierta && <span>Reportada {hace(inc.created_at)}</span>}
                  {inc.confirmaciones > 0 && (
                    <span>
                      {inc.confirmaciones} {inc.confirmaciones === 1 ? 'confirmación' : 'confirmaciones'} de vecinos
                    </span>
                  )}
                  {inc.validaciones_persiste > 0 && (
                    <span className="chip riesgo">
                      <AlertTriangle aria-hidden="true" /> Vecinos dicen que persiste
                    </span>
                  )}
                </span>
              </button>
            ))
          )}
        </div>
        <div className="columna-mapa filas" style={{ gridTemplateRows: '1fr auto', gap: '0.5rem' }}>
          <MapaBase centro={comunidad.centro} etiqueta="Mapa de incidencias">
            {sectores && <AjustarA poligonos={sectores.items.map((s) => s.poligono)} relleno={20} />}
            {sectores && <CapaSectores sectores={sectores.items.map((s) => ({ ...s, calidad: 'sin_datos' }))} />}
            {items.map((inc) => (
              <MarcadorIncidencia key={inc.id} inc={inc} seleccionada={detalle?.id === inc.id} onClick={() => abrir(inc.id)} />
            ))}
            {detalle && <VolarA punto={detalle} />}
          </MapaBase>
          <LeyendaPrioridad />
        </div>
      </div>

      {detalle && (
        <Cajon titulo={`${detalle.codigo}: ${TIPOS[detalle.tipo].nombre}`} onCerrar={cerrar}>
          <DetalleIncidencia inc={detalle} meta={metas.horasAtencionFuga} mostrarContacto>
            <AccionesOperador
              key={`${detalle.id}-${detalle.estado}-${detalle.cuadrilla_id}`}
              inc={detalle}
              cuadrillas={cuadrillas?.items || []}
              alCambiar={alCambiar}
            />
          </DetalleIncidencia>
        </Cajon>
      )}
    </>
  );
}
