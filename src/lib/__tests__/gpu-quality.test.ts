// A169 (regra 92): tier de GPU medido, degradacao digna por nivel,
// benchmark de frame time, fallback sem WebGL e movimento reduzido.
// A presenca na cena e cobrada por leitura do fonte da cena: tier sem
// ligacao na cena nao conta.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  MonitorQualidadeAdaptativa,
  ajustaTierPorFrameTime,
  classificaGpuTier,
  movimentoReduzido,
  particulasDoTier,
  perfilQualidadeAdaptativa,
  pixelRatioDoTier,
  sondaSinaisGpu,
} from '../gpu-quality';

describe('classificaGpuTier (A169)', () => {
  it('sem WebGL manda para o fallback', () => {
    expect(classificaGpuTier({ webgl: false })).toBe('sem-webgl');
  });
  it('renderizacao por software e tier baixo', () => {
    expect(classificaGpuTier({ webgl: true, renderer: 'ANGLE (SwiftShader)' })).toBe('baixo');
    expect(classificaGpuTier({ webgl: true, renderer: 'llvmpipe' })).toBe('baixo');
  });
  it('frame time medido manda no tier', () => {
    expect(classificaGpuTier({ webgl: true, frameTimeMedioMs: 40 })).toBe('baixo');
    expect(classificaGpuTier({ webgl: true, frameTimeMedioMs: 25 })).toBe('medio');
  });
  it('GPU fraca, pouca memoria ou poucos nucleos degradam', () => {
    expect(classificaGpuTier({ webgl: true, renderer: 'Mali-G31' })).toBe('baixo');
    expect(classificaGpuTier({ webgl: true, memoriaGb: 2 })).toBe('baixo');
    expect(classificaGpuTier({ webgl: true, nucleos: 2 })).toBe('baixo');
  });
  it('GPU forte com memoria sobe para alto; desconhecido fica medio', () => {
    expect(classificaGpuTier({ webgl: true, renderer: 'NVIDIA GeForce RTX 4060', memoriaGb: 16 })).toBe('alto');
    expect(classificaGpuTier({ webgl: true, renderer: 'GPU generica' })).toBe('medio');
    expect(classificaGpuTier({ webgl: true, movel: true })).toBe('medio');
  });
});

describe('perfilQualidadeAdaptativa (degradacao digna)', () => {
  it('cada nivel reduz pixelRatio, sombra e particulas sem zerar a cena', () => {
    const alto = perfilQualidadeAdaptativa('alto');
    const medio = perfilQualidadeAdaptativa('medio');
    const baixo = perfilQualidadeAdaptativa('baixo');
    expect(alto.pixelRatioMax).toBeGreaterThan(medio.pixelRatioMax);
    expect(medio.pixelRatioMax).toBeGreaterThan(baixo.pixelRatioMax);
    expect(alto.antialias).toBe(true);
    expect(baixo.antialias).toBe(false);
    expect(baixo.sombras).toBe(false);
    expect(baixo.rotacaoAutomatica).toBe(false);
    expect(particulasDoTier(400, alto)).toBe(400);
    expect(particulasDoTier(400, medio)).toBe(220);
    expect(particulasDoTier(400, baixo)).toBe(100);
    expect(particulasDoTier(400, perfilQualidadeAdaptativa('sem-webgl'))).toBe(0);
    expect(particulasDoTier(0, alto)).toBe(0);
  });
  it('pixelRatio nunca passa do teto do tier nem do aparelho', () => {
    expect(pixelRatioDoTier(perfilQualidadeAdaptativa('baixo'), 3)).toBe(1);
    expect(pixelRatioDoTier(perfilQualidadeAdaptativa('alto'), 3)).toBe(2);
    expect(pixelRatioDoTier(perfilQualidadeAdaptativa('alto'), 1.25)).toBe(1.25);
    expect(pixelRatioDoTier(perfilQualidadeAdaptativa('medio'), 0)).toBe(1);
  });
});

describe('benchmark de frame time', () => {
  it('frame lento degrada um nivel; rapido sustentado sobe um nivel', () => {
    expect(ajustaTierPorFrameTime('alto', Array(30).fill(30))).toBe('medio');
    expect(ajustaTierPorFrameTime('medio', Array(30).fill(30))).toBe('baixo');
    expect(ajustaTierPorFrameTime('baixo', Array(30).fill(30))).toBe('baixo');
    expect(ajustaTierPorFrameTime('medio', Array(30).fill(8))).toBe('alto');
    expect(ajustaTierPorFrameTime('alto', Array(30).fill(16))).toBe('alto');
    expect(ajustaTierPorFrameTime('alto', [30, 30])).toBe('alto');
    expect(ajustaTierPorFrameTime('sem-webgl', Array(30).fill(8))).toBe('sem-webgl');
  });
  it('monitor avalia janela de frames e avisa a troca', () => {
    const trocas: string[] = [];
    const monitor = new MonitorQualidadeAdaptativa('alto', (tier) => trocas.push(tier));
    for (let i = 0; i < 44; i += 1) monitor.registrarFrame(32);
    expect(trocas).toEqual([]);
    monitor.registrarFrame(32);
    expect(monitor.tier).toBe('medio');
    expect(trocas).toEqual(['medio']);
    monitor.registrarFrame(0);
    monitor.registrarFrame(9999);
    expect(monitor.tier).toBe('medio');
  });
  it('monitor aceita limites de inferencia (tempos maiores)', () => {
    const monitor = new MonitorQualidadeAdaptativa('alto', () => undefined, {
      amostrasMinimas: 45,
      limiteLentoMs: 1200,
      limiteRapidoMs: 250,
    });
    for (let i = 0; i < 45; i += 1) monitor.registrarFrame(1500);
    expect(monitor.tier).toBe('medio');
  });
});

describe('sonda e movimento reduzido', () => {
  it('sonda le renderer e libera o contexto', () => {
    let liberado = false;
    const gl = {
      getExtension: (nome: string) =>
        nome === 'WEBGL_debug_renderer_info'
          ? { UNMASKED_RENDERER_WEBGL: 37446 }
          : { loseContext: () => { liberado = true; } },
      getParameter: () => 'Apple M2',
    };
    const doc = { createElement: () => ({ getContext: () => gl }) };
    const sinais = sondaSinaisGpu(doc as never, { hardwareConcurrency: 8, deviceMemory: 16, userAgent: 'desktop' });
    expect(sinais.webgl).toBe(true);
    expect(sinais.renderer).toBe('Apple M2');
    expect(liberado).toBe(true);
    expect(classificaGpuTier(sinais)).toBe('alto');
  });
  it('sem contexto a sonda declara sem WebGL', () => {
    const doc = { createElement: () => ({ getContext: () => null }) };
    expect(sondaSinaisGpu(doc as never, { userAgent: 'Android Mobile' })).toMatchObject({ webgl: false, movel: true });
    const docErro = { createElement: () => { throw new Error('sem canvas'); } };
    expect(sondaSinaisGpu(docErro as never, {}).webgl).toBe(false);
  });
  it('movimento reduzido segue a preferencia do sistema', () => {
    expect(movimentoReduzido({ matchMedia: () => ({ matches: true }) })).toBe(true);
    expect(movimentoReduzido({ matchMedia: () => ({ matches: false }) })).toBe(false);
    expect(movimentoReduzido({})).toBe(false);
  });
});

describe('presenca na cena (A169 ligado, nao so declarado)', () => {
  it('a cena classifica o tier, aplica o perfil e tem fallback sem WebGL', () => {
    const cena = readFileSync('src/lib/faceEngine.ts', 'utf8');
    expect(cena).toContain('classificaGpuTier');
    expect(cena).toContain('perfilQualidadeAdaptativa');
    expect(cena).toContain('MonitorQualidadeAdaptativa');
    expect(cena).toMatch(/sem-webgl|semWebGL|fallback/i);
    expect(cena).toMatch(/prefers-reduced-motion|movimentoReduzido|prefersReducedMotion/);
  });
});
