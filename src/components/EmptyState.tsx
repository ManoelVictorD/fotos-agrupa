// Fotos Agrupa — tela inicial (vazia): o convite para abrir a primeira pasta.

export function EmptyState({
  onPickFolder,
  onLoadDemo,
  busy,
}: {
  onPickFolder: () => void;
  onLoadDemo: () => void;
  busy: boolean;
}) {
  return (
    <div className="hero">
      <span className="hero-stamp">100% offline · 0 bytes enviados</span>
      <h1>
        Suas fotos, organizadas por pessoa.
        <br />
        Sem nuvem. Sem conta. Sem ninguém olhando.
      </h1>
      <p className="lede">
        O Fotos Agrupa escaneia uma pasta do seu computador, encontra os rostos em cada foto e agrupa tudo por pessoa —
        com os modelos rodando na sua máquina. Suas fotos nunca saem daqui.
      </p>
      <div className="hero-actions">
        <button type="button" className="btn btn-primary" onClick={onPickFolder} disabled={busy}>
          Escolher a pasta das fotos
        </button>
        <button type="button" className="btn btn-sage" onClick={onLoadDemo} disabled={busy}>
          Abrir a biblioteca de demonstração
        </button>
      </div>
      <div className="steps">
        <div className="step">
          <span className="num">1</span>
          <h3>Escolha a pasta</h3>
          <p>Uma pasta com fotos do computador — ou a demonstração, com 4 pessoas fictícias em 12 fotos.</p>
        </div>
        <div className="step">
          <span className="num">2</span>
          <h3>O app encontra os rostos</h3>
          <p>Detecção e reconhecimento rodam localmente, foto por foto, com a barra de progresso na tela.</p>
        </div>
        <div className="step">
          <span className="num">3</span>
          <h3>Nomeie e arrume</h3>
          <p>Dê nome a cada pessoa, junte grupos duplicados, corrija erros e exporte as fotos por pessoa em ZIP.</p>
        </div>
      </div>
      <div className="privacy-list">
        <h3>O que acontece com as suas fotos</h3>
        <ul>
          <li>
            <strong>Nada é enviado:</strong> nenhuma foto, rosto ou nome sai do computador — não há servidor, conta nem
            telemetria.
          </li>
          <li>
            <strong>Nada é copiado:</strong> o app lê as fotos onde elas estão; só guarda o caminho, um hash e os
            embeddings faciais.
          </li>
          <li>
            <strong>Tudo é cifrado em repouso:</strong> a biblioteca vive num cofre AES-256-GCM cuja chave fica no cofre
            do sistema operacional.
          </li>
          <li>
            <strong>Você apaga quando quiser:</strong> o painel de privacidade mostra o cofre e apaga tudo em um clique.
          </li>
        </ul>
      </div>
    </div>
  );
}
