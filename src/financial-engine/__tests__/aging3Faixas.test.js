// Aging AR em 3 faixas (Em dia / 1–90 / +90) + meta de inadimplência +90.
// Parte 1: casos sintéticos com fronteiras. Parte 2: massa demo real, com
// conferência independente (recalcula sem usar a função) e evidência em
// qa-evidence/aging3faixas.md.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import * as demo from "../../data/demoData.js";
import { DEFAULT_PARAMETROS } from "../../config/appConfig.js";
import { getDataAtualSistema, diffDaysISO } from "../../utils/dateUtils.js";
import { calcularAging3Faixas, calcularCarteiraEAging } from "../aging.js";

const t = (dataVencimento, valor) => ({ tipo: "Entrada", situacao: "Previsto", dataVencimento, valor });

describe("calcularAging3Faixas — fronteiras", () => {
  const ref = "2026-12-04";
  const abertos = [
    t("2026-12-04", 100), // 0 dias → em dia
    t("2026-12-20", 200), // a vencer → em dia
    t("2026-12-03", 300), // 1 dia → 1–90
    t("2026-09-05", 400), // 90 dias → 1–90
    t("2026-09-04", 500), // 91 dias → +90
  ];
  const r = calcularAging3Faixas(abertos, ref, 4);
  it("separa valores nas faixas certas", () => {
    expect(r.emDia).toBe(300);
    expect(r.atraso1a90).toBe(700);
    expect(r.inad90).toBe(500);
    expect(r.total).toBe(1500);
  });
  it("% soma 100 e status da meta", () => {
    expect(r.emDiaPct + r.atraso1a90Pct + r.inad90Pct).toBeCloseTo(100, 6);
    expect(r.inad90Pct).toBeCloseTo(33.333, 2);
    expect(r.dentroDaMeta).toBe(false);
    expect(calcularAging3Faixas([t("2026-12-10", 100)], ref, 4).dentroDaMeta).toBe(true);
  });
  it("carteira vazia não divide por zero", () => {
    const v = calcularAging3Faixas([], ref, 4);
    expect(v.emDiaPct).toBe(0);
    expect(v.dentroDaMeta).toBe(true);
  });
});

describe("calcularAging3Faixas — massa demo real", () => {
  it("bate com recálculo independente e com o total vencido existente", () => {
    const hoje = getDataAtualSistema();
    const meta = DEFAULT_PARAMETROS.metaInadimplencia90Pct;
    expect(meta).toBe(4);
    const linhas = [];
    const brl = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    const pct = (v) => `${v.toFixed(2).replace(".", ",")}%`;
    for (const empresaId of ["TODAS", ...demo.demoEmpresas.map((e) => e.id)]) {
      const ar = demo.demoLancamentos.filter((l) => l.tipo === "Entrada" && !l.transferencia && (empresaId === "TODAS" || l.empresaId === empresaId));
      const { abertos, totalVencido, totalCarteira } = calcularCarteiraEAging(ar, hoje);
      const r = calcularAging3Faixas(abertos, hoje, meta);
      // recálculo independente
      let a = 0, b = 0, c = 0;
      for (const l of abertos) { const d = diffDaysISO(l.dataVencimento, hoje); if (d <= 0) a += l.valor; else if (d <= 90) b += l.valor; else c += l.valor; }
      expect(r.emDia).toBeCloseTo(a, 2);
      expect(r.atraso1a90).toBeCloseTo(b, 2);
      expect(r.inad90).toBeCloseTo(c, 2);
      expect(r.total).toBeCloseTo(totalCarteira, 2);
      expect(r.atraso1a90 + r.inad90).toBeCloseTo(totalVencido, 2);
      linhas.push(`| ${empresaId} | ${brl(r.total)} | ${brl(r.emDia)} (${pct(r.emDiaPct)}) | ${brl(r.atraso1a90)} (${pct(r.atraso1a90Pct)}) | ${brl(r.inad90)} (${pct(r.inad90Pct)}) | ${r.dentroDaMeta ? "Dentro da meta" : "Acima da meta"} |`);
    }
    const out = [
      `# Aging AR 3 faixas — massa demo (data ${hoje}, meta +90d ${meta}%)`, "",
      "| Empresa | Carteira AR aberta | Em dia | Atraso 1–90 | Inadimpl. +90 | Status meta |",
      "|---|---|---|---|---|---|", ...linhas, "",
    ].join("\n");
    fs.mkdirSync("qa-evidence", { recursive: true });
    fs.writeFileSync(path.join("qa-evidence", "aging3faixas.md"), out);
  });
});
