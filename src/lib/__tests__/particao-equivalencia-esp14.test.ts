import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { clusterFaces } from '../cluster';
import { FreioAtualizacaoFotos } from '../freioAtualizacaoFotos';

// ESP-14 (A183, ISTQB 4.2.1): partição de equivalência sobre o
// agrupamento por embedding. Modelo: sete particoes sem sobreposição
// sobre a lista de rostos, incluindo as inválidas de embedding.
// Cobertura declarada: 7 de 7 particoes.
const rosto = (key: string, valor: number) => ({ key, descriptor: Array(128).fill(valor) });

describe('partição de equivalência: agrupamento de rostos', () => {
  it('lista vazia devolve nenhum grupo', () => {
    expect(clusterFaces([])).toEqual([]);
  });
  it('um rosto só forma um grupo de um', () => {
    expect(clusterFaces([rosto('a', 0.1)])).toEqual([['a']]);
  });
  it('embeddings idênticos agrupam juntos', () => {
    const grupos = clusterFaces([rosto('a', 0.1), rosto('b', 0.1)]);
    expect(grupos).toHaveLength(1);
    expect(grupos[0].sort()).toEqual(['a', 'b']);
  });
  it('embeddings distantes ficam separados', () => {
    expect(clusterFaces([rosto('a', 0), rosto('b', 1)])).toHaveLength(2);
  });
  it('inválida: embedding com NaN e descartado, não vira grupo fantasma', () => {
    const mau = { key: 'x', descriptor: Array(128).fill(Number.NaN) };
    expect(clusterFaces([mau, rosto('a', 0.1)])).toEqual([['a']]);
  });
  it('inválida: dimensão diferente de 128 e descartada', () => {
    expect(clusterFaces([{ key: 'x', descriptor: [0.1, 0.2] }])).toEqual([]);
  });
  it('limiar inválido não agrupa ninguém', () => {
    expect(clusterFaces([rosto('a', 0.1), rosto('b', 0.1)], 0)).toHaveLength(2);
  });
});

// ESP-10 (A183): freio da checagem de atualização do app de fotos.
describe('freio da atualização das fotos', () => {
  it('recusa local sob sobrecarga e libera quando a janela vira', () => {
    const freio = new FreioAtualizacaoFotos(0);
    for (let i = 0; i < 20; i += 1) freio.podeChamar(i * 1000, 0.999);
    expect(freio.podeChamar(21000, 0)).toBe(false);
    expect(freio.podeChamar(12 * 3600 * 1000 + 1, 0)).toBe(true);
  });
});

// ESP-08 (A183): fuse RunAsNode desativado no empacotamento, para o
// binário entregue ignorar ELECTRON_RUN_AS_NODE. A prova no binário
// e scripts/verificar-fuses.mjs no CI; esta trava guarda a config.
describe('fuse RunAsNode desativado', () => {
  it('package.json declara runAsNode falso e o verificador espera 0', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf-8'));
    expect(pkg.build.electronFuses.runAsNode).toBe(false);
    const verificador = readFileSync('scripts/verificar-fuses.mjs', 'utf-8');
    expect(verificador).toContain("0: '0'");
    expect(verificador).toContain('runAsNode');
  });
});

describe('freio completo: aceitos, contadores e memória entre aberturas', () => {
  it('aceitando nunca recusa e os contadores contam os dois lados', () => {
    const freio = new FreioAtualizacaoFotos(1000);
    for (let i = 0; i < 4; i += 1) {
      expect(freio.podeChamar(1000 + i, 0)).toBe(true);
      freio.registrarAceito(1000 + i);
    }
    expect(freio.probabilidadeRecusa(2000)).toBe(0);
    expect(freio.contadores()).toEqual({ inicioJanelaMs: 1000, tentados: 4, aceitos: 4 });
  });
  it('contadores salvos dentro da janela são restaurados', () => {
    const salvo = { inicioJanelaMs: 0, tentados: 20, aceitos: 0 };
    const freio = new FreioAtualizacaoFotos(5000, salvo);
    expect(freio.podeChamar(6000, 0)).toBe(false);
    const vencido = new FreioAtualizacaoFotos(43200000 + 1, salvo);
    expect(vencido.podeChamar(43200000 + 2, 0)).toBe(true);
    expect(vencido.contadores().tentados).toBe(1);
  });
});
