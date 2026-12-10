/**
 * download-models.mjs — baixa os modelos do face-api.js para `public/models/`.
 *
 * Os modelos são arquivos LOCAIS do app (nunca CDN em tempo de execução):
 * o app carrega TinyFaceDetector + faceLandmark68 + faceRecognition do
 * disco. Este script é a forma reproduzível de obtê-los (fonte:
 * github.com/vladmandic/face-api, pasta `model/`, licença MIT do projeto).
 * Os arquivos baixados SÃO commitados no repo (o app precisa deles offline).
 */
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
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

mkdirSync(OUT, { recursive: true });
for (const file of FILES) {
  const target = join(OUT, file);
  if (existsSync(target)) {
    console.log(`já existe: ${file}`);
    continue;
  }
  const res = await fetch(`${BASE}/${file}`);
  if (!res.ok) {
    console.error(`FALHOU ${file}: HTTP ${res.status}`);
    process.exit(1);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(target, buf);
  console.log(`baixado: ${file} (${buf.length} bytes)`);
}
console.log('Modelos prontos em public/models/');
