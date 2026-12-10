// Fotos Agrupa — painel de privacidade: o que o app guarda, onde guarda,
// como apaga. Transparência radical é o coração do projeto.

import type { LibraryState } from '../lib/types';
import { computeStats } from '../lib/library';

export function PrivacyPanel({
  state,
  vault,
  envLabel,
  onClear,
  cleared,
}: {
  state: LibraryState | null;
  vault: { keyStorage: string; exists: boolean } | null;
  envLabel: string;
  onClear: () => void;
  cleared: boolean;
}) {
  const stats = state ? computeStats(state) : null;
  return (
    <div className="panel">
      <h2>Privacidade — o que o app sabe de você</h2>
      <p>
        Resposta curta: <strong>só o que está nesta tela</strong>. O Fotos Agrupa não tem servidor, não tem conta, não tem
        telemetria e não faz nenhuma requisição de rede. A prova está no código: procure por <code>fetch</code> para
        qualquer endereço externo — só existem leituras de arquivos locais.
      </p>
      <dl className="kv">
        <dt>Ambiente</dt>
        <dd>{envLabel}</dd>
        <dt>Cofre local</dt>
        <dd>{vault ? (vault.exists ? 'Existe — biblioteca cifrada guardada' : 'Ainda não criado') : 'Carregando…'}</dd>
        <dt>Chave do cofre</dt>
        <dd>
          {vault?.keyStorage === 'safe-storage'
            ? 'Cofre do sistema operacional (DPAPI / Keychain / libsecret)'
            : vault?.keyStorage === 'indexeddb-aes-gcm'
              ? 'Chave AES-GCM no IndexedDB do navegador (modo web — ver THREAT-MODEL.md)'
              : vault?.keyStorage === 'file-0600'
                ? 'Arquivo com permissão 0600 (o cofre do SO não estava disponível — ver THREAT-MODEL.md)'
                : '—'}
        </dd>
        <dt>Criptografia</dt>
        <dd>AES-256-GCM (biblioteca inteira: caminhos, hashes, embeddings, nomes e miniaturas)</dd>
        <dt>Dados enviados</dt>
        <dd>
          <strong>0 bytes.</strong> Nenhuma foto, rosto, nome ou estatística sai da máquina.
        </dd>
        <dt>Fotos copiadas</dt>
        <dd>
          Nenhuma. O app lê as fotos onde elas estão e guarda só o caminho, o hash SHA-256 e os embeddings faciais.
        </dd>
        {stats && (
          <>
            <dt>Na biblioteca agora</dt>
            <dd>
              {stats.totalPhotos} fotos · {stats.totalFaces} rostos · {stats.peopleCount} pessoas ·{' '}
              {stats.photosWithoutFaces} fotos sem rosto
            </dd>
          </>
        )}
      </dl>
      <h3 style={{ fontSize: 17, marginTop: 20 }}>Apagar tudo</h3>
      <p>
        Apaga o cofre local (biblioteca, nomes e miniaturas) e a chave. As suas fotos originais <strong>não</strong> são
        tocadas — elas continuam na pasta de onde vieram.
      </p>
      {cleared && (
        <div className="alert alert-ok" role="status">
          Cofre apagado. A biblioteca está vazia.
        </div>
      )}
      <button type="button" className="btn btn-danger" onClick={onClear}>
        Apagar o cofre e a biblioteca
      </button>
      <h3 style={{ fontSize: 17, marginTop: 24 }}>Fotos de demonstração</h3>
      <p>
        As 12 fotos da biblioteca de demonstração são retratos gerados por IA de pessoas fictícias (Lúcia, Rafael,
        Sofia e Carlos) — ninguém real. Elas existem para você testar o agrupamento sem expor as suas fotos.
      </p>
    </div>
  );
}
