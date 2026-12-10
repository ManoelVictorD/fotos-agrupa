// Testes de renderização dos componentes principais.

import { describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { EmptyState } from '../EmptyState';
import { PeopleGrid } from '../PeopleGrid';
import { emptyLibrary } from '../../lib/types';

describe('EmptyState', () => {
  it('mostra os dois caminhos de entrada e chama os handlers', () => {
    const onPick = vi.fn();
    const onDemo = vi.fn();
    render(<EmptyState onPickFolder={onPick} onLoadDemo={onDemo} busy={false} />);
    expect(screen.getByText(/Suas fotos, organizadas por pessoa/i)).toBeInTheDocument();
    expect(screen.getByText(/100% offline/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Escolher a pasta das fotos/i }));
    expect(onPick).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /biblioteca de demonstração/i }));
    expect(onDemo).toHaveBeenCalledTimes(1);
  });

  it('desabilita os botões enquanto ocupado', () => {
    render(<EmptyState onPickFolder={vi.fn()} onLoadDemo={vi.fn()} busy />);
    expect(screen.getByRole('button', { name: /Escolher a pasta das fotos/i })).toBeDisabled();
  });
});

describe('PeopleGrid', () => {
  it('renderiza um cartão por pessoa, com contagem de fotos', () => {
    const state = emptyLibrary('teste');
    state.photos = [
      {
        id: 'p1', path: '/a.jpg', name: 'a.jpg', size: 1, modifiedAt: 0, width: 100, height: 100,
        faces: [{ key: 'p1:0', box: { x: 0, y: 0, width: 10, height: 10 }, descriptor: [], score: 1 }],
        thumb: '', ignored: false,
      },
    ];
    state.groups = [
      { id: 'g1', name: 'Lúcia', faceKeys: ['p1:0'], coverFaceKey: 'p1:0', createdAt: 1 },
      { id: 'g2', name: null, faceKeys: [], coverFaceKey: null, createdAt: 2 },
    ];
    const onOpen = vi.fn();
    render(<PeopleGrid groups={state.groups} state={state} onOpen={onOpen} />);
    expect(screen.getByText('Lúcia')).toBeInTheDocument();
    expect(screen.getByText('Sem nome')).toBeInTheDocument();
    expect(screen.getByText(/1 foto/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Lúcia'));
    expect(onOpen).toHaveBeenCalledWith('g1');
  });

  it('mostra mensagem quando não há pessoas no filtro', () => {
    const state = emptyLibrary('teste');
    render(<PeopleGrid groups={[]} state={state} onOpen={vi.fn()} />);
    expect(screen.getByText(/Nenhuma pessoa encontrada/i)).toBeInTheDocument();
  });
});
