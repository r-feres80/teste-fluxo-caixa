// Recalibração da massa demo de AR (calibrarAgingARDemo): garante o perfil
// decidido (vencido ~8,5%, até 45 dias) na data de hoje e nos próximos 60 dias (datas fixas da
// massa envelhecem; a calibração é relativa à data de carga).
import { describe, it, expect } from "vitest";
import raw from "../../data/lancamentosImportados.json" with { type: "json" };
import { baixarAPVencidoDemo, calibrarAgingARDemo } from "../../data/demoData.js";
import { calcularCarteiraEAging, calcularAging3Faixas, calcularEvolucaoInadimplenciaCarteira } from "../aging.js";
import { addDaysISO, getDataAtualSistema, diffDaysISO } from "../../utils/dateUtils.js";

const faixas = (hoje) => {
  const L = calibrarAgingARDemo(baixarAPVencidoDemo(raw, hoje), hoje).filter((l) => l.tipo === "Entrada" && !l.transferencia && !((l.dataEmissao || "") > hoje)); // base da tela: faturado até a data-base
  const { abertos } = calcularCarteiraEAging(L, hoje);
  return { r: calcularAging3Faixas(abertos, hoje, 4), L };
};

describe("massa demo AR — aging saudável", () => {
  [0, 1, 7, 15, 30, 60].forEach((n) => {
    it(`hoje+${n}: vencido 8-9%, todo com até 45 dias, nada em +90, poucos títulos`, () => {
      const hoje = addDaysISO(getDataAtualSistema(), n);
      const { r, L } = faixas(hoje);
      expect(r.atraso1a90Pct).toBeGreaterThanOrEqual(8);
      expect(r.atraso1a90Pct).toBeLessThanOrEqual(9);
      expect(r.inad90).toBe(0);
      const { abertos } = calcularCarteiraEAging(L, hoje);
      const vencidos = abertos.filter((l) => diffDaysISO(l.dataVencimento, hoje) > 0);
      vencidos.forEach((l) => expect(diffDaysISO(l.dataVencimento, hoje)).toBeLessThanOrEqual(45));
      expect(vencidos.length).toBeLessThanOrEqual(abertos.length * 0.12);
    });
  });

  it("só altera dataVencimento de Entradas em aberto (valor, competência, baixa intactos)", () => {
    const hoje = getDataAtualSistema();
    const base = baixarAPVencidoDemo(raw, hoje);
    const { L } = faixas(hoje);
    const porId = new Map(base.map((l) => [l.id, l]));
    const todos = calibrarAgingARDemo(base, hoje);
    expect(todos.length).toBe(base.length);
    todos.forEach((l) => {
      const o = porId.get(l.id);
      if (!l.agingRecalibradoDemo) { expect(l).toBe(o); return; }
      expect(o.tipo).toBe("Entrada");
      expect(o.situacao === "Previsto" || o.situacao === "Em aberto").toBe(true);
      expect({ ...l, dataVencimento: o.dataVencimento, agingRecalibradoDemo: undefined }).toEqual({ ...o, agingRecalibradoDemo: undefined });
      expect(l.dataVencimento >= l.dataEmissao).toBe(true);
    });
    expect(L.length).toBeGreaterThan(0);
  });

  it("Evolução Mensal: mês atual = mesmo % do card (vencido ÷ carteira)", () => {
    const hoje = getDataAtualSistema();
    const { r, L } = faixas(hoje);
    const serie = calcularEvolucaoInadimplenciaCarteira(L, hoje, 6);
    expect(serie).toHaveLength(6);
    expect(serie[5].pct).toBeCloseTo(r.atraso1a90Pct + r.inad90Pct, 6);
  });
});
