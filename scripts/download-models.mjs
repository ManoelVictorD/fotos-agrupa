/**
 * download-models.mjs — baixa os modelos do face-api.js para `public/models/`.
 *
 * Os modelos são arquivos LOCAIS do app (nunca CDN em tempo de execução):
 * o app carrega TinyFaceDetector + faceLandmark68 + faceRecognition do
 * disco. Este script é a forma reproduzível de obtê-los (fonte:
 * github.com/vladmandic/face-api, pasta `model/`, licença MIT do projeto).
 * Os arquivos baixados SÃO commitados no repo (o app precisa deles offline).
 *
 * INTEGRIDADE (CodeQL js/http-to-file-access #11, auditoria dupla 10/12/2026):
 * dado de rede nunca vai para o disco sem verificação — cada arquivo tem o
 * SHA-256 esperado no MANIFEST abaixo (hashes dos arquivos commitados,
 * conferidos contra o upstream em 2026-12-10: os 6 arquivos baixados de
 * raw.githubusercontent.com/vladmandic/face-api/master/model batem byte a
 * byte com os commitados). O download só é gravado se o hash bater; se o
 * upstream mudar um modelo, o script falha fechado (nada é gravado) e o
 * MANIFEST tem que ser regenerado após conferir a origem
 * (`sha256sum public/models/*` depois de baixar do upstream).
 *
 * TOCTOU (CodeQL js/file-system-race #10, auditoria dupla 10/12/2026):
 * não há mais `existsSync` + escrita. O arquivo existente é LIDO e o hash
 * é comparado — a leitura é a própria verificação; a escrita só acontece
 * com conteúdo já verificado, sem check-then-write.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'models');
const BASE = 'https://raw.githubusercontent.com/vladmandic/face-api/master/model';

const FILES = [
  'tiny_face_detector_model-weights_manifest.json',
  'tiny_face_detector_model.bin',
  'face_landmark_68_model-weights_manifest.json',
  'face_landmark_68_model.bin',
  'face_recognition_model-weights_manifest.json',
  'face_recognition_model.bin',
];

// SHA-256 dos arquivos commitados em public/models/ — conferidos contra o
// upstream (vladmandic/face-api, pasta model/) em 2026-12-10.
const MANIFEST = {
  'tiny_face_detector_model-weights_manifest.json':
    '5d1af4849ac48d5b985f4a9b16010c512353ddd6fcc63d50fd0bc9e9e64296e5',
  'tiny_face_detector_model.bin':
    'b7503ce7df31039b1c43316a9b865cab6a70dd748cc602d3fa28b551503c3871',
  'face_landmark_68_model-weights_manifest.json':
    'ca4886639f86e99b39fed0c155f81b63317225773bd9616716e887b0153389c9',
  'face_landmark_68_model.bin':
    '4611ef65c87d836d03d684b30eec4d195d8b219fa1dd58fc58945831c6b9299b',
  'face_recognition_model-weights_manifest.json':
    'cbaffa501b0b9275a12b63357a6843e7e30c054e1c9151e1a5f879b26e32986b',
  'face_recognition_model.bin':
    'b413e420d6840b2775fba32008db6f3cddb07d485967fb42cfcf379c16a8c589',
};

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

mkdirSync(OUT, { recursive: true });
for (const file of FILES) {
  const target = join(OUT, file);
  const expected = MANIFEST[file];
  let existing = null;
  try {
    existing = readFileSync(target);
  } catch (err) {
    // ENOENT = ainda não existe: baixar abaixo. Outro erro propaga.
    if (err.code !== 'ENOENT') throw err;
  }
  if (existing && sha256(existing) === expected) {
    console.log(`já existe (sha256 OK): ${file}`);
    continue;
  }
  if (existing) console.log(`hash local diferente — a baixar de novo: ${file}`);
  const res = await fetch(`${BASE}/${file}`);
  if (!res.ok) {
    console.error(`FALHOU ${file}: HTTP ${res.status}`);
    process.exit(1);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const actual = sha256(buf);
  if (actual !== expected) {
    console.error(
      `HASH DIFERENTE ${file}: esperado ${expected}, recebido ${actual} — ficheiro NÃO gravado (o upstream mudou? regenerar o MANIFEST após conferir a origem).`,
    );
    process.exit(1);
  }
  writeFileSync(target, buf);
  console.log(`baixado: ${file} (${buf.length} bytes, sha256 OK)`);
}
console.log('Modelos prontos em public/models/');
