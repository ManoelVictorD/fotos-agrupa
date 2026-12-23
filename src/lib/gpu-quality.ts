// Qualidade adaptativa por GPU medida (baseline A169, regra 92).
// A cena 3D nao presume hardware forte: o tier nasce de sinais medidos
// do aparelho (renderer WebGL, memoria, nucleos, tela) e do benchmark
// de frame time em execucao. Cada nivel degrada de forma digna
// (pixelRatio, antialias, sombra, particulas, segmentos) sem mudar a
// composicao nem esconder dado. Sem WebGL, o tier "sem-webgl" manda a
// cena para o fallback visivel com o mesmo conteudo e a mesma acao.
// Referencia de conceito: pmndrs/detect-gpu (tier declarado por GPU),
// aqui sem dependencia nova: sonda propria gratuita e testavel.

export type GpuTier = 'alto' | 'medio' | 'baixo' | 'sem-webgl';

export interface SinaisGpu {
  webgl: boolean;
  renderer?: string;
  memoriaGb?: number;
  nucleos?: number;
  movel?: boolean;
  frameTimeMedioMs?: number;
}

export interface PerfilQualidade {
  tier: GpuTier;
  pixelRatioMax: number;
  antialias: boolean;
  sombras: boolean;
  mapaSombra: number;
  fracaoParticulas: number;
  segmentos: number;
  rotacaoAutomatica: boolean;
}

const PERFIS: Record<GpuTier, PerfilQualidade> = {
  alto: { tier: 'alto', pixelRatioMax: 2, antialias: true, sombras: true, mapaSombra: 2048, fracaoParticulas: 1, segmentos: 48, rotacaoAutomatica: true },
  medio: { tier: 'medio', pixelRatioMax: 1.5, antialias: true, sombras: true, mapaSombra: 1024, fracaoParticulas: 0.55, segmentos: 32, rotacaoAutomatica: true },
  baixo: { tier: 'baixo', pixelRatioMax: 1, antialias: false, sombras: false, mapaSombra: 512, fracaoParticulas: 0.25, segmentos: 16, rotacaoAutomatica: false },
  'sem-webgl': { tier: 'sem-webgl', pixelRatioMax: 1, antialias: false, sombras: false, mapaSombra: 0, fracaoParticulas: 0, segmentos: 0, rotacaoAutomatica: false },
};

const SOFTWARE = /swiftshader|llvmpipe|software|basic render|mesa offscreen/i;
const GPU_FRACA = /mali-[gt]?[0-4][0-9]*\b|adreno[^0-9]*[1-4][0-9]{2}\b|powervr sgx|intel.*hd graphics (2000|3000|4000)|geforce (gt|mx) [0-4]\d{2}/i;
const GPU_FORTE = /apple m[1-9]|rtx|radeon rx|geforce gtx 1[6-9]|intel arc|adreno[^0-9]*[7-9][0-9]{2}/i;

/** Classifica o tier da GPU a partir de sinais medidos ou declarados. */
export function classificaGpuTier(sinais: SinaisGpu): GpuTier {
  if (!sinais.webgl) return 'sem-webgl';
  const renderer = sinais.renderer ?? '';
  if (SOFTWARE.test(renderer)) return 'baixo';
  if (sinais.frameTimeMedioMs !== undefined) {
    if (sinais.frameTimeMedioMs >= 34) return 'baixo';
    if (sinais.frameTimeMedioMs >= 21) return 'medio';
  }
  if (GPU_FRACA.test(renderer)) return 'baixo';
  if ((sinais.memoriaGb !== undefined && sinais.memoriaGb <= 2) ||
      (sinais.nucleos !== undefined && sinais.nucleos <= 2)) return 'baixo';
  if (GPU_FORTE.test(renderer) && (sinais.memoriaGb ?? 8) > 4) return 'alto';
  if (sinais.movel || (sinais.memoriaGb !== undefined && sinais.memoriaGb <= 4) ||
      (sinais.nucleos !== undefined && sinais.nucleos <= 4)) return 'medio';
  return 'medio';
}

export function perfilQualidadeAdaptativa(tier: GpuTier): PerfilQualidade {
  return PERFIS[tier];
}

/** Pixel ratio efetivo: nunca acima do teto do tier nem do aparelho. */
export function pixelRatioDoTier(perfil: PerfilQualidade, pixelRatioAparelho: number): number {
  const aparelho = pixelRatioAparelho > 0 ? pixelRatioAparelho : 1;
  return Math.min(perfil.pixelRatioMax, aparelho);
}

/** Quantidade de particulas decorativas apos a degradacao do tier. */
export function particulasDoTier(base: number, perfil: PerfilQualidade): number {
  if (base <= 0 || perfil.fracaoParticulas <= 0) return 0;
  return Math.max(1, Math.round(base * perfil.fracaoParticulas));
}

const ORDEM: GpuTier[] = ['sem-webgl', 'baixo', 'medio', 'alto'];

/**
 * Benchmark de frame time: com amostras suficientes, frame lento
 * degrada um nivel e frame rapido sustentado sobe um nivel (o
 * antialias de criacao nao muda; pixelRatio, sombra e particulas sim).
 */
export interface LimitesFrameTime {
  amostrasMinimas?: number;
  limiteLentoMs?: number;
  limiteRapidoMs?: number;
}

export function ajustaTierPorFrameTime(
  tier: GpuTier,
  frameTimesMs: number[],
  limites: LimitesFrameTime = {},
): GpuTier {
  const minimo = limites.amostrasMinimas ?? 30;
  if (tier === 'sem-webgl' || frameTimesMs.length < minimo) return tier;
  const media = frameTimesMs.reduce((soma, ms) => soma + ms, 0) / frameTimesMs.length;
  const nivel = ORDEM.indexOf(tier);
  if (media > (limites.limiteLentoMs ?? 24) && nivel > 1) return ORDEM[nivel - 1];
  if (media < (limites.limiteRapidoMs ?? 12) && nivel < ORDEM.length - 1) return ORDEM[nivel + 1];
  return tier;
}

/** Monitor continuo: avalia janelas de frames e avisa a troca de tier. */
export class MonitorQualidadeAdaptativa {
  private amostras: number[] = [];
  tier: GpuTier;
  private readonly aoTrocar: (tier: GpuTier) => void;
  private readonly limites: LimitesFrameTime;
  private readonly janela: number;

  constructor(
    tierInicial: GpuTier,
    aoTrocar: (tier: GpuTier) => void,
    limites: LimitesFrameTime = {},
  ) {
    this.tier = tierInicial;
    this.aoTrocar = aoTrocar;
    this.limites = limites;
    this.janela = Math.max(45, limites.amostrasMinimas ?? 45);
  }

  registrarFrame(frameTimeMs: number): void {
    const teto = Math.max(250, (this.limites.limiteLentoMs ?? 24) * 4);
    if (!(frameTimeMs > 0) || frameTimeMs > teto) return;
    this.amostras.push(frameTimeMs);
    if (this.amostras.length < this.janela) return;
    const novo = ajustaTierPorFrameTime(this.tier, this.amostras, this.limites);
    this.amostras = [];
    if (novo !== this.tier) {
      this.tier = novo;
      this.aoTrocar(novo);
    }
  }
}

interface ContextoSonda {
  getExtension: (nome: string) => { UNMASKED_RENDERER_WEBGL: number } | null;
  getParameter: (param: number) => unknown;
}
interface DocumentoSonda {
  createElement: (tag: string) => { getContext: (tipo: string) => ContextoSonda | null };
}
interface NavegadorSonda {
  hardwareConcurrency?: number;
  deviceMemory?: number;
  userAgent?: string;
  userAgentData?: { mobile?: boolean };
}

/** Sonda os sinais da GPU sem logar no console e sem reter o contexto. */
export function sondaSinaisGpu(
  doc: DocumentoSonda = document as unknown as DocumentoSonda,
  nav: NavegadorSonda = navigator as unknown as NavegadorSonda,
): SinaisGpu {
  const base: SinaisGpu = {
    webgl: false,
    memoriaGb: nav.deviceMemory,
    nucleos: nav.hardwareConcurrency,
    movel: nav.userAgentData?.mobile ?? /android|iphone|ipad|mobile/i.test(nav.userAgent ?? ''),
  };
  try {
    const canvas = doc.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl) return base;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    const perder = gl.getExtension('WEBGL_lose_context') as unknown as { loseContext?: () => void } | null;
    perder?.loseContext?.();
    return { ...base, webgl: true, renderer };
  } catch {
    return base;
  }
}

/** Movimento reduzido do sistema: cena estatica, sem rotacao automatica. */
export function movimentoReduzido(
  win: { matchMedia?: (consulta: string) => { matches: boolean } } = window,
): boolean {
  if (typeof win.matchMedia !== 'function') return false;
  return win.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
