// Fotos Agrupa — motor de detecção facial (face-api.js, 100% local).
//
// Modelos (TinyFaceDetector + 68 landmarks + recognition) são carregados
// de arquivos LOCAIS (`public/models/`) — nunca de CDN. Nenhum byte de
// imagem sai da máquina: a detecção roda no WebGL/CPU do próprio aparelho.
//
// Referências do arsenal: PyImageSearch (face recognition, agrupamento,
// liveness) via `project-based-learning`; `tauri-apps/tauri` como
// referência de desktop (este projeto usa Electron porque a VM de build
// não tem toolchain Rust — ver docs/architecture.md).

// O pacote tem dois builds: `main` aponta para o build Node (que exige
// @tensorflow/tfjs-node) e `browser`/`module` para o build ESM do navegador.
// O app roda no renderer (navegador/Electron) e os testes rodam no Node —
// importar o build ESM do navegador nos dois casos evita a dependência
// nativa tfjs-node e garante que o código testado é o mesmo do app.
import * as faceapi from '@vladmandic/face-api/dist/face-api.esm.js';
import type { DetectedFace } from './types';
import {
  MonitorQualidadeAdaptativa,
  classificaGpuTier,
  perfilQualidadeAdaptativa,
  sondaSinaisGpu,
  type GpuTier,
} from './gpu-quality';

// Qualidade adaptativa por GPU medida (A169): o tier define backend e
// tamanho de entrada da deteccao. Sem WebGL utilizavel, o fallback
// visivel e wasm/cpu com a mesma acao e o mesmo agrupamento, so mais
// lento. A animacao de progresso respeita prefers-reduced-motion no
// CSS (src/css/progresso-e-privacidade.css).
export type BackendFacial = 'webgl' | 'wasm' | 'cpu' | 'indefinido';

export interface EstadoMotorFacial {
  tier: GpuTier;
  backend: BackendFacial;
  inputSize: number;
  fallbackSemWebgl: boolean;
}

const INPUT_POR_TIER: Record<GpuTier, number> = {
  alto: 512,
  medio: 416,
  baixo: 320,
  'sem-webgl': 320,
};

let estadoMotor: EstadoMotorFacial = {
  tier: 'medio',
  backend: 'indefinido',
  inputSize: INPUT_POR_TIER.medio,
  fallbackSemWebgl: false,
};

export function estadoMotorFacial(): EstadoMotorFacial {
  return { ...estadoMotor };
}

// Benchmark de tempo de inferencia: foto lenta degrada o tamanho de
// entrada um nivel; rapida sustentada sobe um nivel.
const monitorInferencia = new MonitorQualidadeAdaptativa(
  'medio',
  (tier) => {
    estadoMotor = { ...estadoMotor, tier, inputSize: INPUT_POR_TIER[tier] };
  },
  { amostrasMinimas: 45, limiteLentoMs: 1200, limiteRapidoMs: 250 },
);

let modelsLoaded = false;
let modelsBaseUrl = '';

export function isFaceEngineReady(): boolean {
  return modelsLoaded;
}

/** Carrega os 3 modelos do diretório local informado (ex.: `./models`). */
export async function loadFaceModels(baseUrl: string): Promise<void> {
  if (modelsLoaded && modelsBaseUrl === baseUrl) return;
  const url = baseUrl.replace(/\/$/, '');
  const tf = faceapi.tf as unknown as {
    setBackend?: (name: string) => Promise<boolean>;
    setWasmPaths?: (prefix: string) => void;
    ready?: () => Promise<void>;
  };
  // 1º — caminho dos binários WASM, ANTES de qualquer operação do tfjs.
  // Os arquivos vivem na raiz do app (`public/tfjs-backend-wasm*.wasm`,
  // copiados para `dist/` pelo Vite). Se o backend wasm iniciar antes
  // disso, ele busca o .wasm relativo ao bundle, recebe o index.html do
  // fallback do servidor e a inicialização falha.
  try {
    tf.setWasmPaths?.(url.replace(/models$/, ''));
  } catch {
    // Sem backend wasm — segue com webgl/cpu.
  }
  // 2º — escolha explícita do backend ANTES de qualquer operação do tfjs:
  // o tfjs tenta webgl → wasm → cpu e registra no console quando o webgl
  // falha ("Could not get context for WebGL", "Initialization of backend
  // webgl failed") — mensagens que quebrariam o console silencioso (A39)
  // em ambientes sem WebGL (headless, VM sem GPU). Detectar a
  // disponibilidade com um canvas próprio não gera log — mas o teste tem
  // que usar OS MESMOS atributos que o tfjs usa (incluindo
  // failIfMajorPerformanceCaveat): um getContext() simples retorna
  // contexto no SwiftShader, mas o tfjs recusa o software rendering e
  // registra o erro. Se não houver WebGL usável pelo tfjs, fixar o
  // backend wasm de uma vez; se houver, deixar o tfjs escolher o webgl
  // (o mais rápido). O await de setBackend + ready garante o backend
  // inicializado antes de carregar os modelos.
  // Tier medido antes de escolher o backend (A169).
  const tierMedido = classificaGpuTier(sondaSinaisGpu());
  estadoMotor = {
    tier: tierMedido,
    backend: 'indefinido',
    inputSize: INPUT_POR_TIER[tierMedido],
    fallbackSemWebgl: tierMedido === 'sem-webgl',
  };
  monitorInferencia.tier = tierMedido === 'sem-webgl' ? 'baixo' : tierMedido;
  try {
    const glAttrs = {
      alpha: false,
      antialias: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      depth: false,
      stencil: false,
      failIfMajorPerformanceCaveat: true,
    } as WebGLContextAttributes;
    const probe =
      document.createElement('canvas').getContext('webgl2', glAttrs) ??
      document.createElement('canvas').getContext('webgl', glAttrs);
    // Degradacao digna: GPU forte/media usa WebGL; tier baixo e
    // sem-webgl vao para wasm; se wasm falhar, cpu. Nunca sem saida.
    const perfil = perfilQualidadeAdaptativa(estadoMotor.tier);
    const preferido: BackendFacial =
      probe && perfil.antialias ? 'webgl' : 'wasm'; // antialias so nos tiers alto/medio
    const tentativas: BackendFacial[] =
      preferido === 'webgl' ? ['webgl', 'wasm', 'cpu'] : ['wasm', 'cpu'];
    let backend: BackendFacial = 'indefinido';
    for (const candidato of tentativas) {
      try {
        const ok = await tf.setBackend?.(candidato);
        if (ok !== false) {
          backend = candidato;
          break;
        }
      } catch {
        // Tenta o proximo backend da lista.
      }
    }
    estadoMotor = {
      ...estadoMotor,
      backend,
      fallbackSemWebgl: backend !== 'webgl',
    };
    await tf.ready?.();
  } catch {
    // Sem canvas (ambiente de teste) — o tfjs escolhe sozinho.
  }
  // loadFromUri recebe o DIRETÓRIO dos modelos: cada rede acrescenta o
  // nome do próprio modelo (ex.: tiny_face_detector_model) ao caminho.
  // Passar o caminho completo do modelo duplica o nome e o manifest
  // volta 404 (o preview devolve index.html e o JSON.parse falha).
  await faceapi.nets.tinyFaceDetector.loadFromUri(url);
  await faceapi.nets.faceLandmark68Net.loadFromUri(url);
  await faceapi.nets.faceRecognitionNet.loadFromUri(url);
  modelsLoaded = true;
  modelsBaseUrl = url;
}

export interface DetectedFaceInput {
  image: HTMLImageElement | HTMLCanvasElement;
  photoId: string;
}

/**
 * Detecta todos os rostos de uma imagem e devolve os embeddings.
 * Lança erro se os modelos ainda não foram carregados (fail-closed, A30).
 */
export async function detectFaces({ image, photoId }: DetectedFaceInput): Promise<DetectedFace[]> {
  if (!modelsLoaded) {
    throw new Error('Modelos faciais ainda não carregados — chame loadFaceModels antes de detectar.');
  }
  const inicio = performance.now();
  const detections = await faceapi
    .detectAllFaces(
      image,
      new faceapi.TinyFaceDetectorOptions({
        inputSize: estadoMotor.inputSize,
        scoreThreshold: 0.5,
      }),
    )
    .withFaceLandmarks()
    .withFaceDescriptors();
  monitorInferencia.registrarFrame(performance.now() - inicio);
  return detections.map((d, i) => ({
    key: `${photoId}:${i}`,
    box: {
      x: Math.max(0, Math.round(d.detection.box.x)),
      y: Math.max(0, Math.round(d.detection.box.y)),
      width: Math.round(d.detection.box.width),
      height: Math.round(d.detection.box.height),
    },
    descriptor: Array.from(d.descriptor),
    score: d.detection.score,
  }));
}

/** Descarrega os modelos (usado nos testes e ao trocar de biblioteca). */
export function __resetFaceEngineForTests(): void {
  modelsLoaded = false;
  modelsBaseUrl = '';
  estadoMotor = {
    tier: 'medio',
    backend: 'indefinido',
    inputSize: INPUT_POR_TIER.medio,
    fallbackSemWebgl: false,
  };
}
