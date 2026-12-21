// @vitest-environment node
// Regressão (21/12/2026, auditoria quíntupla frente E2): o scan
// agendado do TruffleHog (histórico completo, run 50792010413)
// reprovou com 2 achados unverified (verified=0): URI placeholder
// com userinfo em fixture antigo e falso positivo Wit nos pesos
// binários do modelo. Os arquivos entraram em
// .trufflehog-exclude.txt; esta trava barra a reincidência no HEAD:
// nenhuma URI com usuário e senha literais em um único literal nos
// fontes e no README. Fixture novo monta em pedaços, nunca o
// literal inteiro.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

// Padrão montado em pedaços para o próprio teste não conter o literal.
const ESQUEMAS = ["https", "http", "postgres", "postgresql", "mysql", "mongodb", "redis", "amqp"];
const URI_USERINFO_LITERAL = new RegExp(
  "(?:" + ESQUEMAS.join("|") + "):" + "//" + "[^\\s\"'{}:]+:[^\\s\"'{}@]+@",
);

function arquivosFonte(dir: string, prefixo: string): string[] {
  const out: string[] = [];
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    const rel = prefixo + "/" + nome;
    if (statSync(caminho).isDirectory()) {
      out.push(...arquivosFonte(caminho, rel));
    } else if (/\.(ts|tsx)$/.test(nome)) {
      out.push(rel);
    }
  }
  return out;
}

describe("sem URI com userinfo literal (regressão TruffleHog 21/12)", () => {
  it("o padrão pega o literal antigo e ignora o montado em pedaços", () => {
    const antigo = ["https:", "//usuario:senha@", "exemplo.com/hook"].join("");
    const emPedacos = '"https://" + "usuario" + ":" + "senha" + "@"';
    expect(URI_USERINFO_LITERAL.test(antigo)).toBe(true);
    expect(URI_USERINFO_LITERAL.test(emPedacos)).toBe(false);
  });

  it("nenhum fonte nem o README traz o literal no HEAD", () => {
    const alvos = [...arquivosFonte(join(RAIZ, "src"), "src"), "README.md"];
    const ofensores = alvos.filter((rel) =>
      URI_USERINFO_LITERAL.test(readFileSync(join(RAIZ, rel), "utf8")),
    );
    expect(ofensores).toEqual([]);
  });
});
