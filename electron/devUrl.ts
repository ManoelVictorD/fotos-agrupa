// Fotos Agrupa — validação da URL de desenvolvimento (FA_DEV_URL).
//
// Auditoria 14/12: a variável de ambiente era carregada sem validar e
// virava origem confiável de IPC. Agora ela só é honrada em build NÃO
// empacotado (dev) e só para http://127.0.0.1 (loopback literal, sem
// credencial embutida). Build empacotado ignora a variável por completo:
// quem controla o ambiente do processo empacotado não troca a origem do
// app nem ganha IPC.

export function validatedDevUrl(raw: string | undefined, isPackaged: boolean): string | null {
  if (isPackaged || !raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:') return null;
  if (url.hostname !== '127.0.0.1') return null;
  if (url.username || url.password) return null;
  return url.href;
}

/** Verdadeiro se a URL do frame é exatamente da origem dev validada. */
export function isDevFrameUrl(frameUrl: string, devUrl: string | null): boolean {
  if (!devUrl) return false;
  try {
    return new URL(frameUrl).origin === new URL(devUrl).origin;
  } catch {
    return false;
  }
}
