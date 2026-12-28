// Fotos Agrupa — shell do app: estado, escaneamento, persistência e telas.
//
// Fluxo: tela vazia → escolher pasta (ou demo) → progresso → pessoas.
// A biblioteca é salva no cofre local a cada mudança (debounce de 500 ms).
// Nada aqui faz requisição de rede — as fotos são lidas do disco (Electron)
// ou do `<input type="file">` (navegador) e os modelos, de arquivos locais.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildGroupsFromFaces, moveFaceToGroup } from './lib/cluster';
import { detectEnvironment, electronSource, webSource, type FileLike, type PhotoSource } from './lib/adapters';
import { loadFaceModels } from './lib/faceEngine';
import { computeStats, photosWithoutFaces, searchGroups, ungroupedFacesWithPhotos } from './lib/library';
import { processFiles, relinkPhotos, type ScanProgress } from './lib/scanPipeline';
import { isValidThreshold } from './lib/validate';
import { thumbSrcSet } from './lib/thumbs';
import { CLUSTER_THRESHOLD, type LibraryState, type PhotoRecord } from './lib/types';
import { EmptyState } from './components/EmptyState';
import { PeopleGrid } from './components/PeopleGrid';
import { PersonView } from './components/PersonView';
import { PrivacyPanel } from './components/PrivacyPanel';
import { ScanProgressView } from './components/ScanProgress';

type View = 'people' | 'person' | 'nofaces' | 'ungrouped' | 'privacy';
type Filter = 'all' | 'unnamed' | 'nofaces' | 'ungrouped';

export default function App() {
  const [env] = useState(detectEnvironment);
  const [source, setSource] = useState<PhotoSource | null>(null);
  const [library, setLibrary] = useState<LibraryState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [view, setView] = useState<View>('people');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [threshold, setThreshold] = useState(CLUSTER_THRESHOLD);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [vault, setVault] = useState<{ keyStorage: string; exists: boolean } | null>(null);
  const [cleared, setCleared] = useState(false);
  const [modelsReady, setModelsReady] = useState(false);

  // Titulo unico por vista (WCAG 2.4.2, ESP-16).
  useEffect(() => {
    const titulos: Record<View, string> = {
      people: 'Pessoas agrupadas | Fotos Agrupa',
      person: 'Fotos da pessoa | Fotos Agrupa',
      nofaces: 'Fotos sem rosto | Fotos Agrupa',
      ungrouped: 'Rostos nao agrupados | Fotos Agrupa',
      privacy: 'Privacidade da biblioteca | Fotos Agrupa',
    };
    document.title = titulos[view];
  }, [view]);

  const fileRegistry = useRef(new Map<string, FileLike>());
  const cancelScanRef = useRef(false);
  const saveTimer = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pickResolver = useRef<((files: File[]) => void) | null>(null);

  const pickFiles = useCallback((): Promise<File[]> => {
    return new Promise((resolve) => {
      pickResolver.current = resolve;
      fileInputRef.current?.click();
    });
  }, []);

  // Inicialização: cria a fonte do ambiente, carrega o cofre e os modelos.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const src = env === 'electron' ? electronSource() : webSource(pickFiles);
        if (!alive) return;
        setSource(src);
        const saved = await src.loadLibrary();
        if (!alive) return;
        if (saved) {
          setLibrary(saved);
          setView('people');
        }
        setVault(await src.vaultInfo());
        // A interface abre já: os modelos faciais carregam em segundo
        // plano com estado visível. Antes, a tela ficava presa em
        // "Carregando o Fotos Agrupa…" até os modelos terminarem, sem
        // progresso nem saída (auditoria de design 16/12/2026).
        if (alive) setLoading(false);
        try {
          await loadFaceModels(src.modelsBaseUrl);
          if (alive) setModelsReady(true);
        } catch (e) {
          if (alive) {
            setError(
              'Não foi possível carregar os modelos faciais locais. ' +
                (e instanceof Error ? e.message : 'Recarregue a página para tentar de novo.'),
            );
          }
        }
      } catch (e) {
        if (!alive) return;
        setError(e instanceof Error ? e.message : 'Falha ao iniciar o app.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [env, pickFiles]);

  // Persistência com debounce — o cofre é regravado a cada mudança.
  useEffect(() => {
    if (!source || !library) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      void source.saveLibrary(library).then(() => setVault({ keyStorage: vault?.keyStorage ?? '', exists: true }));
    }, 500);
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library, source]);

  const registerFiles = useCallback((files: FileLike[]) => {
    for (const f of files) fileRegistry.current.set(f.path, f);
  }, []);

  const readPhotoDataUrl = useCallback(async (photo: PhotoRecord): Promise<string | null> => {
    const fromRegistry = fileRegistry.current.get(photo.path);
    if (fromRegistry) {
      try {
        return await fromRegistry.readDataUrl();
      } catch {
        // Cai para os fallbacks abaixo.
      }
    }
    if (env === 'electron' && window.fotosAgrupa) {
      try {
        return await window.fotosAgrupa.readPhoto(photo.path);
      } catch {
        return null;
      }
    }
    if (photo.path.startsWith('demo-photos/')) {
      try {
        const res = await fetch(`./${photo.path}`);
        if (!res.ok) return null;
        const buf = new Uint8Array(await res.arrayBuffer());
        let binary = '';
        const chunk = 0x8000;
        for (let i = 0; i < buf.length; i += chunk) binary += String.fromCharCode(...buf.subarray(i, i + chunk));
        return `data:image/jpeg;base64,${btoa(binary)}`;
      } catch {
        return null;
      }
    }
    return null;
  }, [env]);

  const readPhotoBytes = useCallback(async (photo: PhotoRecord): Promise<{ name: string; data: Uint8Array } | null> => {
    const fromRegistry = fileRegistry.current.get(photo.path);
    if (fromRegistry) {
      try {
        return { name: photo.name, data: await fromRegistry.readBytes() };
      } catch {
        return null;
      }
    }
    if (env === 'electron' && window.fotosAgrupa) {
      try {
        const dataUrl = await window.fotosAgrupa.readPhoto(photo.path);
        const base64 = dataUrl.split(',')[1] ?? '';
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        return { name: photo.name, data: bytes };
      } catch {
        return null;
      }
    }
    if (photo.path.startsWith('demo-photos/')) {
      try {
        const res = await fetch(`./${photo.path}`);
        if (!res.ok) return null;
        return { name: photo.name, data: new Uint8Array(await res.arrayBuffer()) };
      } catch {
        return null;
      }
    }
    return null;
  }, [env]);

  const runScan = useCallback(
    async (files: FileLike[], rootLabel: string) => {
      if (!source) return;
      registerFiles(files);
      cancelScanRef.current = false;
      setError('');
      setNotice('');
      setProgress({ done: 0, total: files.length, currentName: '', facesFound: 0 });
      try {
        const result = await processFiles(files, rootLabel, source.modelsBaseUrl, setProgress, undefined, () => cancelScanRef.current);
        if (!result) {
          setProgress(null);
          setNotice('Escaneamento cancelado.');
          return;
        }
        setLibrary(result);
        setView('people');
        setFilter('all');
        setProgress(null);
        setNotice(
          `Pronto: ${result.photos.length} fotos, ${result.groups.length} ${result.groups.length === 1 ? 'pessoa' : 'pessoas'} encontradas, tudo local.`,
        );
      } catch (e) {
        setProgress(null);
        setError(e instanceof Error ? e.message : 'Falha no escaneamento.');
      }
    },
    [registerFiles, source],
  );

  const onPickFolder = useCallback(async () => {
    if (!source) return;
    try {
      const picked = await source.pickFolder();
      if (!picked) return;
      await runScan(picked.files, picked.rootLabel);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao escolher a pasta.');
    }
  }, [runScan, source]);

  const onLoadDemo = useCallback(async () => {
    if (!source) return;
    try {
      const demo = await source.listDemo();
      await runScan(demo.files, demo.rootLabel);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao carregar a demonstração.');
    }
  }, [runScan, source]);

  const onRelink = useCallback(async () => {
    if (!source || !library) return;
    try {
      const picked = await source.pickFolder();
      if (!picked) return;
      registerFiles(picked.files);
      const relinked = await relinkPhotos(library, picked.files);
      setLibrary(relinked);
      setNotice('Pasta religada: as fotos voltaram a abrir em tamanho original.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao religar a pasta.');
    }
  }, [library, registerFiles, source]);

  const onClear = useCallback(async () => {
    if (!source) return;
    await source.clearLibrary();
    setLibrary(null);
    setVault({ keyStorage: vault?.keyStorage ?? '', exists: false });
    setCleared(true);
    setView('people');
    setSelectedGroupId(null);
  }, [source, vault?.keyStorage]);

  const onRecluster = useCallback(() => {
    if (!library || !isValidThreshold(threshold)) return;
    const allFaces = library.photos.flatMap((p) => p.faces);
    const fresh = buildGroupsFromFaces(allFaces, threshold);
    // Preserva os nomes: cada grupo novo herda o nome do grupo antigo com
    // o qual mais compartilha rostos (maioria simples).
    const named = fresh.map((g) => {
      let best: { name: string | null; overlap: number } | null = null;
      for (const old of library.groups) {
        const overlap = g.faceKeys.filter((k) => old.faceKeys.includes(k)).length;
        if (old.name && (!best || overlap > best.overlap)) best = { name: old.name, overlap };
      }
      if (best && best.overlap >= Math.ceil(g.faceKeys.length / 2)) return { ...g, name: best.name };
      return g;
    });
    setLibrary({ ...library, groups: named });
    setNotice(`Reagrupado com limiar ${threshold.toFixed(2)}: ${named.length} pessoas.`);
  }, [library, threshold]);

  const stats = useMemo(() => (library ? computeStats(library) : null), [library]);
  const visibleGroups = useMemo(() => {
    if (!library) return [];
    let groups = searchGroups(library, search);
    if (filter === 'unnamed') groups = groups.filter((g) => !g.name);
    return groups;
  }, [library, search, filter]);

  const noFacePhotos = useMemo(() => (library ? photosWithoutFaces(library) : []), [library]);
  const ungrouped = useMemo(() => (library ? ungroupedFacesWithPhotos(library) : []), [library]);

  const onSaveZip = useCallback(
    async (fileName: string, bytes: Uint8Array) => {
      if (!source) return null;
      return source.saveZip(fileName, bytes);
    },
    [source],
  );

  const ignorePhoto = useCallback((photoId: string) => {
    setLibrary((prev) => {
      if (!prev) return prev;
      const photo = prev.photos.find((p) => p.id === photoId);
      if (!photo) return prev;
      const faceKeys = photo.faces.map((f) => f.key);
      return {
        ...prev,
        photos: prev.photos.map((p) => (p.id === photoId ? { ...p, ignored: true } : p)),
        groups: prev.groups
          .map((g) => ({ ...g, faceKeys: g.faceKeys.filter((k) => !faceKeys.includes(k)) }))
          .filter((g) => g.faceKeys.length > 0),
        ungroupedFaceKeys: prev.ungroupedFaceKeys.filter((k) => !faceKeys.includes(k)),
      };
    });
  }, []);

  const moveUngroupedFace = useCallback((faceKey: string, targetId: string) => {
    setLibrary((prev) => {
      if (!prev) return prev;
      if (targetId === '__new__') return moveFaceToGroup(prev, faceKey, null);
      return moveFaceToGroup(prev, faceKey, targetId);
    });
  }, []);

  if (loading) {
    return (
      <div className="app">
        <div className="scan-box" role="status">
          <h2>Carregando o Fotos Agrupa…</h2>
          <div className="progress progress-indeterminate" aria-hidden="true"><div /></div>
          <p className="scan-meta">Abrindo a sua biblioteca local. Os modelos faciais carregam em segundo plano, sem travar a tela.</p>
        </div>
      </div>
    );
  }

  const selectedGroup = selectedGroupId ? library?.groups.find((g) => g.id === selectedGroupId) : undefined;

  return (
    <div className="app">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        // @ts-expect-error webkitdirectory não existe na tipagem do React
        webkitdirectory=""
        style={{ display: 'none' }}
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          pickResolver.current?.(files);
          pickResolver.current = null;
        }}
      />
      <header className="topbar">
        <button
          type="button"
          className="brand"
          onClick={() => {
            setView('people');
            setSelectedGroupId(null);
          }}
        >
          <span className="brand-mark" aria-hidden="true">
            ◫
          </span>
          <span>
            <span className="brand-name">Fotos Agrupa</span>
            <br />
            <span className="brand-tag">suas fotos, suas pessoas, só no seu computador</span>
          </span>
        </button>
        {library && (
          <nav aria-label="Navegação principal">
            <button type="button" className={view === 'people' && !selectedGroupId ? 'active' : ''} onClick={() => { setView('people'); setSelectedGroupId(null); }}>
              Pessoas
            </button>
            <button type="button" className={view === 'nofaces' ? 'active' : ''} onClick={() => { setView('nofaces'); setSelectedGroupId(null); }}>
              Sem rosto ({noFacePhotos.length})
            </button>
            <button type="button" className={view === 'ungrouped' ? 'active' : ''} onClick={() => { setView('ungrouped'); setSelectedGroupId(null); }}>
              Sem grupo ({ungrouped.length})
            </button>
            <button type="button" className={view === 'privacy' ? 'active' : ''} onClick={() => { setView('privacy'); setSelectedGroupId(null); }}>
              Privacidade
            </button>
          </nav>
        )}
        <span className="privacy-badge" title="Nenhum dado sai desta máquina">
          <span className="dot" /> 100% offline · 0 bytes enviados
        </span>
      </header>

      <div className="main">
        {library && view !== 'privacy' && (
          <aside className="sidebar">
            <section>
              <div className="side-title">A sua biblioteca</div>
              <div className="stats-grid">
                <div className="stat">
                  <b>{stats?.totalPhotos ?? 0}</b>
                  <span>fotos</span>
                </div>
                <div className="stat">
                  <b>{stats?.totalFaces ?? 0}</b>
                  <span>rostos</span>
                </div>
                <div className="stat">
                  <b>{stats?.peopleCount ?? 0}</b>
                  <span>pessoas</span>
                </div>
                <div className="stat">
                  <b>{stats?.photosWithoutFaces ?? 0}</b>
                  <span>sem rosto</span>
                </div>
              </div>
              <p style={{ fontSize: 12.5, color: 'var(--ink-soft)', margin: '10px 0 0' }}>
                Pasta: {library.rootLabel}
                <br />
                Escaneada em {new Date(library.scannedAt).toLocaleDateString('pt-BR')}
              </p>
            </section>

            <section>
              <div className="side-title">Buscar pessoa</div>
              <input
                className="search"
                type="search"
                placeholder="Nome da pessoa…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Buscar pessoa pelo nome"
              />
              <div className="chips" style={{ marginTop: 8 }}>
                <button type="button" className={`chip${filter === 'all' ? ' active' : ''}`} onClick={() => setFilter('all')}>
                  Todas
                </button>
                <button type="button" className={`chip${filter === 'unnamed' ? ' active' : ''}`} onClick={() => setFilter('unnamed')}>
                  Sem nome
                </button>
              </div>
            </section>

            <section>
              <div className="side-title">Agrupamento</div>
              <label className="slider-row">
                <span>
                  Limiar de semelhança: <strong>{threshold.toFixed(2)}</strong> (menor = mais exigente)
                </span>
                <input
                  type="range"
                  min={0.3}
                  max={0.8}
                  step={0.01}
                  value={threshold}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                  aria-label="Limiar de semelhança do agrupamento"
                />
              </label>
              <button type="button" className="btn btn-ghost btn-small" style={{ marginTop: 8 }} onClick={onRecluster}>
                Reagrupar com este limiar
              </button>
            </section>

            <section>
              <div className="side-title">Biblioteca</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button type="button" className="btn btn-ghost btn-small" onClick={onPickFolder}>
                  Escanear outra pasta
                </button>
                <button type="button" className="btn btn-ghost btn-small" onClick={onLoadDemo}>
                  Abrir a demonstração
                </button>
                {env === 'web' && (
                  <button type="button" className="btn btn-ghost btn-small" onClick={onRelink}>
                    Escolher a pasta de novo (religar fotos)
                  </button>
                )}
              </div>
            </section>

            <div className="side-note">
              <strong>Privacidade em primeiro lugar.</strong> Os modelos faciais rodam neste aparelho; nenhuma foto, rosto
              ou nome é enviado para lugar nenhum.
              {!modelsReady && ' (Modelos ainda carregando…)'}
            </div>
          </aside>
        )}

        <main className="content">
          {error && (
            <div className="alert alert-error" role="alert">
              {error}
            </div>
          )}
          {notice && !error && (
            <div className="alert alert-ok" role="status">
              {notice}
            </div>
          )}

          {progress ? (
            <ScanProgressView
              progress={progress}
              onCancel={() => {
                cancelScanRef.current = true;
              }}
            />
          ) : !library ? (
            <EmptyState onPickFolder={onPickFolder} onLoadDemo={onLoadDemo} busy={false} />
          ) : view === 'privacy' ? (
            <PrivacyPanel
              state={library}
              vault={vault}
              envLabel={env === 'electron' ? 'App desktop (Electron), dados no seu computador' : 'Navegador (demo web), dados neste navegador'}
              onClear={onClear}
              cleared={cleared}
            />
          ) : view === 'person' && selectedGroup ? (
            <PersonView
              groupId={selectedGroup.id}
              state={library}
              onChange={setLibrary}
              onBack={() => {
                setView('people');
                setSelectedGroupId(null);
              }}
              readPhotoDataUrl={readPhotoDataUrl}
              readPhotoBytes={readPhotoBytes}
              onSaveZip={onSaveZip}
            />
          ) : view === 'nofaces' ? (
            <div>
              <div className="section-head">
                <h2>Fotos sem rosto</h2>
                <p>
                  {noFacePhotos.length} {noFacePhotos.length === 1 ? 'foto' : 'fotos'} sem nenhum rosto detectado, paisagens,
                  objetos ou rostos que o modelo não reconheceu.
                </p>
              </div>
              {noFacePhotos.length === 0 ? (
                <div className="empty-note">
                  <p>Todas as fotos têm pelo menos um rosto detectado.</p>
                </div>
              ) : (
                <div className="photo-grid">
                  {noFacePhotos.map((photo) => (
                    <div key={photo.id} className="photo-tile" style={{ cursor: 'default' }}>
                      <img src={photo.thumb} srcSet={thumbSrcSet(photo)} sizes="(max-width: 640px) 160px, 320px" alt={photo.name} loading="lazy" />
                      <span className="caption">{photo.name}</span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-small"
                        style={{ position: 'absolute', top: 8, right: 8, background: 'rgba(255,253,247,0.92)' }}
                        onClick={() => ignorePhoto(photo.id)}
                      >
                        Ignorar
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : view === 'ungrouped' ? (
            <div>
              <div className="section-head">
                <h2>Rostos sem grupo</h2>
                <p>Você tirou estes rostos de um grupo (“não é esta pessoa”). Coloque cada um no lugar certo.</p>
              </div>
              {ungrouped.length === 0 ? (
                <div className="empty-note">
                  <p>Nenhum rosto sem grupo. Tudo organizado.</p>
                </div>
              ) : (
                <div className="photo-grid">
                  {ungrouped.map(({ faceKey, photo }) => {
                    const face = photo.faces.find((f) => f.key === faceKey);
                    return (
                      <div key={faceKey} className="photo-tile" style={{ cursor: 'default' }}>
                        <img src={photo.thumb} srcSet={thumbSrcSet(photo)} sizes="(max-width: 640px) 160px, 320px" alt={photo.name} loading="lazy" />
                        {face && (
                          <span
                            className="face-ring"
                            style={{
                              left: `${(face.box.x / photo.width) * 100}%`,
                              top: `${(face.box.y / photo.height) * 100}%`,
                              width: `${(face.box.width / photo.width) * 100}%`,
                              height: `${(face.box.height / photo.height) * 100}%`,
                            }}
                          />
                        )}
                        <span className="caption">{photo.name}</span>
                        <div style={{ position: 'absolute', left: 8, right: 8, bottom: 8, display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-sage btn-small"
                            onClick={() => moveUngroupedFace(faceKey, '__new__')}
                          >
                            Pessoa nova
                          </button>
                          <select
                            aria-label="Mover para uma pessoa"
                            defaultValue=""
                            onChange={(e) => {
                              if (e.target.value) moveUngroupedFace(faceKey, e.target.value);
                            }}
                            style={{ flex: 1, borderRadius: 8, padding: '6px 8px', background: 'rgba(255,253,247,0.95)' }}
                          >
                            <option value="">Mover para…</option>
                            {library.groups.map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.name ?? 'Sem nome'}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div>
              <div className="section-head">
                <h2>{filter === 'unnamed' ? 'Pessoas sem nome' : 'As pessoas das suas fotos'}</h2>
                <p>
                  {visibleGroups.length} {visibleGroups.length === 1 ? 'pessoa' : 'pessoas'}
                  {stats && stats.unnamedPeople > 0 ? ` · ${stats.unnamedPeople} ainda sem nome` : ''}
                </p>
              </div>
              <PeopleGrid
                groups={visibleGroups}
                state={library}
                onOpen={(id) => {
                  setSelectedGroupId(id);
                  setView('person');
                }}
              />
            </div>
          )}
        </main>
      </div>

      <footer className="app-foot">
        <span>Fotos Agrupa, organização local de fotos por rosto.</span>
        <span>100% offline · sem conta · sem nuvem · código aberto (MIT).</span>
        <span>Modelos faciais: face-api.js (TinyFaceDetector + faceRecognitionNet), rodando neste aparelho.</span>
      </footer>
    </div>
  );
}
