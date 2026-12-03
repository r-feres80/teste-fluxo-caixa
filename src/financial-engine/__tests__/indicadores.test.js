// Testes unitários dos indicadores P22, P27, P11, P4, P13 e P15.
// Massas sintéticas mínimas, com valores calculáveis à mão (ver comentários).
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { calcularScoreQualidade } from "../scoreQualidade.js";
import { calcularAlertasExecutivos, calcularIndicadoresCicloFinanceiro, alertasCicloFinanceiro } from "../alertas.js";
import { calcularAplicacoesFinanceiras } from "../aplicacoesFinanceiras.js";
import { construirResumoExecutivo } from "../resumoExecutivo.js";
import { calcularTabelaSensibilidade, STEPS_SENSIBILIDADE } from "../cenarios.js";
import { DEFAULT_PARAMETROS } from "../../config/appConfig.js";

const P = DEFAULT_PARAMETROS;
const lanc = (o) => ({
  empresaId: "e1", contaGerencialId: null, clienteFornecedorId: "x", transferencia: false,
  dataPagamento: null, competencia: (o.dataVencimento ?? "2026-06-01").slice(0, 7), ...o,
});
const alertasBase = { caixaConsolidado: 1e9, menorProjetado: null, parametros: P, agingAR: { totalVencido: 0 }, agingAP: { totalVencido: 0 }, concentracaoClientes: [], concentracaoFornecedores: [], desviosOrcamentarios: [], vencimentosProximosAP: [], vencimentosProximosAR: [] };

// ── P27 ────────────────────────────────────────────────────────────────────
describe("P27 — alerta de conciliação pendente", () => {
  const prev = [
    lanc({ tipo: "Entrada", situacao: "Previsto", dataVencimento: "2026-06-10", valor: 100 }), // vencido → conta
    lanc({ tipo: "Saída", situacao: "Previsto", dataVencimento: "2026-06-14", valor: 50 }),    // vencido → conta
    lanc({ tipo: "Saída", situacao: "Previsto", dataVencimento: "2026-06-15", valor: 999 }),   // vence hoje → não conta
    lanc({ tipo: "Entrada", situacao: "Em aberto", dataVencimento: "2026-06-01", valor: 7 }), // Em aberto vencido → conta (regra do dono 03/12)
    lanc({ tipo: "Entrada", situacao: "Previsto", dataVencimento: "2026-06-01", dataPagamento: "2026-06-02", valor: 999 }), // baixado
  ];
  it("dispara com qtd/valor/entradas/saídas corretos", () => {
    const a = calcularAlertasExecutivos({ ...alertasBase, lancamentosPrevistos: prev, dataReferencia: "2026-06-15" })
      .find((x) => x.tipo === "conciliacao_pendente");
    expect(a).toMatchObject({ severidade: "Média", qtd: 3, valor: 157, entradas: 2, saidas: 1 });
  });
  it("não dispara sem pendência", () => {
    const a = calcularAlertasExecutivos({ ...alertasBase, lancamentosPrevistos: [prev[2], prev[4]], dataReferencia: "2026-06-15" });
    expect(a.find((x) => x.tipo === "conciliacao_pendente")).toBeUndefined();
  });
});

// ── P22 ────────────────────────────────────────────────────────────────────
describe("P22 — score de qualidade de dados", () => {
  const agora = Date.parse("2026-06-15T12:00:00Z");
  const realizados = [
    lanc({ tipo: "Entrada", situacao: "Realizado", valor: 1 }),
    lanc({ tipo: "Entrada", situacao: "Realizado", valor: 1 }),
    lanc({ tipo: "Saída", situacao: "Realizado", valor: 1 }),
    lanc({ tipo: "Saída", situacao: "Realizado", valor: 1, clienteFornecedorId: null }), // 1 de 4 sem parceiro
  ];
  it("tudo em ordem → 100 (verde)", () => {
    const r = calcularScoreQualidade({ alertas: [] }, "2026-06-15T11:00:00Z", realizados.slice(0, 3), agora);
    expect(r.score).toBe(100);
    expect(r.nivel).toBe("verde");
  });
  it("cálculo à mão: 25h, 3 pendentes, 1 desvio, 1/4 sem parceiro → 63 (amarelo)", () => {
    // frescor: 35 × (1 − (25−2)/46) = 17,5 → 18 · conciliação: 25 × 0,6 = 15
    // orçamento: 25 × 0,75 = 18,75 → 19 · completude: 15 × 3/4 = 11,25 → 11
    const resumo = { alertas: [{ tipo: "conciliacao_pendente", qtd: 3 }, { tipo: "desvio_orcamentario" }] };
    const r = calcularScoreQualidade(resumo, "2026-06-14T11:00:00Z", realizados, agora);
    expect(r.fatores.frescor.pts).toBe(18);
    expect(r.fatores.conciliacao.pts).toBe(15);
    expect(r.fatores.orcamento.pts).toBe(19);
    expect(r.fatores.completude.pts).toBe(11);
    expect(r.score).toBe(63);
    expect(r.nivel).toBe("amarelo");
  });
  it("base velha e muito pendente → vermelho", () => {
    const resumo = { alertas: [{ tipo: "conciliacao_pendente", qtd: 50 }, ...Array(3).fill({ tipo: "desvio_orcamentario" })] };
    const r = calcularScoreQualidade(resumo, "2026-06-01T00:00:00Z", realizados, agora);
    expect(r.score).toBe(0 + 0 + 13 + 11);
    expect(r.nivel).toBe("vermelho");
  });
});

// ── P11 ────────────────────────────────────────────────────────────────────
describe("P11 — aplicações financeiras: rendimento projetado, spread CDI, vencimento", () => {
  const contas = [
    { id: "a1", semLiquidez: "true", ativo: true, saldoInicial: 100000, modalidade: "CDB", taxaAnual: 12.5, dataAplicacao: "2026-01-01", dataVencimento: "2026-07-01" },
    { id: "a2", semLiquidez: "true", ativo: true, saldoInicial: 0, modalidade: "LCI", taxaAnual: 9.5, dataAplicacao: "2026-01-01", dataVencimento: "2026-06-01" },
    { id: "a3", semLiquidez: "true", ativo: true, saldoInicial: 10000, modalidade: "CDB", dataAplicacao: "2026-01-01" },
  ];
  const lancs = [
    lanc({ contaBancariaId: "a2", tipo: "Entrada", situacao: "Realizado", transferencia: true, dataPagamento: "2026-02-01", valor: 50000 }),
  ];
  const { linhas, totais } = calcularAplicacoesFinanceiras({ contasBancarias: contas, lancamentos: lancs, dataReferencia: "2026-06-15", taxaCDIReferencia: 10.5, diasAlertaVencimento: 30 });
  const [a1, a2, a3] = linhas;
  it("rendimento projetado 12m = principal × taxa", () => {
    expect(a1.rendimentoProjetado12m).toBeCloseTo(12500);   // 100.000 × 12,5%
    expect(a2.rendimentoProjetado12m).toBeCloseTo(4750);    // 50.000 × 9,5%
    expect(a3.rendimentoProjetado12m).toBeNull();           // sem taxa
    expect(totais.rendimentoProjetado12m).toBeCloseTo(17250);
  });
  it("spread vs CDI em pontos percentuais", () => {
    expect(a1.spreadVsCDI).toBeCloseTo(2.0);
    expect(a2.spreadVsCDI).toBeCloseTo(-1.0);
    expect(a3.spreadVsCDI).toBeNull();
  });
  it("vencimento: alerta em ≤30d, vencida no passado, sem data → nada", () => {
    expect(a1).toMatchObject({ diasParaVencer: 16, alertaVencimento: true, vencida: false });
    expect(a2).toMatchObject({ diasParaVencer: -14, alertaVencimento: false, vencida: true });
    expect(a3).toMatchObject({ diasParaVencer: null, alertaVencimento: false, vencida: false });
  });
});

// ── P13 ────────────────────────────────────────────────────────────────────
describe("P13 — tabela de sensibilidade", () => {
  // Base: RB 1000, deduções −100, custos −400, despesas −200 → EBITDA 300
  const forecastDRE = { receitaBruta: 1000, deducoes: -100, custos: -400, despesasPessoal: -100, despesasAdministrativas: -50, despesasComerciais: -50, outrasDespesasOperacionais: 0, resultadoFinanceiro: 0 };
  const t = calcularTabelaSensibilidade({ forecastDRE, caixaBase: 1000, recebiveisEmAberto: 500, pagaveisEmAberto: 300 });
  const cel = (c, r) => t[STEPS_SENSIBILIDADE.indexOf(c)][STEPS_SENSIBILIDADE.indexOf(r)];
  it("matriz 5×5 com célula central = base", () => {
    expect(t).toHaveLength(5);
    expect(t.every((l) => l.length === 5)).toBe(true);
    expect(cel(0, 0)).toMatchObject({ ebitda: 300, caixa: 1000 });
  });
  it("EBITDA: receita +10% → 390; custos+despesas +10% → 240; ambos −20% → 240", () => {
    expect(cel(0, 10).ebitda).toBeCloseTo(390);  // 990 − 400 − 200
    expect(cel(10, 0).ebitda).toBeCloseTo(240);  // 900 − 440 − 220
    expect(cel(-20, -20).ebitda).toBeCloseTo(720 - 320 - 160); // 240
  });
  it("Caixa 90d: +receita% × recebíveis − custos% × pagáveis", () => {
    expect(cel(10, 10).caixa).toBeCloseTo(1000 + 50 - 30);
    expect(cel(-20, 20).caixa).toBeCloseTo(1000 + 100 + 60);
    expect(cel(20, -20).caixa).toBeCloseTo(1000 - 100 - 60);
  });
});

// ── P15 ────────────────────────────────────────────────────────────────────
describe("P15 — indicadores de ciclo financeiro", () => {
  it("PMR/PMP/ciclo/cobertura/liquidez à mão", () => {
    // AR 60k, recebido 90k em 90d → PMR 60d · AP 20k, pago 90k → PMP 20d
    // caixa 30k / (90k/90) → cobertura 30d · corrente (30+10+60)/20 = 5 · seca (30+60)/20 = 4,5
    const i = calcularIndicadoresCicloFinanceiro({ carteiraAR: 60000, carteiraAP: 20000, recebidoJanela: 90000, pagoJanela: 90000, caixaDisponivel: 30000, aplicacoes: 10000 });
    expect(i).toMatchObject({ pmrDias: 60, pmpDias: 20, cicloDias: 40, coberturaCaixaDias: 30, liquidezCorrente: 5, liquidezSeca: 4.5 });
  });
  it("sem movimento na janela → null (não dispara nada)", () => {
    const i = calcularIndicadoresCicloFinanceiro({ carteiraAR: 1, carteiraAP: 0, recebidoJanela: 0, pagoJanela: 0, caixaDisponivel: 1, aplicacoes: 0 });
    expect(i.pmrDias).toBeNull();
    expect(i.coberturaCaixaDias).toBeNull();
    expect(alertasCicloFinanceiro(i, P)).toEqual([]);
  });
});

describe("P15 — 5 alertas executivos (dispara / não dispara)", () => {
  const saudavel = { pmrDias: 30, pmpDias: 40, cicloDias: -10, coberturaCaixaDias: 60, liquidezCorrente: 2, liquidezSeca: 1.2 };
  const tipos = (ind, p = P) => alertasCicloFinanceiro({ ...saudavel, ...ind }, p).map((a) => a.tipo);
  const achar = (ind, tipo) => alertasCicloFinanceiro({ ...saudavel, ...ind }, P).find((a) => a.tipo === tipo);

  it("cenário saudável não dispara nenhum", () => expect(tipos({})).toEqual([]));

  it("a) PMR > 45d", () => {
    expect(tipos({ pmrDias: 45 })).not.toContain("pmr_acima_limite");
    expect(achar({ pmrDias: 46 }, "pmr_acima_limite")).toMatchObject({ severidade: "Média", dias: 46, limite: 45 });
  });
  it("b) PMP < 30d", () => {
    expect(tipos({ pmpDias: 30 })).not.toContain("pmp_abaixo_limite");
    expect(achar({ pmpDias: 29 }, "pmp_abaixo_limite")).toMatchObject({ severidade: "Média", dias: 29, limite: 30 });
  });
  it("c) ciclo positivo acima do limite derivado (45−30 = 15d) ou explícito", () => {
    expect(tipos({ cicloDias: 15 })).not.toContain("ciclo_financeiro_alto");
    expect(achar({ cicloDias: 16 }, "ciclo_financeiro_alto")).toMatchObject({ severidade: "Média", limite: 15 });
    expect(tipos({ cicloDias: 16 }, { ...P, cicloFinanceiroMaxDias: 20 })).not.toContain("ciclo_financeiro_alto");
  });
  it("d) cobertura < 30d (Média) e < 15d (Alta)", () => {
    expect(tipos({ coberturaCaixaDias: 30 })).not.toContain("cobertura_caixa_baixa");
    expect(achar({ coberturaCaixaDias: 20 }, "cobertura_caixa_baixa").severidade).toBe("Média");
    expect(achar({ coberturaCaixaDias: 10 }, "cobertura_caixa_baixa").severidade).toBe("Alta");
  });
  it("e) liquidez corrente < 1,5 ou seca < 1,0; Alta se corrente < 1", () => {
    expect(tipos({ liquidezCorrente: 1.5, liquidezSeca: 1.0 })).not.toContain("liquidez_abaixo_meta");
    expect(achar({ liquidezCorrente: 1.4 }, "liquidez_abaixo_meta")).toMatchObject({ severidade: "Média", correnteBaixa: true, secaBaixa: false });
    expect(achar({ liquidezSeca: 0.9 }, "liquidez_abaixo_meta")).toMatchObject({ severidade: "Média", correnteBaixa: false, secaBaixa: true });
    expect(achar({ liquidezCorrente: 0.8, liquidezSeca: 0.5 }, "liquidez_abaixo_meta").severidade).toBe("Alta");
  });
  it("integra em calcularAlertasExecutivos via cicloFinanceiro", () => {
    const a = calcularAlertasExecutivos({ ...alertasBase, cicloFinanceiro: { ...saudavel, pmrDias: 90 } });
    expect(a.map((x) => x.tipo)).toContain("pmr_acima_limite");
  });
});

// ── P4 (via construirResumoExecutivo, data do sistema fixada) ─────────────
describe("P4 — projeções +15/+60/+90d e faturamento dia/mês/YTD", () => {
  beforeAll(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 5, 15, 12, 0, 0)); }); // 15/06/2026
  afterAll(() => vi.useRealTimers());

  it("valores à mão", () => {
    const rec = "pc1.01.01.01"; // Receita Bruta no plano demo
    const plano = [{ id: rec, classificacaoDRE: "Receita Bruta" }];
    const lancamentos = [
      // caixa: saldo inicial 10.000 em c1
      lanc({ contaBancariaId: "c1", tipo: "Entrada", situacao: "Realizado", contaGerencialId: rec, dataPagamento: "2026-06-15", dataVencimento: "2026-06-15", valor: 1000 }), // hoje
      lanc({ contaBancariaId: "c1", tipo: "Entrada", situacao: "Realizado", contaGerencialId: rec, dataPagamento: "2026-06-03", dataVencimento: "2026-06-03", valor: 2000 }), // no mês
      lanc({ contaBancariaId: "c1", tipo: "Entrada", situacao: "Realizado", contaGerencialId: rec, dataPagamento: "2026-02-10", dataVencimento: "2026-02-10", valor: 4000 }), // YTD
      lanc({ contaBancariaId: "c1", tipo: "Entrada", situacao: "Realizado", transferencia: true, dataPagamento: "2026-06-15", dataVencimento: "2026-06-15", valor: 9999 }), // transferência: fora
      // futuros
      lanc({ contaBancariaId: "c1", tipo: "Entrada", situacao: "Previsto", dataVencimento: "2026-06-25", valor: 500 }),  // +10d
      lanc({ contaBancariaId: "c1", tipo: "Saída", situacao: "Previsto", dataVencimento: "2026-07-25", valor: 800 }),    // +40d
      lanc({ contaBancariaId: "c1", tipo: "Entrada", situacao: "Previsto", dataVencimento: "2026-08-24", valor: 300 }),  // +70d
    ];
    const entidades = {
      contasBancarias: [{ id: "c1", empresaId: "e1", ativo: true, semLiquidez: "false", saldoInicial: 10000 }],
      lancamentos, planoDeContas: plano, orcamentoItens: [], centrosCusto: [], clientes: [], fornecedores: [], sweepLog: [],
    };
    const r = construirResumoExecutivo({ entidades, filtros: { empresaId: "TODAS" }, parametros: P });
    // disponível = 10.000 + 1.000 + 2.000 + 4.000 + 9.999 (transferência entra no saldo da conta)
    const disp = r.caixa.disponivel;
    expect(r.caixa.projetado15dias).toBeCloseTo(disp + 500);
    expect(r.caixa.projetado60dias).toBeCloseTo(disp + 500 - 800);
    expect(r.caixa.projetado90dias).toBeCloseTo(disp + 500 - 800 + 300);
    expect(r.faturamento).toEqual({ hoje: 1000, mes: 3000, ytd: 7000 });
  });
});

// ── Regra do dono: aplicações de liquidez diária (D+0) nas projeções ──────
import { calcularPosicaoConsolidada, ehLiquidezDiaria } from "../tesouraria.js";

describe("Liquidez diária (D+0) em projeções e cobertura", () => {
  beforeAll(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 5, 15, 12, 0, 0)); });
  afterAll(() => vi.useRealTimers());

  const contaLiq = { id: "c1", empresaId: "e1", ativo: true, semLiquidez: "false", saldoInicial: 5000 };
  const apD0 = { id: "c2", empresaId: "e1", ativo: true, semLiquidez: "true", saldoInicial: 100000, liquidezDiaria: true };
  const apPrazo = { id: "c3", empresaId: "e1", ativo: true, semLiquidez: "true", saldoInicial: 50000 }; // sem liquidezDiaria
  // Saída prevista de 40.000 em +10d; pago 90.000 em 90d → 1.000/dia
  const lancs = [
    lanc({ contaBancariaId: "c1", tipo: "Saída", situacao: "Previsto", dataVencimento: "2026-06-25", valor: 40000 }),
    lanc({ contaBancariaId: "x", tipo: "Saída", situacao: "Realizado", dataPagamento: "2026-05-01", dataVencimento: "2026-05-01", valor: 90000 }),
    lanc({ contaBancariaId: "x", tipo: "Entrada", situacao: "Realizado", dataPagamento: "2026-05-01", dataVencimento: "2026-05-01", valor: 90000 }),
  ];
  const resumo = (contas) => construirResumoExecutivo({
    entidades: { contasBancarias: contas, lancamentos: lancs, planoDeContas: [], orcamentoItens: [], centrosCusto: [], clientes: [], fornecedores: [], sweepLog: [] },
    filtros: { empresaId: "TODAS" }, parametros: P,
  });

  it("reconhece D+0 só pela flag explícita (destino do sweep sem flag não conta)", () => {
    const contas = [contaLiq, apD0, apPrazo, { ...apPrazo, id: "c4", liquidezDiaria: true }];
    const semFlag = { ...apD0, liquidezDiaria: undefined }; // seria o destino do sweep (menor id)
    expect(ehLiquidezDiaria(semFlag, [contaLiq, semFlag])).toBe(false);
    expect(ehLiquidezDiaria(apD0, contas)).toBe(true);
    expect(ehLiquidezDiaria(apPrazo, contas)).toBe(false);
    expect(ehLiquidezDiaria(contas[3], contas)).toBe(true);
    expect(ehLiquidezDiaria(contaLiq, contas)).toBe(false);
    const pos = calcularPosicaoConsolidada(contas, [], "2026-06-15");
    expect(pos).toMatchObject({ disponivel: 5000, aplicacoesLiquidezDiaria: 150000, caixaComLiquidezDiaria: 155000 });
  });

  it("SEM aplicação D+0: projeção negativa, cobertura 5d, alertas de falta de caixa", () => {
    const r2 = resumo([contaLiq]);
    expect(r2.caixa.disponivel).toBe(5000);
    expect(r2.caixa.projetado15dias).toBe(-35000);   // 5.000 − 40.000
    expect(r2.caixa.projetado30dias).toBe(-35000);
    expect(r2.cicloFinanceiro.coberturaCaixaDias).toBeCloseTo(5); // 5.000 ÷ 1.000/dia
    const tipos = r2.alertas.map((a) => a.tipo);
    expect(tipos).toEqual(expect.arrayContaining(["liquidez", "cobertura_caixa_baixa"]));
  });

  it("COM aplicação D+0: projeção e cobertura somam a aplicação; disponível e liquidez seca não", () => {
    const r = resumo([contaLiq, apD0, apPrazo]);
    expect(r.caixa.disponivel).toBe(5000);                 // card sem aplicações
    expect(r.caixa.aplicacoesLiquidezDiaria).toBe(100000); // só c2 (flag); c3 com prazo fica fora
    expect(r.caixa.projetado15dias).toBe(65000);          // 105.000 − 40.000
    expect(r.caixa.projetado90dias).toBe(65000);
    expect(r.cicloFinanceiro.coberturaCaixaDias).toBeCloseTo(105); // 105.000 ÷ 1.000
    const tipos = r.alertas.map((a) => a.tipo);
    ["liquidez", "caixa_abaixo_minimo", "caixa_projetado_abaixo_minimo", "cobertura_caixa_baixa"].forEach((t) => expect(tipos).not.toContain(t));
    expect(r.cicloFinanceiro.liquidezSeca).toBeCloseTo(0.125); // 5.000 ÷ 40.000: só Disponível (inalterada)
    // Regressão: liquidez corrente continua (Disponível + TODAS as aplicações + AR) ÷ AP,
    // sem somar D+0 duas vezes: (5.000 + 150.000 + 0) ÷ 40.000 = 3,875
    expect(r.caixa.indiceLiquidezCorrente).toBeCloseTo(3.875);
    expect(r.cicloFinanceiro.liquidezCorrente).toBeCloseTo(3.875);
  });
});

import { contaAplicacaoSweep } from "../tesouraria.js";
describe("contaAplicacaoSweep — ordenação natural de id", () => {
  it("cb3 antes de cb10 e ids fora do padrão não quebram", () => {
    const ap = (id) => ({ id, empresaId: "e1", ativo: true, semLiquidez: "true" });
    expect(contaAplicacaoSweep([ap("cb10"), ap("cb3")], "e1").id).toBe("cb3");
    expect(contaAplicacaoSweep([ap("zz-aplic"), ap("APL-1")], "e1").id).toBe("APL-1");
  });
});

import { baixarAPVencidoDemo } from "../../data/demoData.js";
describe("Demo: AP vencido baixado no vencimento (regra AP em dia)", () => {
  const base = { transferencia: false, dataPagamento: null, observacao: "" };
  const l = [
    { ...base, id: 1, tipo: "Saída", situacao: "Previsto", dataVencimento: "2026-06-10", valor: 100 },
    { ...base, id: 2, tipo: "Saída", situacao: "Em aberto", dataVencimento: "2026-06-14", valor: 50 },
    { ...base, id: 3, tipo: "Saída", situacao: "Previsto", dataVencimento: "2026-06-15", valor: 9 },   // vence hoje
    { ...base, id: 4, tipo: "Entrada", situacao: "Previsto", dataVencimento: "2026-06-01", valor: 9 }, // AR intacto
    { ...base, id: 5, tipo: "Saída", situacao: "Previsto", dataVencimento: "2026-06-01", valor: 9, documento: "IMP-202608-X" },
    { ...base, id: 6, tipo: "Saída", situacao: "Previsto", dataVencimento: "2026-06-01", valor: 9, observacao: "Gerado — gap" },
  ];
  const r = baixarAPVencidoDemo(l, "2026-06-15");
  it("baixa só Saída Previsto/Em aberto vencida, pago na data do vencimento", () => {
    expect(r[0]).toMatchObject({ situacao: "Realizado", dataPagamento: "2026-06-10" });
    expect(r[1]).toMatchObject({ situacao: "Realizado", dataPagamento: "2026-06-14" });
    [2, 3, 4].forEach((i) => expect(r[i]).toBe(l[i]));
    // "Gerado —" de Saída também é baixado (AP vencido = 0 na demo)
    expect(r[5]).toMatchObject({ situacao: "Realizado", dataPagamento: "2026-06-01" });
  });
});
