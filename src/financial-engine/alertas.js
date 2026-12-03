import { DEFAULT_PARAMETROS } from "../config/appConfig.js";
import { calcularDSOouDPO } from "./aging.js";
import { calcularCoberturaCaixaDias, calcularLiquidezCorrente, calcularLiquidezSeca } from "./indicadoresCaixa.js";

export function calcularAlertasExecutivos({
  caixaConsolidado, menorProjetado, parametros, agingAR, agingAP, concentracaoClientes, concentracaoFornecedores,
  desviosOrcamentarios, vencimentosProximosAP, vencimentosProximosAR, lancamentosPrevistos, dataReferencia,
  cicloFinanceiro,
}) {
  const alertas = [];

  if (menorProjetado != null && menorProjetado.saldo < 0) {
    alertas.push({ tipo: "liquidez", severidade: "Alta", saldo: menorProjetado.saldo, data: menorProjetado.data });
  }
  if (parametros.caixaMinimo != null && caixaConsolidado < parametros.caixaMinimo) {
    alertas.push({ tipo: "caixa_abaixo_minimo", severidade: "Alta", valor: caixaConsolidado });
  } else if (parametros.caixaMinimo != null && menorProjetado != null && menorProjetado.saldo < parametros.caixaMinimo) {
    alertas.push({ tipo: "caixa_projetado_abaixo_minimo", severidade: "Média", valor: menorProjetado.saldo, data: menorProjetado.data });
  }
  if (agingAR && agingAR.totalVencido > 0) {
    alertas.push({ tipo: "titulos_vencidos_receber", severidade: "Alta", valor: agingAR.totalVencido });
  }
  if (agingAP && agingAP.totalVencido > 0) {
    alertas.push({ tipo: "titulos_vencidos_pagar", severidade: "Alta", valor: agingAP.totalVencido });
  }
  if (vencimentosProximosAP && vencimentosProximosAP.length > 0) {
    const total = vencimentosProximosAP.reduce((s, l) => s + l.valor, 0);
    alertas.push({ tipo: "pagamentos_proximos", severidade: "Média", valor: total, dias: parametros.diasParaAlertas, qtd: vencimentosProximosAP.length });
  }
  if (vencimentosProximosAR && vencimentosProximosAR.length > 0) {
    const total = vencimentosProximosAR.reduce((s, l) => s + l.valor, 0);
    alertas.push({ tipo: "recebimentos_atraso_relevantes", severidade: "Média", valor: total, qtd: vencimentosProximosAR.length });
  }
  (desviosOrcamentarios || []).forEach((d) => {
    // deltaForecastPct é null quando |orçado| é baixo demais pra comparar em
    // % (ver calcularVariacaoPct) — nesse caso o gatilho de materialidade
    // vale só pelo R$ absoluto, nunca por um "%" sem sentido.
    const materialPorPct = d.deltaForecastPct != null && Math.abs(d.deltaForecastPct) >= parametros.materialidadePct;
    if (materialPorPct || Math.abs(d.deltaForecast) >= parametros.materialidadeValor) {
      alertas.push({ tipo: "desvio_orcamentario", severidade: "Média", nome: d.descricao, valor: d.deltaForecast, pct: d.deltaForecastPct });
    }
  });
  if (concentracaoClientes && concentracaoClientes[0]?.pct >= parametros.limiteConcentracaoPct) {
    alertas.push({ tipo: "concentracao_cliente", severidade: "Média", pct: concentracaoClientes[0].pct, id: concentracaoClientes[0].id });
  }
  if (concentracaoFornecedores && concentracaoFornecedores[0]?.pct >= parametros.limiteConcentracaoPct) {
    alertas.push({ tipo: "concentracao_fornecedor", severidade: "Média", pct: concentracaoFornecedores[0].pct, id: concentracaoFornecedores[0].id });
  }

  // P27 — Conciliação pendente: lançamentos "Previsto" ou "Em aberto" cujo
  // vencimento já passou (< dataReferencia) e sem dataPagamento baixado.
  // Indica título não conciliado — dado pode estar desatualizado e distorce
  // o fluxo de caixa projetado. Severidade Média (não bloqueia liquidez, mas
  // exige ação do operador financeiro para manter a base íntegra).
  if (lancamentosPrevistos && dataReferencia) {
    const pendentes = lancamentosPrevistos.filter(
      (l) => (l.situacao === "Previsto" || l.situacao === "Em aberto") && !l.dataPagamento && l.dataVencimento < dataReferencia
    );
    if (pendentes.length > 0) {
      const totalPendente = pendentes.reduce((s, l) => s + l.valor, 0);
      const entradas = pendentes.filter((l) => l.tipo === "Entrada").length;
      const saidas = pendentes.filter((l) => l.tipo === "Saída").length;
      alertas.push({
        tipo: "conciliacao_pendente",
        severidade: "Média",
        qtd: pendentes.length,
        valor: totalPendente,
        entradas,
        saidas,
      });
    }
  }

  // P15 — Ciclo financeiro e liquidez operacional. Os indicadores chegam
  // prontos (calcularIndicadoresCicloFinanceiro, abaixo) — aqui só regra.
  if (cicloFinanceiro) alertas.push(...alertasCicloFinanceiro(cicloFinanceiro, parametros));

  return alertas.sort((a, b) => (a.severidade === b.severidade ? 0 : a.severidade === "Alta" ? -1 : 1));
}

// ─────────────────────────────────────────────────────────────────────────
// P15 — Ciclo financeiro e liquidez
// ─────────────────────────────────────────────────────────────────────────
// Janela móvel dos prazos médios: últimos 90 dias de caixa realizado até a
// data de referência (suaviza sazonalidade de um mês isolado). As fórmulas são
// as do engine — calcularDSOouDPO (aging.js) e calcularCoberturaCaixaDias /
// calcularLiquidez* (indicadoresCaixa.js) —, mesmas usadas na FluxoCaixaPage.
export const JANELA_CICLO_DIAS = 90;

/**
 * Indicadores de ciclo (puro). Entradas já agregadas pelo chamador:
 * carteiras em aberto (aging), recebido/pago realizado na janela, caixa
 * disponível, aplicações. Devolve PMR, PMP, ciclo, cobertura e liquidez.
 */
export function calcularIndicadoresCicloFinanceiro({
  carteiraAR, carteiraAP, recebidoJanela, pagoJanela, caixaDisponivel, aplicacoes, caixaCobertura = caixaDisponivel, diasJanela = JANELA_CICLO_DIAS,
}) {
  const pmrDias = calcularDSOouDPO(carteiraAR, recebidoJanela, diasJanela);
  const pmpDias = calcularDSOouDPO(carteiraAP, pagoJanela, diasJanela);
  const cicloDias = pmrDias != null && pmpDias != null ? pmrDias - pmpDias : null;
  return {
    pmrDias,
    pmpDias,
    cicloDias,
    // cobertura usa caixaCobertura (Disponível + aplicações D+0, regra do dono);
    // liquidez seca/corrente seguem com o Disponível puro.
    coberturaCaixaDias: calcularCoberturaCaixaDias(caixaCobertura, pagoJanela, diasJanela),
    liquidezCorrente: calcularLiquidezCorrente(caixaDisponivel, aplicacoes, carteiraAR, carteiraAP),
    liquidezSeca: calcularLiquidezSeca(caixaDisponivel, carteiraAR, carteiraAP),
    diasJanela,
  };
}

/**
 * Regras P15 (parâmetros em DEFAULT_PARAMETROS, editáveis via parametros):
 *  a) pmr_acima_limite       PMR > pmrMaxDias                        → Média
 *  b) pmp_abaixo_limite      PMP < pmpMinDias                        → Média
 *  c) ciclo_financeiro_alto  ciclo (PMR−PMP) > 0 e > limite, onde
 *     limite = cicloFinanceiroMaxDias ?? (pmrMaxDias − pmpMinDias) = 15d
 *     (pior ciclo ainda compatível com as duas metas)                → Média
 *  d) cobertura_caixa_baixa  cobertura < coberturaCaixaMinDias       → Média;
 *                            Alta se < metade do mínimo
 *  e) liquidez_abaixo_meta   corrente < metaLiquidezCorrente ou
 *                            seca < metaLiquidezSeca                 → Média;
 *                            Alta se corrente < 1,0 (ativo < passivo)
 * Indicador null (sem base de cálculo) nunca dispara alerta.
 */
export function alertasCicloFinanceiro(ind, parametros = {}) {
  const p = { ...DEFAULT_PARAMETROS, ...parametros };
  const out = [];
  if (ind.pmrDias != null && ind.pmrDias > p.pmrMaxDias) {
    out.push({ tipo: "pmr_acima_limite", severidade: "Média", dias: ind.pmrDias, limite: p.pmrMaxDias });
  }
  if (ind.pmpDias != null && ind.pmpDias < p.pmpMinDias) {
    out.push({ tipo: "pmp_abaixo_limite", severidade: "Média", dias: ind.pmpDias, limite: p.pmpMinDias });
  }
  const limiteCiclo = p.cicloFinanceiroMaxDias ?? (p.pmrMaxDias - p.pmpMinDias);
  if (ind.cicloDias != null && ind.cicloDias > 0 && ind.cicloDias > limiteCiclo) {
    out.push({ tipo: "ciclo_financeiro_alto", severidade: "Média", dias: ind.cicloDias, limite: limiteCiclo, pmr: ind.pmrDias, pmp: ind.pmpDias });
  }
  if (ind.coberturaCaixaDias != null && ind.coberturaCaixaDias < p.coberturaCaixaMinDias) {
    out.push({
      tipo: "cobertura_caixa_baixa",
      severidade: ind.coberturaCaixaDias < p.coberturaCaixaMinDias / 2 ? "Alta" : "Média",
      dias: ind.coberturaCaixaDias, limite: p.coberturaCaixaMinDias,
    });
  }
  const correnteBaixa = ind.liquidezCorrente != null && ind.liquidezCorrente < p.metaLiquidezCorrente;
  const secaBaixa = ind.liquidezSeca != null && ind.liquidezSeca < p.metaLiquidezSeca;
  if (correnteBaixa || secaBaixa) {
    out.push({
      tipo: "liquidez_abaixo_meta",
      severidade: ind.liquidezCorrente != null && ind.liquidezCorrente < 1 ? "Alta" : "Média",
      corrente: ind.liquidezCorrente, seca: ind.liquidezSeca,
      metaCorrente: p.metaLiquidezCorrente, metaSeca: p.metaLiquidezSeca,
      correnteBaixa, secaBaixa,
    });
  }
  return out;
}
