// Gráficos (Recharts) con el mismo lenguaje visual: marcas finas, grilla discreta,
// línea de meta rotulada y una tabla equivalente para quien no puede leer el gráfico.
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const AGUA = '#1a6c99';
const TINTA = '#0f3346';
const TINTA_2 = '#4a5e69';
const GRILLA = '#e3eaee';
const EJE = '#c9d5db';
const ticks = { fill: TINTA_2, fontSize: 12 };

function Globo({ active, payload, label, formato, nombre }) {
  if (!active || !payload?.length) return null;
  const p = payload[0];
  return (
    <div className="tooltip-grafico">
      <strong>{label}</strong>
      {nombre}: {formato ? formato(p.value, p.payload) : p.value}
    </div>
  );
}

export function TablaDatos({ columnas, filas }) {
  return (
    <details>
      <summary>Ver como tabla</summary>
      <div className="tabla-envoltura" style={{ marginTop: '0.5rem' }}>
        <table className="tabla">
          <thead>
            <tr>
              {columnas.map((c) => (
                <th key={c.clave} className={c.num ? 'num' : ''}>
                  {c.nombre}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((f, i) => (
              <tr key={i}>
                {columnas.map((c) => (
                  <td key={c.clave} className={c.num ? 'num' : ''}>
                    {c.formato ? c.formato(f[c.clave], f) : (f[c.clave] ?? '—')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

// Una serie en el tiempo, con línea de meta opcional.
export function GraficoLinea({
  titulo,
  subtitulo,
  datos,
  x,
  y,
  nombre,
  formato,
  meta,
  metas,
  dominio,
  alto = 240,
  nombreX = 'Semana',
}) {
  const referencias = metas || (meta ? [meta] : []);
  const validos = datos.filter((d) => d[y] !== null && d[y] !== undefined);
  return (
    <figure className="grafico" style={{ margin: 0 }}>
      <figcaption className="grafico-cabeza">
        <h3>{titulo}</h3>
        {subtitulo && <p>{subtitulo}</p>}
      </figcaption>
      <div className="grafico-lienzo" style={{ height: alto }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={datos} margin={{ top: 18, right: referencias.length ? 76 : 24, bottom: 4, left: -8 }}>
            <CartesianGrid vertical={false} stroke={GRILLA} />
            <XAxis
              dataKey={x}
              tick={ticks}
              tickLine={false}
              axisLine={{ stroke: EJE }}
              interval="preserveStartEnd"
              minTickGap={18}
            />
            <YAxis
              tick={ticks}
              tickLine={false}
              axisLine={false}
              width={44}
              domain={dominio || [0, 'auto']}
              allowDecimals={false}
            />
            <Tooltip content={<Globo formato={formato} nombre={nombre} />} cursor={{ stroke: EJE, strokeWidth: 1 }} />
            {referencias.map((m) => (
              <ReferenceLine
                key={m.etiqueta}
                y={m.valor}
                stroke={m.color || TINTA}
                strokeDasharray="5 4"
                strokeWidth={1.25}
                label={{ value: m.etiqueta, position: 'right', fill: m.color || TINTA, fontSize: 12, fontWeight: 700 }}
              />
            ))}
            <Line
              type="monotone"
              dataKey={y}
              name={nombre}
              stroke={AGUA}
              strokeWidth={2}
              connectNulls
              dot={{ r: 4, fill: AGUA, stroke: '#fff', strokeWidth: 2 }}
              activeDot={{ r: 6, fill: AGUA, stroke: '#fff', strokeWidth: 2 }}
              isAnimationActive={false}
            >
              {validos.length > 0 && (
                <LabelList
                  dataKey={y}
                  content={({ x: lx, y: ly, index, value }) =>
                    index === datos.length - 1 || index === datos.findLastIndex((d) => d[y] !== null && d[y] !== undefined) ? (
                      <text x={lx - 6} y={ly - 10} fill={TINTA} fontSize={12} fontWeight={700} textAnchor="end">
                        {formato ? formato(value) : value}
                      </text>
                    ) : null
                  }
                />
              )}
            </Line>
          </LineChart>
        </ResponsiveContainer>
      </div>
      <TablaDatos
        columnas={[
          { clave: x, nombre: nombreX },
          { clave: y, nombre, num: true, formato: (v) => (formato ? formato(v) : (v ?? '—')) },
        ]}
        filas={datos}
      />
    </figure>
  );
}

// Columnas verticales; `colorDe` permite colorear por estado (con leyenda).
export function GraficoColumnas({ titulo, subtitulo, datos, x, y, nombre, colorDe, leyenda, formato, alto = 240 }) {
  return (
    <figure className="grafico" style={{ margin: 0 }}>
      <figcaption className="grafico-cabeza">
        <h3>{titulo}</h3>
        {subtitulo && <p>{subtitulo}</p>}
      </figcaption>
      {leyenda && (
        <div className="leyenda-mapa">
          {leyenda.map((l) => (
            <span key={l.nombre}>
              <i style={{ background: l.color, borderRadius: 3 }} /> {l.nombre}
            </span>
          ))}
        </div>
      )}
      <div className="grafico-lienzo" style={{ height: alto }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={datos} margin={{ top: 22, right: 8, bottom: 4, left: -8 }}>
            <CartesianGrid vertical={false} stroke={GRILLA} />
            <XAxis dataKey={x} tick={ticks} tickLine={false} axisLine={{ stroke: EJE }} interval={0} />
            <YAxis tick={ticks} tickLine={false} axisLine={false} width={40} allowDecimals={false} />
            <Tooltip content={<Globo formato={formato} nombre={nombre} />} cursor={{ fill: 'rgba(26,108,153,0.06)' }} />
            <Bar dataKey={y} name={nombre} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false}>
              {datos.map((d, i) => (
                <Cell key={i} fill={colorDe ? colorDe(d) : AGUA} />
              ))}
              <LabelList dataKey={y} position="top" fill={TINTA} fontSize={12} fontWeight={700} formatter={(v) => (v ? v : '')} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <TablaDatos
        columnas={[
          { clave: x, nombre: titulo.split(' por ')[1] ? titulo.split(' por ')[1] : 'Categoría' },
          { clave: y, nombre, num: true },
        ]}
        filas={datos}
      />
    </figure>
  );
}

// Barras horizontales para comparar categorías (una serie).
export function GraficoBarras({ titulo, subtitulo, datos, x, y, nombre, alto }) {
  const altura = alto || Math.max(160, datos.length * 40 + 20);
  return (
    <figure className="grafico" style={{ margin: 0 }}>
      <figcaption className="grafico-cabeza">
        <h3>{titulo}</h3>
        {subtitulo && <p>{subtitulo}</p>}
      </figcaption>
      <div className="grafico-lienzo" style={{ height: altura }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={datos} layout="vertical" margin={{ top: 4, right: 40, bottom: 4, left: 8 }}>
            <CartesianGrid horizontal={false} stroke={GRILLA} />
            <XAxis type="number" tick={ticks} tickLine={false} axisLine={false} allowDecimals={false} />
            <YAxis type="category" dataKey={x} tick={ticks} tickLine={false} axisLine={{ stroke: EJE }} width={110} />
            <Tooltip content={<Globo nombre={nombre} />} cursor={{ fill: 'rgba(26,108,153,0.06)' }} />
            <Bar dataKey={y} name={nombre} fill={AGUA} radius={[0, 4, 4, 0]} maxBarSize={22} isAnimationActive={false}>
              <LabelList dataKey={y} position="right" fill={TINTA} fontSize={12} fontWeight={700} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <TablaDatos
        columnas={[
          { clave: x, nombre: 'Categoría' },
          { clave: y, nombre, num: true },
        ]}
        filas={datos}
      />
    </figure>
  );
}
