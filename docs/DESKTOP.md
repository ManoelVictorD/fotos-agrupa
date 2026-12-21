# Desktop (ESP-08): Fotos Agrupa

Estado aplicado em 2026-12-21 na passada de especialistas ESP-08 a
ESP-14 (frente D), no commit desta passada. O que segue aberto está
nomeado no fim, sem declaração além da prova.

## Aplicado e verificável no código

- Permissão negada por padrão: `setPermissionRequestHandler` e
  `setPermissionCheckHandler` na sessão padrão negam toda permissão
  de plataforma. Nenhuma permissão é estritamente necessária ao
  produto (sem câmera, microfone, geolocalização, notificação, área
  de transferência ou dispositivo), e a lista de necessárias em
  `electron/main.ts` está vazia como decisão nomeada. Permissão nova
  só entra nomeada, no quadro principal e na URL própria.
- IPC validado por remetente (baseline A159, item 17 do checklist de
  segurança do Electron): todo canal passa por `canalProtegido`
  (`src/lib/ipcSeguranca.ts`), que confere quadro principal sem pai,
  URL exatamente a do próprio app, o mesmo `webContents` da janela
  principal e o argumento por esquema antes de qualquer efeito.
  Quadro embutido e origem estranha são recusados. O teste
  `src/lib/__tests__/ipcSeguranca.test.ts` chama o canal protegido
  com origem estranha, quadro embutido, remetente trocado e argumento
  fora do esquema, e prova o canal legítimo funcionando.
- Fuses do Electron no empacotamento (`build.electronFuses` no
  `package.json`, aplicados pelo electron-builder com
  `@electron/fuses`): `runAsNode` desligado, criptografia de cookie
  ligada, `NODE_OPTIONS` e argumentos de inspeção do Node desligados,
  validação de integridade do asar ligada e carregamento do app só
  pelo asar. O fuse `grantFileProtocolExtraPrivileges` está desligado:
  a interface carrega pelo protocolo próprio `fotosapp://`,
  sem privilégio extra do `file://`.
- Atualização pelo `electron-updater` nas Releases do GitHub
  (`build.publish`), com checagem só no app empacotado, download
  automático e instalação ao fechar. O workflow de release por tag
  SemVer empacota e publica AppImage, deb, `latest-linux.yml` e SBOM
  na Release, que é o canal que o atualizador consulta.

## Limites honestos e abertos nomeados

- Sem assinatura de código: não há certificado de assinatura, e
  nenhum documento deste repo declara o contrário. No Linux, o
  AppImage baixa o pacote novo e confere o sha512 publicado no
  `latest-linux.yml` da Release, servido por HTTPS pelo GitHub. O
  pacote deb não se atualiza sozinho e segue pela instalação manual
  da Release. Windows e macOS não têm alvo no builder nem assinatura:
  aberto nomeado, depende de alvo de build e de certificado.
- A matriz Windows, macOS e Linux no CI segue aberta: o CI empacota
  AppImage e deb e faz o teste de fumaça só no Linux.
