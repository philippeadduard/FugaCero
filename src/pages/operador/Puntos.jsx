// HU6 (gestión): el operador agrega, edita y desactiva los puntos de agua del mapa público,
// por ejemplo un camión aljibe durante un corte.
import { useState } from 'react';
import { Marker } from 'react-leaflet';
import { Plus } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useConfig, useTitulo } from '../../lib/config.jsx';
import { TIPOS_PUNTO } from '../../lib/etiquetas.js';
import { hace } from '../../lib/formato.js';
import { sectorDe } from '../../lib/geo.js';
import { useApi } from '../../lib/useApi.js';
import { AjustarA, CapaSectores, MapaBase, MarcadorPunto, iconoYo } from '../../components/Mapa.jsx';
import { CalidadChip, Cargando, ErrorCaja, useAccion } from '../../components/Ui.jsx';

const VACIO = { nombre: '', tipo: 'pilon', horario: '', descripcion: '' };

export default function Puntos() {
  useTitulo('Puntos de agua');
  const { comunidad } = useConfig();
  const { datos, error, cargando, recargar } = useApi('/puntos?incluir_inactivos=1');
  const { datos: sectores } = useApi('/sectores');
  const [editando, setEditando] = useState(null); // null | 'nuevo' | id
  const [form, setForm] = useState(VACIO);
  const [ubicacion, setUbicacion] = useState(null);
  const [ejecutar, ocupado] = useAccion();
  const puntos = datos?.items || [];
  const sector = ubicacion && sectores ? sectorDe(sectores.items, ubicacion.lat, ubicacion.lng) : null;

  function empezar(p) {
    if (p) {
      setEditando(p.id);
      setForm({ nombre: p.nombre, tipo: p.tipo, horario: p.horario || '', descripcion: p.descripcion || '' });
      setUbicacion({ lat: p.lat, lng: p.lng });
    } else {
      setEditando('nuevo');
      setForm(VACIO);
      setUbicacion(null);
    }
  }

  async function guardar(e) {
    e.preventDefault();
    const cuerpo = { ...form, lat: ubicacion?.lat, lng: ubicacion?.lng };
    const r = await ejecutar(
      () =>
        editando === 'nuevo'
          ? api('/puntos', { method: 'POST', body: cuerpo })
          : api(`/puntos/${editando}`, { method: 'PATCH', body: cuerpo }),
      editando === 'nuevo' ? 'Punto agregado al mapa público.' : 'Punto actualizado.'
    );
    if (r) {
      setEditando(null);
      recargar({ silencioso: true });
    }
  }

  async function alternarActivo(p) {
    const r = await ejecutar(
      () => api(`/puntos/${p.id}`, { method: 'PATCH', body: { activo: !p.activo } }),
      p.activo ? 'Punto oculto del mapa público.' : 'Punto visible en el mapa público.'
    );
    if (r) recargar({ silencioso: true });
  }

  return (
    <div className="rejilla-2" style={{ alignItems: 'start' }}>
      <div className="filas">
        <div className="seccion-cabeza">
          <p className="secundario">Los puntos activos aparecen en el mapa público con el estado de su última medición.</p>
          <button type="button" className="boton boton-primario" onClick={() => empezar(null)}>
            <Plus size={18} /> Agregar punto
          </button>
        </div>
        {editando && (
          <form className="panel panel-cuerpo filas" onSubmit={guardar}>
            <h2 style={{ fontSize: 'var(--t-l)' }}>{editando === 'nuevo' ? 'Nuevo punto' : 'Editar punto'}</h2>
            <div className="campo">
              <label htmlFor="nombre">Nombre</label>
              <input
                id="nombre"
                className="entrada"
                value={form.nombre}
                onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                required
                minLength={3}
              />
            </div>
            <div className="dos-columnas">
              <div className="campo">
                <label htmlFor="tipo">Tipo</label>
                <select
                  id="tipo"
                  className="entrada"
                  value={form.tipo}
                  onChange={(e) => setForm({ ...form, tipo: e.target.value })}
                >
                  {Object.entries(TIPOS_PUNTO).map(([k, t]) => (
                    <option key={k} value={k}>
                      {t.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div className="campo">
                <label htmlFor="horario">Horario</label>
                <input
                  id="horario"
                  className="entrada"
                  value={form.horario}
                  onChange={(e) => setForm({ ...form, horario: e.target.value })}
                  placeholder="Ej.: 9:00 a 14:00"
                />
              </div>
            </div>
            <div className="campo">
              <label htmlFor="desc">Descripción</label>
              <input
                id="desc"
                className="entrada"
                value={form.descripcion}
                onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
              />
            </div>
            <p className="pequeno">
              {ubicacion
                ? sector
                  ? `Ubicación marcada en ${sector.nombre}. Toca el mapa para moverla.`
                  : 'La ubicación está fuera de la comunidad.'
                : 'Toca el mapa para marcar la ubicación.'}
            </p>
            <div className="acciones-fila">
              <button type="submit" className="boton boton-primario" disabled={ocupado || !ubicacion}>
                Guardar
              </button>
              <button type="button" className="boton boton-fantasma" onClick={() => setEditando(null)}>
                Cancelar
              </button>
            </div>
          </form>
        )}
        <ErrorCaja error={error} onReintentar={recargar} />
        {cargando && !datos ? (
          <Cargando />
        ) : (
          <div className="panel tabla-envoltura">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Punto</th>
                  <th>Estado</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {puntos.map((p) => (
                  <tr key={p.id} style={p.activo ? undefined : { opacity: 0.55 }}>
                    <td>
                      <strong>{p.nombre}</strong>
                      <br />
                      <span className="mini secundario">
                        {TIPOS_PUNTO[p.tipo]?.nombre}, {p.sector_nombre}
                        {p.medido_at ? `. Medido ${hace(p.medido_at)}` : ''}
                      </span>
                    </td>
                    <td>{p.activo ? <CalidadChip estado={p.estado} /> : <span className="chip contorno">Oculto</span>}</td>
                    <td>
                      <div className="acciones-fila" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                        <button type="button" className="boton boton-fantasma" onClick={() => empezar(p)}>
                          Editar
                        </button>
                        <button type="button" className="boton boton-fantasma" onClick={() => alternarActivo(p)}>
                          {p.activo ? 'Ocultar' : 'Mostrar'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <div style={{ height: 520, position: 'sticky', top: 84 }}>
        <MapaBase centro={comunidad.centro} alClic={editando ? setUbicacion : undefined} etiqueta="Mapa de puntos de agua">
          {sectores && <AjustarA poligonos={sectores.items.map((s) => s.poligono)} relleno={20} />}
          {sectores && <CapaSectores sectores={sectores.items.map((s) => ({ ...s, calidad: 'sin_datos' }))} />}
          {puntos
            .filter((p) => p.activo && p.id !== editando)
            .map((p) => (
              <MarcadorPunto key={p.id} punto={p} onClick={() => empezar(p)} />
            ))}
          {editando && ubicacion && <Marker position={[ubicacion.lat, ubicacion.lng]} icon={iconoYo()} />}
        </MapaBase>
      </div>
    </div>
  );
}
