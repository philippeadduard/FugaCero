// HU9: historial de incidencias por sector, con filtros, resumen por sector y exportación a CSV.
import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { descargar } from '../../lib/api.js';
import { useConfig, useTitulo } from '../../lib/config.jsx';
import { ESTADOS, TIPOS } from '../../lib/etiquetas.js';
import { fecha, fechaHora, fechaInput, horas, numero } from '../../lib/formato.js';
import { useApi } from '../../lib/useApi.js';
import DetalleIncidencia from '../../components/DetalleIncidencia.jsx';
import { Cajon, Cargando, EstadoChip, ErrorCaja, useToast } from '../../components/Ui.jsx';
import { useDetalle } from '../vecino/MisReportes.jsx';

export default function Historial() {
  useTitulo('Historial por sector');
  const { metas } = useConfig();
  const toast = useToast();
  const hace8 = useMemo(() => fechaInput(new Date(Date.now() - 56 * 86400000)), []);
  const [desde, setDesde] = useState(hace8);
  const [hasta, setHasta] = useState(fechaInput());
  const [sector, setSector] = useState('');
  const [tipo, setTipo] = useState('');
  const [estado, setEstado] = useState('');
  const [pagina, setPagina] = useState(1);
  const { datos: sectores } = useApi('/sectores');
  const { detalle, abrir, cerrar } = useDetalle();

  const rango = useMemo(() => {
    const d = new Date(`${desde}T00:00:00`);
    const h = new Date(`${hasta}T00:00:00`);
    h.setDate(h.getDate() + 1);
    return { desde: d.toISOString(), hasta: h.toISOString() };
  }, [desde, hasta]);

  const filtros = new URLSearchParams({ desde: rango.desde, hasta: rango.hasta });
  if (sector) filtros.set('sector_id', sector);
  if (tipo) filtros.set('tipo', tipo);
  if (estado) filtros.set('estado', estado);
  const lista = useApi(`/incidencias?${filtros}&pagina=${pagina}&por_pagina=25`);
  const resumen = useApi(`/sectores/historial?desde=${encodeURIComponent(rango.desde)}&hasta=${encodeURIComponent(rango.hasta)}`);

  const cambiar = (fn) => (e) => {
    fn(e.target.value);
    setPagina(1);
  };

  return (
    <>
      <div className="filtros">
        <div className="campo">
          <label htmlFor="desde">Desde</label>
          <input id="desde" type="date" className="entrada" value={desde} max={hasta} onChange={cambiar(setDesde)} />
        </div>
        <div className="campo">
          <label htmlFor="hasta">Hasta</label>
          <input
            id="hasta"
            type="date"
            className="entrada"
            value={hasta}
            min={desde}
            max={fechaInput()}
            onChange={cambiar(setHasta)}
          />
        </div>
        <div className="campo">
          <label htmlFor="sector">Sector</label>
          <select id="sector" className="entrada" value={sector} onChange={cambiar(setSector)}>
            <option value="">Todos</option>
            {sectores?.items.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="tipo">Tipo</label>
          <select id="tipo" className="entrada" value={tipo} onChange={cambiar(setTipo)}>
            <option value="">Todos</option>
            {Object.entries(TIPOS).map(([k, t]) => (
              <option key={k} value={k}>
                {t.nombre}
              </option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="estado">Estado</label>
          <select id="estado" className="entrada" value={estado} onChange={cambiar(setEstado)}>
            <option value="">Todos</option>
            {Object.entries(ESTADOS).map(([k, e]) => (
              <option key={k} value={k}>
                {e.nombre}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          className="boton"
          onClick={() =>
            descargar(`/incidencias/exportar?${filtros}`, 'historial-incidencias.csv').catch((e) => toast(e.message, 'error'))
          }
        >
          <Download size={18} /> Descargar CSV
        </button>
      </div>

      <section className="panel">
        <div className="panel-cabeza">
          <h2>Resumen por sector</h2>
          <span className="pequeno secundario">
            Del {fecha(rango.desde)} al {fecha(new Date(new Date(rango.hasta).getTime() - 1).toISOString())}
          </span>
        </div>
        <ErrorCaja error={resumen.error} onReintentar={resumen.recargar} />
        <div className="tabla-envoltura">
          <table className="tabla">
            <thead>
              <tr>
                <th>Sector</th>
                <th className="num">Total</th>
                <th className="num">Fugas</th>
                <th className="num">Cortes</th>
                <th className="num">Agua turbia</th>
                <th className="num">Abiertas</th>
                <th className="num">Mediana de atención</th>
                <th className="num">Sobre {metas.horasAtencionFuga} h</th>
                <th className="num">Por 1.000 hab.</th>
                <th className="num">Puntos reincidentes</th>
              </tr>
            </thead>
            <tbody>
              {(resumen.datos?.items || []).map((s) => (
                <tr
                  key={s.id}
                  className="clic"
                  onClick={() => {
                    setSector(String(s.id));
                    setPagina(1);
                  }}
                >
                  <td>
                    <strong>{s.nombre}</strong>
                  </td>
                  <td className="num">{s.total}</td>
                  <td className="num">{s.por_tipo.fuga}</td>
                  <td className="num">{s.por_tipo.corte}</td>
                  <td className="num">{s.por_tipo.agua_turbia}</td>
                  <td className="num">{s.abiertas}</td>
                  <td className="num">{horas(s.mediana_horas)}</td>
                  <td className="num">{s.fuera_de_plazo}</td>
                  <td className="num">{numero(s.por_mil_habitantes)}</td>
                  <td className="num">{s.puntos_reincidentes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="panel-cuerpo mini secundario" style={{ paddingTop: '0.6rem' }}>
          Un punto reincidente agrupa dos o más reportes a menos de 60 m en el período: suele indicar una cañería que conviene
          reemplazar.
        </p>
      </section>

      <section className="panel">
        <div className="panel-cabeza">
          <h2>Incidencias</h2>
          <span className="pequeno secundario">{lista.datos ? `${numero(lista.datos.total, 0)} en total` : ''}</span>
        </div>
        <ErrorCaja error={lista.error} onReintentar={lista.recargar} />
        {lista.cargando && !lista.datos ? (
          <Cargando />
        ) : (
          <div className={`tabla-envoltura ${lista.cargando ? 'atenuado' : ''}`}>
            <table className="tabla">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Reportada</th>
                  <th>Tipo</th>
                  <th>Sector</th>
                  <th>Estado</th>
                  <th>Cuadrilla</th>
                  <th className="num">Atención</th>
                  <th className="num">Validación</th>
                </tr>
              </thead>
              <tbody>
                {(lista.datos?.items || []).map((i) => (
                  <tr key={i.id} className="clic" onClick={() => abrir(i.id)}>
                    <td className="num" style={{ textAlign: 'left' }}>
                      <strong>{i.codigo}</strong>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{fechaHora(i.created_at)}</td>
                    <td>{TIPOS[i.tipo].nombre}</td>
                    <td>{i.sector_nombre}</td>
                    <td>
                      <EstadoChip estado={i.estado} />
                    </td>
                    <td>{i.cuadrilla_nombre || '—'}</td>
                    <td className="num" style={i.fuera_de_plazo ? { color: 'var(--riesgo-texto)', fontWeight: 700 } : undefined}>
                      {horas(i.horas_transcurridas)}
                    </td>
                    <td className="num">
                      {i.validaciones_ok || i.validaciones_persiste
                        ? `${i.validaciones_ok} sí, ${i.validaciones_persiste} no`
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {lista.datos && lista.datos.paginas > 1 && (
          <div className="panel-cuerpo acciones-fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <button type="button" className="boton" disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)}>
              Anterior
            </button>
            <span className="pequeno secundario">
              Página {pagina} de {lista.datos.paginas}
            </span>
            <button
              type="button"
              className="boton"
              disabled={pagina >= lista.datos.paginas}
              onClick={() => setPagina((p) => p + 1)}
            >
              Siguiente
            </button>
          </div>
        )}
      </section>

      {detalle && (
        <Cajon titulo={`Incidencia ${detalle.codigo}`} onCerrar={cerrar}>
          <DetalleIncidencia inc={detalle} meta={metas.horasAtencionFuga} mostrarContacto />
        </Cajon>
      )}
    </>
  );
}
