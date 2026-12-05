// HU10: resumen semanal a la comunidad (se usa en la página pública, en el inicio del vecino y en el equipo).
import { useState } from 'react';
import { Copy, Share2 } from 'lucide-react';
import { horas, numero, pct } from '../lib/formato.js';
import { useToast } from './Ui.jsx';

export function TarjetaResumen({ resumen, compacto = false }) {
  const toast = useToast();
  const [verTexto, setVerTexto] = useState(false);
  if (!resumen) return null;
  const deltaReportes = resumen.reportadas - (resumen.reportadas_semana_anterior ?? 0);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(resumen.texto);
      toast('Resumen copiado. Pégalo en el grupo de WhatsApp de tu junta de vecinos.');
    } catch {
      setVerTexto(true);
    }
  }

  async function compartir() {
    if (navigator.share) {
      try {
        await navigator.share({ title: resumen.titulo, text: resumen.texto });
      } catch {
        /* la persona canceló */
      }
    } else {
      copiar();
    }
  }

  return (
    <article className="panel">
      <div className="panel-cabeza">
        <div>
          <h2 style={{ fontSize: 'var(--t-m)' }}>{resumen.titulo}</h2>
          <p className="pequeno secundario">{resumen.sector ? `Sector ${resumen.sector}` : `Comunidad ${resumen.comunidad}`}</p>
        </div>
      </div>
      <div className="panel-cuerpo filas">
        <div
          className={`indicadores ${compacto ? 'compactos' : ''}`}
          style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${compacto ? 130 : 150}px, 1fr))` }}
        >
          <div className="indicador">
            <span className="valor">{resumen.reportadas}</span>
            <span className="etiqueta">problemas reportados</span>
            <span className="detalle">
              {deltaReportes === 0
                ? 'Igual que la semana anterior'
                : `${Math.abs(deltaReportes)} ${deltaReportes > 0 ? 'más' : 'menos'} que la semana anterior`}
            </span>
          </div>
          <div className="indicador">
            <span className="valor">{resumen.resueltas}</span>
            <span className="etiqueta">resueltos</span>
          </div>
          <div className="indicador">
            <span className="valor">{resumen.pct_fugas_en_meta === null ? '—' : pct(Math.round(resumen.pct_fugas_en_meta))}</span>
            <span className="etiqueta">de las fugas atendidas en menos de 4 h</span>
            {resumen.mediana_total_h !== null && <span className="detalle">Mediana: {horas(resumen.mediana_total_h)}</span>}
          </div>
          <div className="indicador">
            <span className="valor">
              {resumen.calidad.pct_dentro_norma === null ? '—' : pct(Math.round(resumen.calidad.pct_dentro_norma))}
            </span>
            <span className="etiqueta">de las mediciones de agua dentro de norma</span>
            <span className="detalle">{numero(resumen.calidad.mediciones, 0)} mediciones</span>
          </div>
        </div>
        {resumen.proximos_cortes?.length > 0 && (
          <div className="filas" style={{ gap: '0.35rem' }}>
            <h3 style={{ fontSize: 'var(--t-m)' }}>Próximos cortes programados</h3>
            <ul className="lista-simple pequeno">
              {resumen.proximos_cortes.map((c, i) => (
                <li key={i}>
                  {c.titulo}: {c.texto_inicio}
                </li>
              ))}
            </ul>
          </div>
        )}
        {!compacto && (
          <div className="acciones-fila">
            <button type="button" className="boton" onClick={compartir}>
              <Share2 size={18} /> Compartir
            </button>
            <button type="button" className="boton" onClick={copiar}>
              <Copy size={18} /> Copiar texto
            </button>
            <button type="button" className="boton boton-fantasma" onClick={() => setVerTexto((v) => !v)}>
              {verTexto ? 'Ocultar texto' : 'Ver texto completo'}
            </button>
          </div>
        )}
        {verTexto && <div className="texto-preformateado">{resumen.texto}</div>}
      </div>
    </article>
  );
}
