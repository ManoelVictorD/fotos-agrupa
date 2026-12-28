// Fotos Agrupa — vista de uma pessoa: fotos, renomeação, mesclagem,
// exportação em ZIP e correção ("não é esta pessoa") no lightbox.

import { useMemo, useState } from 'react';
import { mergeGroups, moveFaceToGroup, ungroupFace } from '../lib/cluster';
import { buildGroupZip } from '../lib/exportZip';
import { photosOfGroup } from '../lib/library';
import { isValidPersonName } from '../lib/validate';
import { thumbSrcSet } from '../lib/thumbs';
import type { LibraryState, PhotoRecord } from '../lib/types';
import { FaceCover } from './FaceCover';

export interface PersonViewProps {
  groupId: string;
  state: LibraryState;
  onChange: (next: LibraryState) => void;
  onBack: () => void;
  readPhotoDataUrl: (photo: PhotoRecord) => Promise<string | null>;
  readPhotoBytes: (photo: PhotoRecord) => Promise<{ name: string; data: Uint8Array } | null>;
  onSaveZip: (fileName: string, bytes: Uint8Array) => Promise<string | null>;
}

export function PersonView({ groupId, state, onChange, onBack, readPhotoDataUrl, readPhotoBytes, onSaveZip }: PersonViewProps) {
  const group = state.groups.find((g) => g.id === groupId);
  const [nameDraft, setNameDraft] = useState(group?.name ?? '');
  const [mergeTarget, setMergeTarget] = useState('');
  const [lightboxPhoto, setLightboxPhoto] = useState<PhotoRecord | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [lightboxMoveTarget, setLightboxMoveTarget] = useState('');
  const [notice, setNotice] = useState('');
  const [stripMetadata, setStripMetadata] = useState(true);

  const photos = useMemo(() => photosOfGroup(state, groupId), [state, groupId]);
  const coverPhoto = group?.coverFaceKey ? state.photos.find((p) => p.id === group.coverFaceKey?.split(':')[0]) : photos[0];
  const others = state.groups.filter((g) => g.id !== groupId);

  if (!group) {
    return (
      <div className="empty-note">
        <p>Essa pessoa não existe mais na biblioteca.</p>
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          Voltar para as pessoas
        </button>
      </div>
    );
  }

  const saveName = () => {
    const trimmed = nameDraft.trim();
    if (trimmed === '') {
      onChange({ ...state, groups: state.groups.map((g) => (g.id === groupId ? { ...g, name: null } : g)) });
      setNotice('Nome removido, a pessoa voltou a ser “Sem nome”.');
      return;
    }
    if (!isValidPersonName(trimmed)) {
      setNotice('Nome inválido: use de 1 a 60 caracteres, sem / ou \\.');
      return;
    }
    onChange({ ...state, groups: state.groups.map((g) => (g.id === groupId ? { ...g, name: trimmed } : g)) });
    setNotice(`Pessoa renomeada para “${trimmed}”.`);
  };

  const doMerge = async () => {
    if (!mergeTarget) return;
    const target = state.groups.find((g) => g.id === mergeTarget);
    if (!target) return;
    // Mescla mantendo o nome do grupo atual quando houver; senão, o do alvo.
    const merged = mergeGroups(state, groupId, mergeTarget);
    const fixed = merged.groups.map((g) =>
      g.id === groupId && !g.name && target.name ? { ...g, name: target.name } : g,
    );
    onChange({ ...merged, groups: fixed });
    onBack();
  };

  const doExport = async () => {
    try {
      const zip = await buildGroupZip(state, groupId, readPhotoBytes, undefined, {
        stripMetadata,
      });
      if (!zip) {
        setNotice('Não há fotos para exportar neste grupo.');
        return;
      }
      const saved = await onSaveZip(zip.fileName, zip.bytes);
      if (!saved) {
        setNotice('Exportação cancelada.');
        return;
      }
      const parts = [`ZIP salvo: ${saved}`];
      if (stripMetadata) {
        parts.push(
          zip.metadataStripped > 0
            ? `EXIF/GPS removido de ${zip.metadataStripped} foto(s).`
            : 'Nenhuma foto tinha EXIF/GPS para remover.',
        );
        if (zip.metadataUnknown > 0) {
          parts.push(
            `${zip.metadataUnknown} foto(s) em formato não reconhecido foram exportadas como estão, confira os metadados antes de compartilhar.`,
          );
        }
      } else {
        parts.push('Atenção: as fotos foram exportadas COM os metadados originais (podem conter localização GPS).');
      }
      setNotice(parts.join(' '));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Não foi possível exportar o grupo.');
    }
  };

  const openLightbox = async (photo: PhotoRecord) => {
    setLightboxPhoto(photo);
    setLightboxSrc(null);
    const src = await readPhotoDataUrl(photo);
    setLightboxSrc(src ?? photo.thumb);
  };

  const lightboxFace = lightboxPhoto
    ? lightboxPhoto.faces.find((f) => group.faceKeys.includes(f.key))
    : undefined;

  const notThisPerson = () => {
    if (!lightboxPhoto || !lightboxFace) return;
    const next = ungroupFace(state, lightboxFace.key);
    onChange(next);
    setNotice('Rosto removido desta pessoa, foi para “Sem grupo”.');
    setLightboxPhoto(null);
  };

  const moveLightboxFace = () => {
    if (!lightboxPhoto || !lightboxFace || !lightboxMoveTarget) return;
    if (lightboxMoveTarget === '__new__') {
      onChange(moveFaceToGroup(state, lightboxFace.key, null));
      setNotice('Rosto movido para uma pessoa nova.');
    } else {
      onChange(moveFaceToGroup(state, lightboxFace.key, lightboxMoveTarget));
      setNotice('Rosto movido para outra pessoa.');
    }
    setLightboxPhoto(null);
  };

  return (
    <div>
      <button type="button" className="btn btn-ghost btn-small" onClick={onBack}>
        ← Todas as pessoas
      </button>
      <div className="person-head" style={{ marginTop: 16 }}>
        {coverPhoto && <FaceCover key={group.coverFaceKey ?? group.id} photo={coverPhoto} faceKey={group.coverFaceKey} className="avatar" />}
        <div>
          <h2>{group.name ?? 'Sem nome'}</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--ink-soft)' }}>
            {photos.length} {photos.length === 1 ? 'foto' : 'fotos'} · {group.faceKeys.length}{' '}
            {group.faceKeys.length === 1 ? 'rosto' : 'rostos'}
          </p>
        </div>
        <div className="person-actions">
          <div className="rename-row">
            <input
              aria-label="Nome da pessoa"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder="Nome da pessoa…"
              maxLength={60}
            />
            <button type="button" className="btn btn-primary btn-small" onClick={saveName}>
              Salvar nome
            </button>
          </div>
          <select aria-label="Mesclar com outra pessoa" value={mergeTarget} onChange={(e) => setMergeTarget(e.target.value)}>
            <option value="">Mesclar com…</option>
            {others.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name ?? 'Sem nome'} ({o.faceKeys.length} rostos)
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-ghost btn-small" onClick={doMerge} disabled={!mergeTarget}>
            Mesclar
          </button>
          <label className="export-privacy">
            <input
              type="checkbox"
              checked={stripMetadata}
              onChange={(e) => setStripMetadata(e.target.checked)}
            />{' '}
            Remover EXIF/GPS ao exportar (recomendado)
          </label>
          <button type="button" className="btn btn-sage btn-small" onClick={doExport}>
            Exportar ZIP
          </button>
        </div>
      </div>

      {notice && (
        <div className="alert alert-ok" role="status">
          {notice}
        </div>
      )}

      {photos.length === 0 ? (
        <div className="empty-note">
          <p>Este grupo ficou sem fotos.</p>
        </div>
      ) : (
        <div className="photo-grid">
          {photos.map((photo) => {
            const face = photo.faces.find((f) => group.faceKeys.includes(f.key));
            return (
              <button key={photo.id} type="button" className="photo-tile" onClick={() => void openLightbox(photo)}>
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
              </button>
            );
          })}
        </div>
      )}

      {lightboxPhoto && (
        <div className="lightbox" role="dialog" aria-label={`Foto ${lightboxPhoto.name}`}>
          <button type="button" className="lightbox-close" onClick={() => setLightboxPhoto(null)} aria-label="Fechar">
            ✕
          </button>
          <div className="lightbox-stage">
            <img src={lightboxSrc ?? lightboxPhoto.thumb} sizes="100vw" alt={lightboxPhoto.name} />
            {lightboxFace && (
              <span
                className="face-ring"
                style={{
                  left: `${(lightboxFace.box.x / lightboxPhoto.width) * 100}%`,
                  top: `${(lightboxFace.box.y / lightboxPhoto.height) * 100}%`,
                  width: `${(lightboxFace.box.width / lightboxPhoto.width) * 100}%`,
                  height: `${(lightboxFace.box.height / lightboxPhoto.height) * 100}%`,
                }}
              />
            )}
          </div>
          <div className="lightbox-bar">
            <span>{lightboxPhoto.name}</span>
            {lightboxFace && (
              <>
                <button type="button" className="btn btn-ghost btn-small" onClick={notThisPerson}>
                  Não é esta pessoa
                </button>
                <select
                  aria-label="Mover este rosto para"
                  value={lightboxMoveTarget}
                  onChange={(e) => setLightboxMoveTarget(e.target.value)}
                >
                  <option value="">Mover este rosto para…</option>
                  <option value="__new__">Uma pessoa nova</option>
                  {others.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name ?? 'Sem nome'}
                    </option>
                  ))}
                </select>
                <button type="button" className="btn btn-ghost btn-small" onClick={moveLightboxFace} disabled={!lightboxMoveTarget}>
                  Mover
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
