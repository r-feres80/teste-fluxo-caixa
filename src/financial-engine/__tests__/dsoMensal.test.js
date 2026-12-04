import { describe, it, expect } from "vitest";
import { calcularDSOMensal } from "../aging.js";

const t = (id, emissao, venc, valor, extra = {}) => ({
  id, tipo: "Entrada", contaGerencialId: "pc1.01.01", situacao: "Em aberto",
  dataEmissao: emissao, dataVencimento: venc, valor, ...extra,
});

describe("calcularDSOMensal", () => {
  const base = [
    t("a", "2026-11-05", "2026-12-05", 100),                       // aberto em 30/11
    t("b", "2026-11-10", "2026-11-20", 50, { situacao: "Realizado", dataPagamento: "2026-11-25" }), // baixado antes de 30/11
    t("c", "2026-11-20", "2026-12-20", 50, { situacao: "Realizado", dataPagamento: "2026-12-02" }), // aberto em 30/11, pago em dez
    t("d", "2026-12-02", "2026-12-30", 999),                       // dezembro: fora do mês fechado
    t("e", "2026-11-12", "2026-12-12", 500, { contaGerencialId: "pc4.01" }), // não é receita operacional
    t("f", "2026-11-15", "2026-12-15", 70, { situacao: "Cancelado" }),
  ];

  it("início do mês (< 15 dias úteis): usa o mês fechado anterior, sem janela de 90 dias", () => {
    const r = calcularDSOMensal(base, "2026-12-04", 15);
    expect(r.usouMesFechado).toBe(true);
    expect(r.diasUteisDecorridos).toBe(4);
    expect(r.ref).toBe("2026-11-30");
    expect(r.dias).toBe(30);
    expect(r.faturamento).toBe(200);      // a + b + c (nov, pc1.01, não cancelado)
    expect(r.carteira).toBe(150);         // a + c em aberto em 30/11
    expect(r.dso).toBeCloseTo((150 / 200) * 30, 6);
    expect(r.rotuloMes).toBe("nov/26");
  });

  it("mês corrente com >= 15 dias úteis: usa o próprio mês até a data-base", () => {
    const r = calcularDSOMensal(base, "2026-12-22", 15);
    expect(r.usouMesFechado).toBe(false);
    expect(r.ref).toBe("2026-12-22");
    expect(r.dias).toBe(22);
    expect(r.faturamento).toBe(999);
    expect(r.carteira).toBe(1099);        // a + d em aberto (c baixado em 02/12)
  });
});
