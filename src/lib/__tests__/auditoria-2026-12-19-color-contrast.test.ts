/**
 * Regressão auditoria especializada 19/12/2026 (AUD-04): axe serious
 * color-contrast x6 (selo do hero, botões primário/sálvia e rodapé) e
 * heading-order nos passos. Contraste AA calculado das variáveis reais.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { lerCssCascata } from "./ler-css";
const css = lerCssCascata();
const empty = readFileSync("src/components/EmptyState.tsx", "utf8");

function variavel(nome: string): string {
  const m = css.match(new RegExp(`--${nome}: *(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`variável --${nome} ausente`);
  return m[1];
}
function luminancia(hex: string): number {
  const canais = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = canais.map((c) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4),
  );
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}
function contraste(a: string, b: string): number {
  const [la, lb] = [luminancia(a), luminancia(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

describe("auditoria 19/12/2026: color-contrast AA", () => {
  it("terracota sobre papel e branco sobre terracota passam de 4,5:1", () => {
    expect(contraste(variavel("terra"), variavel("paper"))).toBeGreaterThanOrEqual(4.5);
    expect(contraste("#ffffff", variavel("terra"))).toBeGreaterThanOrEqual(4.5);
  });
  it("branco sobre sálvia passa de 4,5:1", () => {
    expect(contraste("#ffffff", variavel("sage"))).toBeGreaterThanOrEqual(4.5);
  });
  it("tinta fraca do rodapé sobre papel passa de 4,5:1", () => {
    expect(contraste(variavel("ink-faint"), variavel("paper"))).toBeGreaterThanOrEqual(4.5);
  });
  it("passos usam h2 depois do h1, sem pular nível", () => {
    expect(empty).not.toContain("<h3>");
    expect(empty).toContain("<h2>");
  });
});
