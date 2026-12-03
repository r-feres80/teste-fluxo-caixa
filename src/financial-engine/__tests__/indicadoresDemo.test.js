// Carrega a massa demo REAL (src/data, mesma composição de demoFresco() em
// useAppData.js) e grava em qa-evidence/indicadores.md os valores calculados
// de cada indicador, para conferência humana. Data = data real do sistema.
// Premissa: sweepLog vazio e SEM executar o sweep automático (no app ele roda
// 1x/dia no carregamento e pode mover saldo líquido → Aplicação).
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import * as demo from "../../data/demoData.js";
import { DEFAULT_PARAMETROS } from "../../config/appConfig.js";
import { getDataAtualSistema, parseISO } from "../../utils/dateUtils.js";
import { construirResumoExecutivo } from "../resumoExecutivo.js";
import { calcularScoreQualidade } from "../scoreQualidade.js";
import { calcularAplicacoesFinanceiras } from "../aplicacoesFinanceiras.js";
import { calcularTabelaSensibilidade } from "../cenarios.js";
import { calcularDRE } from "../dre.js";
import { excluirTransferencias } from "../lancamentos.js";
import { alertasCicloFinanceiro } from "../alertas.js";

const brl = (v) => (v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }));
const num = (v, d = 1, suf = "") => (v == null ? "—" : `${v.toFixed(d).replace(".", ",")}${suf}`);

describe("massa demo real → qa-evidence/indicadores.md", () => {
  it("calcula e grava a tabela", () => {
    const entidades = {
      empresas: demo.demoEmpresas, contasBancarias: demo.demoContasBancarias, lancamentos: demo.demoLancamentos,
      planoDeContas: demo.demoPlanoDeContas, orcamentoItens: demo.demoOrcamentoItens, centrosCusto: demo.demoCentrosCusto,
      clientes: demo.demoClientes, fornecedores: demo.demoFornecedores, sweepLog: [],
    };
    const P = DEFAULT_PARAMETROS;
    const hoje = getDataAtualSistema();
    const r = construirResumoExecutivo({ entidades, filtros: { empresaId: "TODAS" }, parametros: P });
    // lastUpdated = agora (o app grava ao carregar a demo)
    const score = calcularScoreQualidade(r, new Date().toISOString(), entidades.lancamentos);
    const conc = r.alertas.find((a) => a.tipo === "conciliacao_pendente");
    const ap = calcularAplicacoesFinanceiras({ contasBancarias: entidades.contasBancarias, lancamentos: entidades.lancamentos, dataReferencia: hoje, taxaCDIReferencia: P.taxaCDIReferencia, diasAlertaVencimento: P.diasAlertaVencimentoAplicacao });

    // P13 — base = DRE do mês corrente (competência) e caixa +90d do resumo
    const d = parseISO(hoje);
    const competencia = hoje.slice(0, 7);
    const dreMes = calcularDRE(excluirTransferencias(entidades.lancamentos).filter((l) => l.competencia === competencia && l.situacao !== "Cancelado"), entidades.planoDeContas);
    const sens = calcularTabelaSensibilidade({ forecastDRE: dreMes, caixaBase: r.caixa.projetado90dias, recebiveisEmAberto: r.contasReceber.totalEmAberto, pagaveisEmAberto: r.contasPagar.totalEmAberto });

    const c = r.cicloFinanceiro;
    const p15 = alertasCicloFinanceiro(c, P).map((a) => `${a.tipo} (${a.severidade})`);
    const disparou = (t) => (p15.some((x) => x.startsWith(t)) ? "**DISPARA**" : "não dispara");

    const linhas = [
      ["P22", "Score de qualidade", `${score.score}/100 (${score.nivel}) — F${score.fatores.frescor.pts} C${score.fatores.conciliacao.pts} O${score.fatores.orcamento.pts} P${score.fatores.completude.pts}`],
      ["P27", "Conciliação pendente", conc ? `${conc.qtd} títulos · ${brl(conc.valor)} (${conc.entradas} AR / ${conc.saidas} AP)` : "nenhum"],
      ["P11", "Rendimento projetado 12m", brl(ap.totais.rendimentoProjetado12m)],
      ["P11", "Spread vs CDI (por aplicação)", ap.linhas.map((l) => `${l.id} ${num(l.spreadVsCDI, 1, "pp")}`).join(" · ")],
      ["P11", "Vencimento", ap.linhas.filter((l) => l.alertaVencimento || l.vencida).map((l) => `${l.id} ${l.vencida ? "vencida" : `em ${l.diasParaVencer}d`}`).join(" · ") || "nenhum alerta"],
      ["P4", "Caixa disponível (base)", brl(r.caixa.disponivel)],
      ["P4", "Caixa +15d / +60d / +90d", `${brl(r.caixa.projetado15dias)} / ${brl(r.caixa.projetado60dias)} / ${brl(r.caixa.projetado90dias)}`],
      ["P4", "Faturado hoje / mês / YTD", `${brl(r.faturamento.hoje)} / ${brl(r.faturamento.mes)} / ${brl(r.faturamento.ytd)}`],
      ["P13", `EBITDA base (${competencia}) / receita −20% & custos +20%`, `${brl(sens[2][2].ebitda)} / ${brl(sens[4][0].ebitda)}`],
      ["P13", "Caixa 90d base / pior célula", `${brl(sens[2][2].caixa)} / ${brl(sens[4][0].caixa)}`],
      ["P15a", `PMR (limite ${P.pmrMaxDias}d)`, `${num(c.pmrDias, 1, "d")} → ${disparou("pmr_")}`],
      ["P15b", `PMP (mínimo ${P.pmpMinDias}d)`, `${num(c.pmpDias, 1, "d")} → ${disparou("pmp_")}`],
      ["P15c", `Ciclo PMR−PMP (limite ${P.pmrMaxDias - P.pmpMinDias}d)`, `${num(c.cicloDias, 1, "d")} → ${disparou("ciclo_")}`],
      ["P15d", `Cobertura de caixa (mínimo ${P.coberturaCaixaMinDias}d)`, `${num(c.coberturaCaixaDias, 1, "d")} → ${disparou("cobertura_")}`],
      ["P15e", `Liquidez corrente / seca (metas ${P.metaLiquidezCorrente} / ${P.metaLiquidezSeca})`, `${num(c.liquidezCorrente, 2, "x")} / ${num(c.liquidezSeca, 2, "x")} → ${disparou("liquidez_")}`],
    ];
    const md = [
      `# Indicadores — massa demo real (data do sistema ${hoje}, empresa TODAS)`,
      "",
      "| Item | Indicador | Valor |",
      "|---|---|---|",
      ...linhas.map((l) => `| ${l.join(" | ")} |`),
      "",
      `Alertas executivos ativos: ${r.alertas.map((a) => `${a.tipo} (${a.severidade})`).join(", ") || "nenhum"}`,
      "",
    ].join("\n");
    const out = path.resolve(process.cwd(), "qa-evidence/indicadores.md");
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, md);
    console.log(md);
    expect(Number.isFinite(score.score)).toBe(true);
    expect(d.getFullYear()).toBeGreaterThan(2000);
  });
});
