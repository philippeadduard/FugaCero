// HU2: el operador publica avisos de corte o riesgo para un sector o toda la comunidad.
// El municipio ve el historial de avisos emitidos (solo lectura).
import { useState } from 'react';
import { Megaphone } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useTitulo } from '../../lib/config.jsx';
import { TIPOS_AVISO } from '../../lib/etiquetas.js';
import { fechaHora, localAIso } from '../../lib/formato.js';
import { useApi } from '../../lib/useApi.js';
import { AvisoTarjeta } from '../../components/Bloques.jsx';
import { Cargando, ErrorCaja, Vacio, useAccion } from '../../components/Ui.jsx';

const PLANTILLAS = {
  corte_programado: {
    nivel: 'advertencia',
    titulo: (s) => `Corte programado en ${s}`,
    mensaje: 'Por mantención de la red. Junta agua con anticipación. Te avisaremos cuando se restablezca.',
  },
  corte_imprevisto: {
    nivel: 'critico',
    titulo: (s) => `Corte imprevisto en ${s}`,
    mensaje: 'Una cuadrilla está trabajando para reponer el suministro. Te avisaremos cuando vuelva el agua.',
  },
  riesgo_calidad: {
    nivel: 'critico',
    titulo: (s) => `Riesgo en la calidad del agua en ${s}`,
    mensaje: 'Mientras se normaliza, hierve el agua antes de beberla o abastécete en un punto seguro del mapa.',
  },
  restablecimiento: {
    nivel: 'info',
    titulo: (s) => `Agua restablecida en ${s}`,
    mensaje: 'El suministro volvió a la normalidad. Deja correr el agua unos minutos antes de usarla.',
  },
  informativo: { nivel: 'info', titulo: () => '', mensaje: '' },
};

function NuevoAviso({ sectores, alPublicar }) {
  const [tipo, setTipo] = useState('corte_programado');
  const [sectorId, setSectorId] = useState('');
  const [titulo, setTitulo] = useState('');
  const [mensaje, setMensaje] = useState(PLANTILLAS.corte_programado.mensaje);
  const [nivel, setNivel] = useState('advertencia');
  const [inicio, setInicio] = useState('');
  const [fin, setFin] = useState('');
  const [ejecutar, ocupado] = useAccion();
  const nombreSector = sectores.find((s) => s.id === Number(sectorId))?.nombre || 'toda la comunidad';

  function cambiarTipo(t) {
    setTipo(t);
    setNivel(PLANTILLAS[t].nivel);
    setTitulo(PLANTILLAS[t].titulo(nombreSector));
    setMensaje(PLANTILLAS[t].mensaje);
  }

  function cambiarSector(id) {
    setSectorId(id);
    const nombre = sectores.find((s) => s.id === Number(id))?.nombre || 'toda la comunidad';
    if (PLANTILLAS[tipo].titulo(nombreSector) === titulo || !titulo) setTitulo(PLANTILLAS[tipo].titulo(nombre));
  }

  const vistaPrevia = {
    tipo,
    nivel,
    titulo: titulo || 'Título del aviso',
    mensaje: mensaje || 'Mensaje para los vecinos.',
    sector_nombre: sectorId ? nombreSector : null,
    inicio: localAIso(inicio) || new Date().toISOString(),
    fin: localAIso(fin),
  };

  return (
    <form
      className="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await ejecutar(() =>
          api('/avisos', {
            method: 'POST',
            body: {
              tipo,
              nivel,
              titulo,
              mensaje,
              sector_id: sectorId ? Number(sectorId) : undefined,
              inicio: localAIso(inicio) || undefined,
              fin: localAIso(fin) || undefined,
            },
          })
        );
        if (r) {
          alPublicar(r);
          setTitulo('');
          setInicio('');
          setFin('');
        }
      }}
    >
      <div className="panel-cabeza">
        <h2>Nuevo aviso</h2>
      </div>
      <div className="panel-cuerpo filas">
        <div className="dos-columnas">
          <div className="campo">
            <label htmlFor="tipo">Tipo</label>
            <select id="tipo" className="entrada" value={tipo} onChange={(e) => cambiarTipo(e.target.value)}>
              {Object.keys(PLANTILLAS).map((t) => (
                <option key={t} value={t}>
                  {TIPOS_AVISO[t].nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="sector">Para</label>
            <select id="sector" className="entrada" value={sectorId} onChange={(e) => cambiarSector(e.target.value)}>
              <option value="">Toda la comunidad</option>
              {sectores.map((s) => (
                <option key={s.id} value={s.id}>
                  Sector {s.nombre}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="campo">
          <label htmlFor="titulo">Título</label>
          <input
            id="titulo"
            className="entrada"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            required
            minLength={4}
            maxLength={120}
          />
        </div>
        <div className="campo">
          <label htmlFor="mensaje">Mensaje</label>
          <textarea
            id="mensaje"
            className="entrada"
            value={mensaje}
            onChange={(e) => setMensaje(e.target.value)}
            required
            minLength={4}
            maxLength={1000}
          />
        </div>
        <div className="dos-columnas">
          <div className="campo">
            <label htmlFor="inicio">Desde</label>
            <input
              id="inicio"
              type="datetime-local"
              className="entrada"
              value={inicio}
              onChange={(e) => setInicio(e.target.value)}
            />
            <span className="ayuda">Vacío: desde ahora.</span>
          </div>
          <div className="campo">
            <label htmlFor="fin">Hasta</label>
            <input id="fin" type="datetime-local" className="entrada" value={fin} onChange={(e) => setFin(e.target.value)} />
            <span className="ayuda">Vacío: hasta que lo cierres.</span>
          </div>
        </div>
        <div className="campo">
          <label htmlFor="nivel">Urgencia</label>
          <select id="nivel" className="entrada" value={nivel} onChange={(e) => setNivel(e.target.value)}>
            <option value="info">Información</option>
            <option value="advertencia">Advertencia</option>
            <option value="critico">Urgente</option>
          </select>
        </div>
        <div className="filas" style={{ gap: '0.4rem' }}>
          <span className="etiqueta">Así lo verán los vecinos</span>
          <AvisoTarjeta aviso={vistaPrevia} />
        </div>
        <button type="submit" className="boton boton-primario" disabled={ocupado} style={{ width: 'fit-content' }}>
          <Megaphone size={18} /> Enviar aviso
        </button>
      </div>
    </form>
  );
}

export default function AvisosAdmin({ soloLectura = false }) {
  useTitulo(soloLectura ? 'Avisos emitidos' : 'Avisos a vecinos');
  const vigentes = useApi('/avisos/vigentes', { cadaSegundos: 60 });
  const historial = useApi('/avisos?limite=100');
  const { datos: sectores } = useApi('/sectores');
  const [ejecutar] = useAccion();
  const [ultimo, setUltimo] = useState(null);

  const recargar = () => {
    vigentes.recargar({ silencioso: true });
    historial.recargar({ silencioso: true });
  };

  return (
    <div className={soloLectura ? 'filas' : 'rejilla-2'} style={{ alignItems: 'start' }}>
      {!soloLectura && (
        <div className="filas">
          {sectores && (
            <NuevoAviso
              sectores={sectores.items}
              alPublicar={(r) => {
                setUltimo(r);
                recargar();
              }}
            />
          )}
          {ultimo && (
            <p className="chip ok" role="status" style={{ whiteSpace: 'normal' }}>
              Aviso enviado a {ultimo.enviados} {ultimo.enviados === 1 ? 'vecino' : 'vecinos'}.
            </p>
          )}
        </div>
      )}
      <div className="filas">
        <section className="seccion">
          <div className="seccion-cabeza">
            <h2>Vigentes</h2>
          </div>
          <ErrorCaja error={vigentes.error} onReintentar={vigentes.recargar} />
          {vigentes.cargando && !vigentes.datos ? (
            <Cargando />
          ) : (vigentes.datos?.items || []).length === 0 ? (
            <Vacio titulo="No hay avisos vigentes" />
          ) : (
            vigentes.datos.items.map((a) => (
              <AvisoTarjeta
                key={a.id}
                aviso={a}
                acciones={
                  !soloLectura && (
                    <button
                      type="button"
                      className="boton"
                      onClick={() =>
                        ejecutar(() => api(`/avisos/${a.id}/cerrar`, { method: 'POST' }), 'Aviso cerrado.').then(recargar)
                      }
                    >
                      Cerrar aviso
                    </button>
                  )
                }
              />
            ))
          )}
        </section>
        <section className="seccion">
          <div className="seccion-cabeza">
            <h2>Historial</h2>
            <p>Últimos 100 avisos</p>
          </div>
          <div className="panel tabla-envoltura">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Aviso</th>
                  <th>Para</th>
                  <th className="num">Leído por</th>
                </tr>
              </thead>
              <tbody>
                {(historial.datos?.items || []).map((a) => (
                  <tr key={a.id}>
                    <td className="num" style={{ textAlign: 'left', whiteSpace: 'nowrap' }}>
                      {fechaHora(a.created_at)}
                    </td>
                    <td>
                      <strong>{a.titulo}</strong>
                      <br />
                      <span className="mini secundario">
                        {TIPOS_AVISO[a.tipo]?.nombre}
                        {a.automatico ? ', automático' : a.creado_por_nombre ? `, por ${a.creado_por_nombre}` : ''}
                      </span>
                    </td>
                    <td>{a.sector_nombre || 'Comunidad'}</td>
                    <td className="num">{a.enviados ? `${a.leidos} de ${a.enviados}` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
