// Recalibração da massa demo de AR (calibrarAgingARDemo): garante a meta de
// portfólio saudável na data de hoje e nos próximos 60 dias (datas fixas da
// massa envelhecem; a calibração é relativa à data de carga).
import { describe, it, expect } from "vitest";
import raw from "../../data/lancamentosImportados.json" with { type: "json" };
import { baixarAPVencidoDemo, calibrarAgingARDemo } from "../../data/demoData.js";
import { calcularCarteiraEAging, calcularAging3Faixas } from "../aging.js";
import { addDaysISO, getDataAtualSistema } from "../../utils/dateUtils.js";

const faixas = (hoje) => {
  const L = calibrarAgingARDemo(baixarAPVencidoDemo(raw, hoje), hoje).filter((l) => l.tipo === "Entrada" && !l.transferencia);
  const { abertos } = calcularCarteiraEAging(L, hoje);
  return { r: calcularAging3Faixas(abertos, hoje, 4), L };
};

describe("massa demo AR — aging saudável", () => {
  [0, 1, 7, 15, 30, 60].forEach((n) => {
    it(`hoje+${n}: em dia 95-97%, atraso 1-90 2-3%, +90 1-2%, dentro da meta`, () => {
      const { r } = faixas(addDaysISO(getDataAtualSistema(), n));
      expect(r.emDiaPct).toBeGreaterThanOrEqual(95);
      expect(r.emDiaPct).toBeLessThanOrEqual(97);
      expect(r.atraso1a90Pct).toBeGreaterThanOrEqual(2);
      expect(r.atraso1a90Pct).toBeLessThanOrEqual(3);
      expect(r.inad90Pct).toBeGreaterThanOrEqual(1);
      expect(r.inad90Pct).toBeLessThanOrEqual(2);
      expect(r.dentroDaMeta).toBe(true);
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
});
