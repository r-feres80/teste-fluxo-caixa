import { describe, it, expect } from "vitest";
import {
  calcularCoberturaCaixaDias,
  calcularLiquidezSeca,
  calcularLiquidezCorrente,
} from "../indicadoresCaixa.js";

describe("indicadoresCaixa (base reaproveitada pelos alertas P15)", () => {
  it("cobertura de caixa = caixa ÷ (saídas/dias)", () => {
    // saídas 90.000 em 30d → 3.000/dia; caixa 60.000 → 20 dias
    expect(calcularCoberturaCaixaDias(60000, -90000, 30)).toBe(20);
    expect(calcularCoberturaCaixaDias(60000, 0, 30)).toBeNull();
  });
  it("liquidez seca e corrente (proxy com AP em aberto)", () => {
    expect(calcularLiquidezSeca(50, 50, 100)).toBe(1);
    expect(calcularLiquidezCorrente(50, 50, 50, 100)).toBe(1.5);
    expect(calcularLiquidezCorrente(1, 1, 1, 0)).toBeNull();
  });
});
