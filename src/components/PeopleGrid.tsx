// Fotos Agrupa — grade de pessoas (cartões do álbum).

import { photosOfGroup } from '../lib/library';
import type { LibraryState, PersonGroup } from '../lib/types';
import { FaceCover } from './FaceCover';

export function PersonCard({
  group,
  state,
  onOpen,
}: {
  group: PersonGroup;
  state: LibraryState;
  onOpen: (groupId: string) => void;
}) {
  const photos = photosOfGroup(state, group.id);
  const coverPhoto = group.coverFaceKey
    ? state.photos.find((p) => p.id === group.coverFaceKey?.split(':')[0])
    : photos[0];
  const faceCount = group.faceKeys.length;
  return (
    <button type="button" className="person-card" onClick={() => onOpen(group.id)}>
      <span className="person-cover">
        {coverPhoto ? (
          <FaceCover key={group.coverFaceKey ?? group.id} photo={coverPhoto} faceKey={group.coverFaceKey} />
        ) : (
          <span className="no-face">◍</span>
        )}
      </span>
      <span className="person-body" style={{ display: 'block' }}>
        <span className="person-name">{group.name ?? 'Sem nome'}</span>
        <span className="person-meta" style={{ display: 'block' }}>
          {photos.length} {photos.length === 1 ? 'foto' : 'fotos'} · {faceCount} {faceCount === 1 ? 'rosto' : 'rostos'}
        </span>
        {!group.name && <span className="person-unnamed">Toque para nomear</span>}
      </span>
    </button>
  );
}

export function PeopleGrid({
  groups,
  state,
  onOpen,
}: {
  groups: PersonGroup[];
  state: LibraryState;
  onOpen: (groupId: string) => void;
}) {
  if (groups.length === 0) {
    return (
      <div className="empty-note">
        <p>
          <strong>Nenhuma pessoa encontrada com esse filtro.</strong>
        </p>
        <p>Tente outra busca ou outro filtro — ou escaneie mais fotos.</p>
      </div>
    );
  }
  return (
    <div className="people-grid">
      {groups.map((g) => (
        <PersonCard key={g.id} group={g} state={state} onOpen={onOpen} />
      ))}
    </div>
  );
}
