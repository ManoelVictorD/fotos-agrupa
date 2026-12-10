// Fotos Agrupa — progresso do escaneamento.

import type { ScanProgress } from '../lib/scanPipeline';

export function ScanProgressView({ progress, onCancel }: { progress: ScanProgress; onCancel: () => void }) {
  const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
  return (
    <div className="scan-box" role="status">
      <h2>Organizando as suas fotos…</h2>
      <p className="scan-meta">
        Detectando rostos localmente — nada sai do seu computador.
      </p>
      <div className="progress" aria-label={`Progresso: ${pct}%`}>
        <div style={{ width: `${pct}%` }} />
      </div>
      <p className="scan-meta">
        <b>
          {progress.done} de {progress.total} fotos
        </b>{' '}
        · {progress.facesFound} {progress.facesFound === 1 ? 'rosto' : 'rostos'} encontrados
        {progress.currentName ? (
          <>
            <br />
            Agora: {progress.currentName}
          </>
        ) : null}
      </p>
      <button type="button" className="btn btn-ghost btn-small" onClick={onCancel}>
        Cancelar escaneamento
      </button>
    </div>
  );
}
