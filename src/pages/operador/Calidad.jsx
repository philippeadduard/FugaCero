// HU5: registro de turbidez y cloro. Una medición fuera de norma publica una alerta temprana
// para los vecinos del sector; cuando vuelve a la norma, se cierra y se avisa la normalización.
import { useMemo, useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useConfig, useTitulo } from '../../lib/config.jsx';
import { TIPOS_PUNTO } from '../../lib/etiquetas.js';
import { fechaCorta, fechaHora, hace, numero } from '../../lib/formato.js';
import { useApi } from '../../lib/useApi.js';
import { GraficoLinea } from '../../components/Grafico.jsx';
import { CalidadChip, Cargando, ErrorCaja, useAccion } from '../../components/Ui.jsx';

// Misma regla que el servidor, para mostrar el resultado antes de guardar.
function evaluar(turbidez, cloro, u) {
  const motivos = [];
  let estado = 'ok';
  const t = Number(String(turbidez).replace(',', '.'));
  const c = Number(String(cloro).replace(',', '.'));
  if (turbidez === '' || cloro === '' || Number.isNaN(t) || Number.isNaN(c)) return null;
  if (t > u.turbidezRiesgo) {
    estado = 'riesgo';
    motivos.push(`turbidez sobre ${u.turbidezRiesgo} UNT`);
  } else if (t > u.turbidezMax) {
    estado = 'precaucion';
    motivos.push(`turbidez sobre ${u.turbidezMax} UNT`);
  }
  if (c < u.cloroMin) {
    estado = 'riesgo';
    motivos.push(`cloro bajo ${u.cloroMin} mg/L`);
  } else if (c > u.cloroMax) {
    if (estado === 'ok') estado = 'precaucion';
    motivos.push(`cloro sobre ${u.cloroMax} mg/L`);
  }
  return { estado, motivos };
}

function Umbrales({ umbrales, alGuardar }) {
  const [u, setU] = useState(umbrales);
  const [ejecutar, ocupado] = useAccion();
  const campo = (k, etiqueta, paso) => (
    <div className="campo">
      <label htmlFor={k}>{etiqueta}</label>
      <input
        id={k}
        className="entrada"
        type="number"
        step={paso}
        min="0"
        value={u[k]}
        onChange={(e) => setU({ ...u, [k]: e.target.value })}
      />
    </div>
  );
  return (
    <form
      className="filas"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await ejecutar(
          () =>
            api('/config/umbrales', {
              method: 'PATCH',
              body: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, Number(v)])),
            }),
          'Umbrales actualizados.'
        );
        if (r) alGuardar();
      }}
    >
      <div className="dos-columnas">
        {campo('turbidezMax', 'Turbidez máxima recomendada (UNT)', '0.1')}
        {campo('turbidezRiesgo', 'Turbidez de riesgo (UNT)', '0.1')}
        {campo('cloroMin', 'Cloro libre mínimo (mg/L)', '0.05')}
        {campo('cloroMax', 'Cloro libre máximo (mg/L)', '0.1')}
      </div>
      <p className="mini secundario">
        Valores por defecto tomados de la NCh409/1 (turbiedad promedio de hasta 2 UNT; cloro libre residual entre 0,2 y 2,0 mg/L).
        Verifica la normativa vigente antes del piloto.
      </p>
      <button type="submit" className="boton" disabled={ocupado} style={{ width: 'fit-content' }}>
        Guardar umbrales
      </button>
    </form>
  );
}

export default function Calidad() {
  useTitulo('Calidad del agua');
  const { umbrales, recargar: recargarConfig } = useConfig();
  const estado = useApi('/mediciones/estado', { cadaSegundos: 60 });
  const [puntoId, setPuntoId] = useState('');
  const [turbidez, setTurbidez] = useState('');
  const [cloro, setCloro] = useState('');
  const [observacion, setObservacion] = useState('');
  const [resultado, setResultado] = useState(null);
  const [ejecutar, ocupado] = useAccion();
  const puntos = estado.datos?.puntos || [];
  const puntoGrafico = puntoId || puntos.find((p) => p.estado === 'no_seguro')?.id || puntos[0]?.id;
  const historial = useApi(puntoGrafico ? `/mediciones?punto_id=${puntoGrafico}&limite=40` : null);
  const vista = evaluar(turbidez, cloro, umbrales);

  const serie = useMemo(
    () =>
      [...(historial.datos?.items || [])]
        .reverse()
        .map((m) => ({ fecha: fechaCorta(m.medido_at), turbidez: m.turbidez, cloro: m.cloro })),
    [historial.datos]
  );
  const puntoSeleccionado = puntos.find((p) => p.id === Number(puntoGrafico));

  async function registrar(e) {
    e.preventDefault();
    const r = await ejecutar(() =>
      api('/mediciones', {
        method: 'POST',
        body: {
          punto_id: Number(puntoId),
          turbidez: Number(String(turbidez).replace(',', '.')),
          cloro: Number(String(cloro).replace(',', '.')),
          observacion: observacion || undefined,
        },
      })
    );
    if (r) {
      setResultado(r);
      setTurbidez('');
      setCloro('');
      setObservacion('');
      estado.recargar({ silencioso: true });
      historial.recargar({ silencioso: true });
    }
  }

  return (
    <>
      <div className="rejilla-2" style={{ alignItems: 'start' }}>
        <section className="panel">
          <div className="panel-cabeza">
            <h2>Registrar medición</h2>
          </div>
          <form className="panel-cuerpo filas" onSubmit={registrar}>
            <div className="campo">
              <label htmlFor="punto">Punto de medición</label>
              <select id="punto" className="entrada" value={puntoId} onChange={(e) => setPuntoId(e.target.value)} required>
                <option value="">Elige el punto</option>
                {puntos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre} ({p.sector_nombre})
                  </option>
                ))}
              </select>
            </div>
            <div className="dos-columnas">
              <div className="campo">
                <label htmlFor="turbidez">Turbidez (UNT)</label>
                <input
                  id="turbidez"
                  className="entrada"
                  inputMode="decimal"
                  value={turbidez}
                  onChange={(e) => setTurbidez(e.target.value)}
                  required
                  placeholder="0,6"
                />
                <span className="ayuda">Recomendado: hasta {numero(umbrales.turbidezMax)} UNT</span>
              </div>
              <div className="campo">
                <label htmlFor="cloro">Cloro libre residual (mg/L)</label>
                <input
                  id="cloro"
                  className="entrada"
                  inputMode="decimal"
                  value={cloro}
                  onChange={(e) => setCloro(e.target.value)}
                  required
                  placeholder="0,5"
                />
                <span className="ayuda">
                  Entre {numero(umbrales.cloroMin, 2)} y {numero(umbrales.cloroMax)} mg/L
                </span>
              </div>
            </div>
            <div className="campo">
              <label htmlFor="obs">Observación (opcional)</label>
              <input
                id="obs"
                className="entrada"
                value={observacion}
                onChange={(e) => setObservacion(e.target.value)}
                maxLength={300}
              />
            </div>
            {vista && (
              <div className="acciones-fila" style={{ alignItems: 'center' }} aria-live="polite">
                <CalidadChip estado={vista.estado} />
                <span className="pequeno secundario">
                  {vista.estado === 'ok'
                    ? 'Dentro de la norma.'
                    : `${vista.motivos.join(' y ')}. Al guardar se avisará a los vecinos del sector.`}
                </span>
              </div>
            )}
            <button type="submit" className="boton boton-primario" disabled={ocupado} style={{ width: 'fit-content' }}>
              <FlaskConical size={18} /> Guardar medición
            </button>
            {resultado && (
              <div
                className={`aviso ${resultado.estado === 'ok' ? 'info' : resultado.estado === 'riesgo' ? 'critico' : 'advertencia'}`}
                role="status"
              >
                <div className="aviso-icono" aria-hidden="true">
                  <FlaskConical size={18} />
                </div>
                <div>
                  <h3>
                    Medición guardada:{' '}
                    {resultado.estado === 'ok' ? 'dentro de norma' : resultado.estado === 'riesgo' ? 'riesgo' : 'precaución'}
                  </h3>
                  <p>
                    {resultado.estado === 'ok'
                      ? 'Si había una alerta activa en este punto, se cerró y se avisó la normalización.'
                      : resultado.alerta?.existente
                        ? 'Ya había una alerta activa para este punto; se mantiene vigente.'
                        : 'Se publicó una alerta temprana para los vecinos del sector y se avisó al municipio.'}
                  </p>
                </div>
              </div>
            )}
          </form>
        </section>

        <section className="panel">
          <div className="panel-cabeza">
            <h2>Estado actual por punto</h2>
          </div>
          <ErrorCaja error={estado.error} onReintentar={estado.recargar} />
          {estado.cargando && !estado.datos ? (
            <Cargando />
          ) : (
            <div className="tabla-envoltura">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Punto</th>
                    <th className="num">Turbidez</th>
                    <th className="num">Cloro</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {puntos.map((p) => {
                    const Icono = TIPOS_PUNTO[p.tipo]?.icono;
                    return (
                      <tr
                        key={p.id}
                        className="clic"
                        onClick={() => setPuntoId(String(p.id))}
                        aria-selected={Number(puntoGrafico) === p.id}
                      >
                        <td>
                          <span style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                            {Icono && <Icono size={16} aria-hidden="true" />}
                            <span>
                              <strong>{p.nombre}</strong>
                              <br />
                              <span className="mini secundario">
                                {p.sector_nombre}
                                {p.medido_at ? `, ${hace(p.medido_at)}` : ''}
                              </span>
                            </span>
                          </span>
                        </td>
                        <td className="num">{p.turbidez !== null && p.turbidez !== undefined ? numero(p.turbidez, 2) : '—'}</td>
                        <td className="num">{p.cloro !== null && p.cloro !== undefined ? numero(p.cloro, 2) : '—'}</td>
                        <td>
                          <CalidadChip estado={p.estado} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {puntoSeleccionado && (
        <section className="panel">
          <div className="panel-cabeza">
            <h2>Historial de {puntoSeleccionado.nombre}</h2>
            <span className="pequeno secundario">
              Última medición: {puntoSeleccionado.medido_at ? fechaHora(puntoSeleccionado.medido_at) : 'sin datos'}
            </span>
          </div>
          <div className="panel-cuerpo rejilla-2">
            {historial.cargando && !historial.datos ? (
              <Cargando />
            ) : (
              <>
                <GraficoLinea
                  titulo="Turbidez"
                  subtitulo="UNT por medición. Bajo la línea de máximo es lo esperado."
                  datos={serie}
                  x="fecha"
                  y="turbidez"
                  nombre="Turbidez (UNT)"
                  nombreX="Fecha"
                  formato={(v) => (v === null || v === undefined ? '—' : `${numero(v, 2)} UNT`)}
                  metas={[
                    { valor: umbrales.turbidezMax, etiqueta: `Máximo ${numero(umbrales.turbidezMax)} UNT` },
                    {
                      valor: umbrales.turbidezRiesgo,
                      etiqueta: `Riesgo ${numero(umbrales.turbidezRiesgo)} UNT`,
                      color: '#9b1f1f',
                    },
                  ]}
                  dominio={[0, (max) => Math.max(Number(umbrales.turbidezRiesgo) + 1, Math.ceil(max))]}
                  alto={220}
                />
                <GraficoLinea
                  titulo="Cloro libre residual"
                  subtitulo="mg/L por medición. Debe quedar entre las dos líneas."
                  datos={serie}
                  x="fecha"
                  y="cloro"
                  nombre="Cloro (mg/L)"
                  nombreX="Fecha"
                  formato={(v) => (v === null || v === undefined ? '—' : `${numero(v, 2)} mg/L`)}
                  metas={[
                    { valor: umbrales.cloroMin, etiqueta: `Mínimo ${numero(umbrales.cloroMin, 2)}`, color: '#9b1f1f' },
                    { valor: umbrales.cloroMax, etiqueta: `Máximo ${numero(umbrales.cloroMax)}` },
                  ]}
                  dominio={[0, (max) => Math.max(2.4, Math.ceil(max * 10) / 10)]}
                  alto={220}
                />
              </>
            )}
          </div>
        </section>
      )}

      <details className="panel">
        <summary className="panel-cuerpo" style={{ cursor: 'pointer', fontWeight: 700 }}>
          Umbrales de referencia
        </summary>
        <div className="panel-cuerpo" style={{ paddingTop: 0 }}>
          <Umbrales umbrales={umbrales} alGuardar={() => recargarConfig()} />
        </div>
      </details>
    </>
  );
}
