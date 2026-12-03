import React, { useMemo } from "react";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, ReferenceLine, BarChart, Bar, Cell, LabelList, CartesianGrid } from "recharts";
import {
  BRAND, SEMANTIC, EIXO, GRID, ANIM, RAIO_BARRA_H, RAIO_BARRA_CHEIA,
  tooltipProps, areaProps, gradienteStops, gradienteBarraStops,
  KPI_ACENTO, SOMBRA_CARD, SOMBRA_CARD_HOVER, BORDA_CARD, BORDA_CARD_HOVER,
} from "../utils/chartTheme.js";
import { calcularPosicaoCartoes, consolidarCartoes } from "../financial-engine/cartoes.js";
import { AlertTriangle, Info, ShieldCheck } from "lucide-react";
import { Panel, Badge, BasisHint, Gauge, InfoNote } from "../components/ui/Primitives.jsx";
import { fmtBRL, fmtBRLShort, fmtData, fmtDataHora } from "../utils/formatUtils.js";
import { calcularScoreQualidade } from "../financial-engine/scoreQualidade.js";
import { construirResumoExecutivo } from "../financial-engine/resumoExecutivo.js";
import { calcularDRE } from "../financial-engine/dre.js";
import { excluirTransferencias } from "../financial-engine/lancamentos.js";
import { calcularPosicaoConsolidada } from "../financial-engine/tesouraria.js";
import { classificarInadimplencia } from "../utils/moduleHealth.js";
import { useLanguage } from "../i18n/LanguageContext.jsx";
import { getDataAtualSistema, parseISO, mesesDoPeriodo, diffDaysISO, endOfMonthISO } from "../utils/dateUtils.js";
import { MESES } from "../config/appConfig.js";

// Total em cor de marca; positivo/negativo seguem a semântica (a cor aqui é
// informação, não decoração — não trocar por cor de marca).
const COR_WATERFALL = { total: BRAND.roxo, positivo: SEMANTIC.verde, negativo: SEMANTIC.vermelho };

// Transforma o DFC do mês (Caixa Inicial + FCO + FCI + FCF = Caixa Final) em
// dados de waterfall: cada barra intermediária "flutua" a partir do saldo
// acumulado até então (base invisível + delta visível); as barras de total
// (Caixa Inicial/Final) partem sempre de zero.
function construirWaterfall(dfc) {
  const passos = [
    { label: "Caixa Inicial", valor: dfc.caixaInicial, total: true },
    { label: "Operacional", valor: dfc.Operacional },
    { label: "Investimentos", valor: dfc.Investimento },
    { label: "Financiamentos", valor: dfc.Financiamento },
    { label: "Caixa Final", valor: dfc.caixaFinal, total: true },
  ];
  let acumulado = 0;
  return passos.map((p) => {
    if (p.total) {
      acumulado = p.valor;
      return { label: p.label, base: 0, delta: Math.abs(p.valor), valorReal: p.valor, cor: "total" };
    }
    const antes = acumulado;
    acumulado += p.valor;
    return { label: p.label, base: Math.min(antes, acumulado), delta: Math.abs(p.valor), valorReal: p.valor, cor: p.valor >= 0 ? "positivo" : "negativo" };
  });
}

// Mesmos cortes de classificarInadimplencia (moduleHealth.js): <5% verde,
// 5-10% amber, >10% vermelho — reaproveitado aqui para colorir os cards de
// Contas a Receber/Pagar (aberto) pelo % de atraso da carteira, não pelo
// valor bruto (que não tem "bom"/"ruim" por si só).
function toneDeSaude(cor) {
  return cor === "red" ? "negative" : cor === "amber" ? "warning" : "positive";
}

// Faixa de 2px no topo na cor do tom + leve elevação no hover. A faixa dá
// leitura periférica do status (verde/vermelho/âmbar) antes de ler o número.
function KpiCard({ label, value, sub, tone = "neutral", basis, tooltip }) {
  const cor = tone === "positive" ? "text-emerald-600" : tone === "negative" ? "text-rose-600" : tone === "warning" ? "text-amber-600" : "text-slate-900";
  const acento = KPI_ACENTO[tone] ?? KPI_ACENTO.neutral;
  return (
    <div
      className="bg-white rounded-xl p-4 pt-[18px] flex flex-col gap-1 relative overflow-hidden transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5"
      style={{ border: `1px solid ${BORDA_CARD}`, boxShadow: SOMBRA_CARD }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = SOMBRA_CARD_HOVER;
        e.currentTarget.style.borderColor = BORDA_CARD_HOVER;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = SOMBRA_CARD;
        e.currentTarget.style.borderColor = BORDA_CARD;
      }}
    >
      <span className="absolute top-0 left-0 right-0 h-[2px]" style={{ background: acento }} />
      <span className="text-[11px] text-slate-500 uppercase tracking-wide flex items-center gap-1">
        {label}<BasisHint basis={basis} />
        {tooltip && <Info size={11} className="text-slate-300 shrink-0 cursor-help" title={tooltip} />}
      </span>
      <span className={`font-mono tabular-nums text-xl font-semibold ${cor}`}>{value}</span>
      {sub && <span className="text-[11px] text-slate-400">{sub}</span>}
    </div>
  );
}

// Estes 3 tipos avisam sobre uma queda projetada de caixa — a mesma
// informação (em R$) já está nos cards "Caixa Disponível"/"Caixa Projetado
// 30 dias" acima; o alerta aqui vira uma linha de destaque que aponta pro
// card em vez de repetir o número.
const TEXTO_ALERTA = {
  liquidez: (a) => `Caixa projetado fica negativo em ${fmtData(a.data)} — ver "Caixa Projetado 30 dias" acima e a tela Fluxo de Caixa.`,
  caixa_abaixo_minimo: () => `Caixa consolidado abaixo do mínimo configurado em Governança — ver card "Caixa Disponível" acima.`,
  caixa_projetado_abaixo_minimo: (a) => `Caixa projetado cai abaixo do mínimo configurado em Governança, em ${fmtData(a.data)} — ver "Caixa Projetado 30 dias" acima.`,
  titulos_vencidos_receber: (a) => `Títulos vencidos a receber: ${fmtBRL(a.valor)} — ver tela Contas a Receber ou Inadimplência.`,
  titulos_vencidos_pagar: (a) => `Títulos vencidos a pagar: ${fmtBRL(a.valor)} — ver tela Contas a Pagar.`,
  pagamentos_proximos: (a) => `${a.qtd} pagamento(s) relevante(s) nos próximos ${a.dias} dias (${fmtBRL(a.valor)}) — ver "Régua de Próximos Pagamentos" em Contas a Pagar.`,
  recebimentos_atraso_relevantes: (a) => `${a.qtd} recebimento(s) relevante(s) próximos/atrasados (${fmtBRL(a.valor)}) — ver Contas a Receber.`,
  desvio_orcamentario: (a) => `Desvio orçamentário em ${a.nome}: ${fmtBRL(a.valor)}${a.pct != null ? ` (${a.pct.toFixed(0)}%)` : " (orçado muito baixo, % não comparável)"} — ver tela Orçado x Realizado.`,
  concentracao_cliente: (a) => `Concentração de cliente: ${a.pct.toFixed(0)}% da carteira em um único cliente — ver "Concentração por Cliente" em Contas a Receber.`,
  concentracao_fornecedor: (a) => `Concentração de fornecedor: ${a.pct.toFixed(0)}% da carteira em um único fornecedor — ver "Concentração por Fornecedor" em Contas a Pagar.`,
  sweep_executado: (a) => `Sweep executado: ${fmtBRL(a.valor)} → Aplicação (${fmtData(a.data)}) — ver "Transferências Internas" em Tesouraria.`,
  pmr_acima_limite: (a) => `Prazo médio de recebimento em ${a.dias.toFixed(0)} dias, acima do limite de ${a.limite} dias — rever política de crédito/cobrança em Contas a Receber.`,
  pmp_abaixo_limite: (a) => `Prazo médio de pagamento em ${a.dias.toFixed(0)} dias, abaixo do mínimo de ${a.limite} dias — negociar prazos com fornecedores em Contas a Pagar.`,
  ciclo_financeiro_alto: (a) => `Ciclo financeiro de ${a.dias.toFixed(0)} dias (PMR ${a.pmr.toFixed(0)}d − PMP ${a.pmp.toFixed(0)}d), acima do limite de ${a.limite} dias — a operação financia clientes por mais tempo do que é financiada.`,
  cobertura_caixa_baixa: (a) => `Caixa cobre só ${a.dias.toFixed(0)} dias de saídas médias (mínimo: ${a.limite} dias) — ver Fluxo de Caixa.`,
  liquidez_abaixo_meta: (a) => `Liquidez abaixo da meta: ${[a.correnteBaixa && `corrente ${a.corrente.toFixed(2)}x (meta ${a.metaCorrente}x)`, a.secaBaixa && `seca ${a.seca.toFixed(2)}x (meta ${a.metaSeca}x)`].filter(Boolean).join(" · ")} — ver Tesouraria.`,
  conciliacao_pendente: (a) => `${a.qtd} título(s) Previsto(s) com vencimento passado não conciliado(s) (${fmtBRL(a.valor)} — ${a.entradas} a receber / ${a.saidas} a pagar) — baixar ou estornar em Contas a Receber / Pagar.`,
};

// Dashboard consome exclusivamente o Resumo Executivo (financial-engine/resumoExecutivo.js) —
// a mesma fonte usada pelo Finance Copilot (IA). Isso garante que o número que o usuário vê
// na tela é sempre o mesmo que a IA usa para explicar causa-raiz; nenhum dos dois recalcula
// por conta própria.
// Resumo de cartões no Dashboard: limite, utilizado e vencimento da próxima
// fatura. Fica fora dos KPIs de caixa de propósito — cartão é passivo, não
// disponibilidade, e misturá-lo ali induziria a somar com o caixa.
function ResumoCartoes({ entidades, filtros }) {
  const hoje = getDataAtualSistema();
  const consolidado = React.useMemo(() => {
    const f = filtros.empresaId && filtros.empresaId !== "TODAS" ? { empresaId: filtros.empresaId } : {};
    return consolidarCartoes(calcularPosicaoCartoes(entidades.cartoes, entidades.despesasCartao, hoje, f));
  }, [entidades.cartoes, entidades.despesasCartao, filtros.empresaId, hoje]);

  if (!consolidado.qtdCartoes) return null;

  const { limite, utilizado, disponivel, pctUtilizado, proximoVencimento, valorProximaFatura, cartaoProximaFatura } = consolidado;
  const cor = pctUtilizado >= 85 ? SEMANTIC.vermelho : pctUtilizado >= 60 ? SEMANTIC.laranja : SEMANTIC.verde;
  const dias = proximoVencimento ? diffDaysISO(hoje, proximoVencimento) : null;

  return (
    <Panel
      title="Cartões Corporativos"
      subtitle="Posição viva — não entra no caixa; a saída ocorre no pagamento da fatura"
      right={<Badge tone={pctUtilizado >= 85 ? "rose" : pctUtilizado >= 60 ? "amber" : "emerald"}>{pctUtilizado.toFixed(1)}% do limite</Badge>}
    >
      <div className="grid grid-cols-4 gap-5 items-start">
        <div>
          <div className="text-[11px] uppercase tracking-wide text-slate-500">Limite total</div>
          <div className="font-mono tabular-nums text-lg font-semibold text-slate-800 mt-1">{fmtBRL(limite)}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">{consolidado.qtdCartoes} cartão(ões)</div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wide text-slate-500">Utilizado</div>
          <div className="font-mono tabular-nums text-lg font-semibold mt-1" style={{ color: cor }}>{fmtBRL(utilizado)}</div>
          <div className="w-full h-1.5 rounded-full overflow-hidden mt-1.5" style={{ background: "#EEF0F7" }}>
            <div className="h-full rounded-full" style={{ width: `${Math.min(100, pctUtilizado)}%`, background: cor }} />
          </div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wide text-slate-500">Disponível</div>
          <div className="font-mono tabular-nums text-lg font-semibold text-emerald-600 mt-1">{fmtBRL(disponivel)}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Para novas compras</div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wide text-slate-500">Próxima fatura</div>
          <div className="font-mono tabular-nums text-lg font-semibold text-slate-800 mt-1">
            {proximoVencimento ? fmtData(proximoVencimento) : "—"}
          </div>
          <div className="text-[11px] mt-0.5" style={{ color: dias != null && dias <= 5 ? SEMANTIC.laranja : "#94A3B8" }}>
            {valorProximaFatura > 0 && `${fmtBRL(valorProximaFatura)}`}
            {dias != null && ` · ${dias === 0 ? "vence hoje" : dias > 0 ? `em ${dias} dias` : `vencida há ${-dias} dias`}`}
          </div>
          {cartaoProximaFatura && (
            <div className="text-[11px] text-slate-400 truncate">{cartaoProximaFatura.apelido}</div>
          )}
        </div>
      </div>
    </Panel>
  );
}

// P22 — estilos do badge de qualidade de dados. Escopo de módulo (regra TDZ,
// CLAUDE.md). Classes claras alinhadas ao tema atual do app (o commit original
// usava classes de tema escuro, que não existe mais nesta versão).
const SCORE_STYLE = {
  verde:    { wrap: "bg-emerald-50 border-emerald-200 text-emerald-700", icon: "text-emerald-600", label: "Dados confiáveis" },
  amarelo:  { wrap: "bg-amber-50 border-amber-200 text-amber-700",       icon: "text-amber-600",   label: "Dados com ressalvas" },
  vermelho: { wrap: "bg-rose-50 border-rose-200 text-rose-700",          icon: "text-rose-600",    label: "Dados com problemas" },
};

export default function DashboardPage({ data }) {
  const { entidades, filtros, parametros, lastUpdated } = data;
  const { t } = useLanguage();

  // Chave que muda a cada montagem — força Recharts a re-animar do zero
  const [animKey] = React.useState(() => Date.now());

  const resumo = useMemo(
    () => construirResumoExecutivo({ entidades, filtros, parametros }),
    [entidades, filtros, parametros]
  );

  // P22 — Score de qualidade calculado a partir do resumo já pronto + lastUpdated
  const scoreQualidade = useMemo(() => {
    const lancs = entidades.lancamentos.filter(
      (l) => filtros.empresaId === "TODAS" || l.empresaId === filtros.empresaId
    );
    return calcularScoreQualidade(resumo, lastUpdated ?? null, lancs);
  }, [resumo, lastUpdated, entidades.lancamentos, filtros.empresaId]);

  const sparkData = resumo.caixa.serieDiaria30dias.map((p) => ({ data: p.data.slice(8, 10), saldo: p.saldo }));
  const waterfallData = useMemo(() => construirWaterfall(resumo.dfcMesAtual), [resumo.dfcMesAtual]);

  // ── Referências de data e filtro ─────────────────────────────────────────
  const hoje = getDataAtualSistema();
  // Constantes de referência do sistema — CLAUDE.md regra obrigatória
  const anoAtualSistema = Number(hoje.slice(0, 4));
  const mesAtualSistema = Number(hoje.slice(5, 7)) - 1; // 0-based

  // Filtro de período selecionado (Comparativo Mensal + cards AP/AR/Fat)
  const mesRefIdx = mesesDoPeriodo(filtros).slice(-1)[0] ?? filtros.mesRef ?? parseISO(getDataAtualSistema()).getMonth();
  const anoRefComp = filtros.anoRef;
  const mesAnteriorAno = mesRefIdx === 0 ? anoRefComp - 1 : anoRefComp;
  const mesAnteriorIdx = mesRefIdx === 0 ? 11 : mesRefIdx - 1;

  // Badge de período em andamento — CLAUDE.md regra obrigatória
  const mesEmAndamento = mesRefIdx === mesAtualSistema && anoRefComp === anoAtualSistema;

  // Prefixo YYYY-MM para o mês do filtro (ex: "2026-10")
  const mesFiltroStr = String(mesRefIdx + 1).padStart(2, "0");
  const anoMesPfxFiltro = `${anoRefComp}-${mesFiltroStr}`;

  // ── Faturamento Hoje / Mês (caixa, lançamentos Entrada realizados) ────────
  const fatHojeDash = useMemo(
    () => (entidades?.lancamentos ?? [])
      .filter((l) => l.tipo === "Entrada" && !l.transferencia && l.situacao === "Realizado" && l.dataPagamento === hoje)
      .reduce((s, l) => s + l.valor, 0),
    [entidades?.lancamentos, hoje]
  );
  // Faturamento do mês do filtro (segue o filtro Mês/Ano, não hardcoded em hoje)
  const fatMesFiltro = useMemo(
    () => (entidades?.lancamentos ?? [])
      .filter((l) => l.tipo === "Entrada" && !l.transferencia && l.situacao === "Realizado" && l.dataPagamento?.startsWith(anoMesPfxFiltro))
      .reduce((s, l) => s + l.valor, 0),
    [entidades?.lancamentos, anoMesPfxFiltro]
  );

  // ── AP/AR do mês filtrado (para mês não corrente: total pago/recebido) ───
  const totaisDoMesFiltro = useMemo(() => {
    const lancs = excluirTransferencias(entidades?.lancamentos ?? []).filter(
      (l) => l.situacao === "Realizado" &&
             l.dataPagamento?.startsWith(anoMesPfxFiltro) &&
             (filtros.empresaId === "TODAS" || l.empresaId === filtros.empresaId)
    );
    const recebido = lancs.filter((l) => l.tipo === "Entrada").reduce((s, l) => s + l.valor, 0);
    const pago     = lancs.filter((l) => l.tipo === "Saída").reduce((s, l) => s + l.valor, 0);
    return { recebido, pago };
  }, [entidades?.lancamentos, anoMesPfxFiltro, filtros.empresaId]);

  // ── Saldo de caixa no último dia do mês filtrado (apenas para mês não corrente) ──
  // Usa calcularPosicaoConsolidada passando endOfMonthISO como dataReferencia,
  // que soma saldoInicial das contas + todos os Realizados até aquela data.
  const saldoFinalDoMesFiltro = useMemo(() => {
    if (mesEmAndamento) return null; // mês corrente usa caixa disponível de hoje
    const contasFiltradas = (entidades?.contasBancarias ?? []).filter(
      (c) => filtros.empresaId === "TODAS" || c.empresaId === filtros.empresaId
    );
    const dataFimMes = endOfMonthISO(anoRefComp, mesRefIdx);
    const posicao = calcularPosicaoConsolidada(contasFiltradas, entidades?.lancamentos ?? [], dataFimMes);
    return posicao?.disponivel ?? 0;
  }, [entidades?.contasBancarias, entidades?.lancamentos, anoRefComp, mesRefIdx, mesEmAndamento, filtros.empresaId]);

  // Comparativo Mensal (Bloco 4, pendência 2): único trecho do Dashboard que
  // usa o filtro Mês/Ano — os cards de caixa/EBITDA YTD acima continuam
  // hoje-real (resumo, de resumoExecutivo.js, nunca lê filtros de período).
  // Calculado localmente com calcularDRE (mesma função do DRE Gerencial),
  // não duplica lógica nem toca resumoExecutivo.js.
  const comparativoMensal = useMemo(() => {
    const lancsBase = excluirTransferencias(entidades.lancamentos).filter(
      (l) => l.situacao === "Realizado" && (filtros.empresaId === "TODAS" || l.empresaId === filtros.empresaId)
    );
    const doMes = (ano, mes) => lancsBase.filter((l) => {
      const [a, m] = l.competencia.split("-").map(Number);
      return a === ano && m - 1 === mes;
    });
    const atual = calcularDRE(doMes(anoRefComp, mesRefIdx), entidades.planoDeContas);
    const anterior = calcularDRE(doMes(mesAnteriorAno, mesAnteriorIdx), entidades.planoDeContas);
    const deltaPct = (a, b) => (b !== 0 ? ((a - b) / Math.abs(b)) * 100 : null);
    return {
      atual, anterior,
      deltaReceitaPct: deltaPct(atual.receitaBruta, anterior.receitaBruta),
      deltaEbitdaPct: deltaPct(atual.ebitda, anterior.ebitda),
    };
  }, [entidades.lancamentos, entidades.planoDeContas, filtros.empresaId, anoRefComp, mesRefIdx, mesAnteriorAno, mesAnteriorIdx]);

  const pior = resumo.caixa.piorPontoProjetado90;
  const diasAtePior = pior ? diffDaysISO(resumo.dataReferencia, pior.data) : null;
  const subTendencia = pior && diasAtePior != null
    ? `Pior ponto em ${diasAtePior}d: ${fmtBRL(pior.saldo)}`
    : undefined;

  // P22 — badge de qualidade de dados (estilos em SCORE_STYLE, escopo de módulo)
  const scoreStyle = SCORE_STYLE[scoreQualidade.nivel];
  const { fatores } = scoreQualidade;

  const tooltipScore = [
    `Frescor: ${fatores.frescor.pts}/${fatores.frescor.max}pts${fatores.frescor.horasDesdeUpdate != null ? ` (${fatores.frescor.horasDesdeUpdate.toFixed(1)}h atrás)` : " (sem dados)"}`,
    `Conciliação: ${fatores.conciliacao.pts}/${fatores.conciliacao.max}pts (${fatores.conciliacao.qtdPendentes} pendente(s))`,
    `Orçamento: ${fatores.orcamento.pts}/${fatores.orcamento.max}pts (${fatores.orcamento.alertas} alerta(s) de desvio)`,
    `Completude: ${fatores.completude.pts}/${fatores.completude.max}pts (${fatores.completude.total} lançamentos)`,
  ].join(" · ");

  return (
    <div className="flex flex-col gap-6">

      {/* P22 — Badge de confiança no dado */}
      <div className={`flex items-center justify-between gap-3 border rounded-lg px-4 py-2.5 ${scoreStyle.wrap}`}>
        <div className="flex items-center gap-2 text-sm font-medium">
          <ShieldCheck size={16} className={scoreStyle.icon} />
          <span>{scoreStyle.label}</span>
          <span className="font-mono text-xs opacity-70">({scoreQualidade.score}/100)</span>
        </div>
        <div className="flex items-center gap-4 text-[11px] opacity-80">
          <span title={tooltipScore} className="cursor-help underline decoration-dotted">
            {`F:${fatores.frescor.pts} C:${fatores.conciliacao.pts} O:${fatores.orcamento.pts} P:${fatores.completude.pts}`}
          </span>
          <span className="text-slate-500">
            Atualizado: {lastUpdated ? fmtDataHora(lastUpdated) : "—"}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <KpiCard label={t("kpi.caixaDisponivel")} value={fmtBRL(resumo.caixa.disponivel)} tone={resumo.caixa.disponivel >= 0 ? "positive" : "negative"} sub={`Data-base: ${fmtData(resumo.dataReferencia)}`} basis="caixa" />
        {mesEmAndamento ? (
          <KpiCard label={t("kpi.contasReceberAberto")} value={fmtBRL(resumo.contasReceber.totalEmAberto)} tone={toneDeSaude(classificarInadimplencia(resumo.contasReceber.inadimplenciaPct))}
            sub={`Vencido: ${fmtBRL(resumo.contasReceber.totalVencido)} (${resumo.contasReceber.inadimplenciaPct.toFixed(1)}%) · em andamento`} tooltip="Carteira em aberto (posição de hoje) — cor pelo % vencido: verde <5%, amarelo 5-10%, vermelho >10%." />
        ) : (
          <KpiCard label={`AR Recebido — ${MESES[mesRefIdx]}/${anoRefComp}`} value={fmtBRL(totaisDoMesFiltro.recebido)} tone={totaisDoMesFiltro.recebido > 0 ? "positive" : "neutral"}
            sub={`Caixa final ${MESES[mesRefIdx]}: ${fmtBRL(saldoFinalDoMesFiltro)}`} tooltip="Para meses encerrados: total dos lançamentos Entrada realizados com dataPagamento no mês. Legenda: saldo consolidado de caixa no último dia do mês (Realizados acumulados)." />
        )}
        {mesEmAndamento ? (
          <KpiCard label={t("kpi.contasPagarAberto")} value={fmtBRL(resumo.contasPagar.totalEmAberto)} tone={toneDeSaude(classificarInadimplencia(resumo.contasPagar.atrasoPct))}
            sub={`Vencido: ${fmtBRL(resumo.contasPagar.totalVencido)} (${resumo.contasPagar.atrasoPct.toFixed(1)}%) · em andamento`} tooltip="Carteira em aberto (posição de hoje) — cor pelo % em atraso: verde <5%, amarelo 5-10%, vermelho >10%." />
        ) : (
          <KpiCard label={`AP Pago — ${MESES[mesRefIdx]}/${anoRefComp}`} value={fmtBRL(totaisDoMesFiltro.pago)} tone={totaisDoMesFiltro.pago > 0 ? "negative" : "neutral"}
            sub={`Caixa final ${MESES[mesRefIdx]}: ${fmtBRL(saldoFinalDoMesFiltro)}`} tooltip="Para meses encerrados: total dos lançamentos Saída realizados com dataPagamento no mês. Legenda: saldo consolidado de caixa no último dia do mês (Realizados acumulados)." />
        )}
        <KpiCard label={t("kpi.caixaProjetado30")} value={fmtBRL(resumo.caixa.projetado30dias)} tone={resumo.caixa.projetado30dias >= 0 ? "positive" : "negative"} sub={subTendencia ?? `Data-base: ${fmtData(resumo.dataReferencia)} + 30 dias`} basis="caixa"
          tooltip="Projeção de caixa: parte do Caixa Disponível de hoje e soma/subtrai os títulos já cadastrados (Previsto/Vencido) com vencimento nos próximos 30 dias — não é o saldo real desses dias, é uma estimativa com a carteira atual." />
      </div>

      <div className="grid grid-cols-4 gap-4">
        <KpiCard label={t("kpi.receitaBrutaAno")} value={fmtBRL(resumo.dreYTD.receitaBruta)} tone="positive" basis="competencia"
          tooltip="Soma da Receita Bruta (DRE, regime de Competência) de todos os meses do ano corrente até hoje (Year-to-Date) — usa Data de Competência, não Data de Vencimento/Pagamento." />
        <KpiCard label={t("kpi.ebitdaAno")} value={fmtBRL(resumo.dreYTD.ebitda)} tone={resumo.dreYTD.ebitda >= 0 ? "positive" : "negative"} basis="competencia" />
        <KpiCard label={t("kpi.desvioOrcamento")} value={fmtBRL(resumo.orcadoRealizado.desvioTotalVsOrcamento)} tone={resumo.orcadoRealizado.desvioTotalVsOrcamento >= 0 ? "positive" : "negative"} basis="competencia"
          tooltip="Número LÍQUIDO: soma o desvio (favorável menos desfavorável) dos 6 grupos do DRE. Grupos favoráveis podem mascarar grupos desfavoráveis — um total pequeno aqui não significa que todo grupo está dentro do orçado. Ver 'Alertas Executivos' abaixo para a composição por grupo." />
        <KpiCard label={t("kpi.inadimplenciaReceber")} value={`${resumo.contasReceber.inadimplenciaPct.toFixed(1)}%`} tone={resumo.contasReceber.totalVencido > 0 ? "negative" : "neutral"} />
      </div>
      <div className="grid grid-cols-4 gap-4">
        {mesEmAndamento && (
          <KpiCard label="Faturamento Hoje" value={fmtBRL(fatHojeDash)} tone={fatHojeDash > 0 ? "positive" : "neutral"} sub={`Recebimentos realizados em ${fmtData(hoje)}`} basis="caixa" />
        )}
        <KpiCard label={`Faturamento ${MESES[mesRefIdx]}/${anoRefComp}`} value={fmtBRL(fatMesFiltro)} tone={fatMesFiltro > 0 ? "positive" : "neutral"} sub={mesEmAndamento ? "Recebimentos realizados no mês (em andamento)" : "Recebimentos realizados no mês selecionado"} basis="caixa" />
      </div>

      {/* P4 — Faturamento dia/mês/YTD + Projeções +15/+60/+90d */}
      <div className="grid grid-cols-7 gap-3">
        <KpiCard label="Faturado Hoje" value={fmtBRL(resumo.faturamento.hoje)} tone={resumo.faturamento.hoje > 0 ? "positive" : "neutral"} basis="caixa"
          tooltip="Entradas realizadas (caixa) com dataPagamento = hoje — regime de Caixa, não Competência." />
        <KpiCard label="Faturado no Mês" value={fmtBRL(resumo.faturamento.mes)} tone="positive" basis="caixa"
          tooltip="Entradas realizadas (caixa) desde o 1º dia do mês até hoje." />
        <KpiCard label="Receita Bruta YTD" value={fmtBRL(resumo.faturamento.ytd)} tone="positive" basis="competencia"
          tooltip="Receita Bruta Year-to-Date — regime de Competência (mesmo valor do card Receita Bruta Ano acima, reapresentado por contexto)." />
        <KpiCard label="Caixa +15d" value={fmtBRL(resumo.caixa.projetado15dias)} tone={resumo.caixa.projetado15dias >= 0 ? "positive" : "negative"} basis="caixa"
          tooltip="Projeção: Caixa Disponível hoje + títulos Previsto/Vencido com vencimento nos próximos 15 dias." />
        <KpiCard label="Caixa +60d" value={fmtBRL(resumo.caixa.projetado60dias)} tone={resumo.caixa.projetado60dias >= 0 ? "positive" : "negative"} basis="caixa"
          tooltip="Projeção: Caixa Disponível hoje + títulos Previsto/Vencido com vencimento nos próximos 60 dias." />
        <KpiCard label="Caixa +90d" value={fmtBRL(resumo.caixa.projetado90dias)} tone={resumo.caixa.projetado90dias >= 0 ? "positive" : "negative"} basis="caixa"
          tooltip="Projeção: Caixa Disponível hoje + títulos Previsto/Vencido com vencimento nos próximos 90 dias." />
        <KpiCard label="Caixa Total Consol." value={fmtBRL(resumo.caixa.totalConsolidado)} tone="neutral" basis="caixa"
          tooltip="Caixa Disponível + Aplicações Financeiras (semLiquidez) — total bruto, não disponível de imediato." />
      </div>

      <Panel title="Comparativo Mensal" subtitle={`${MESES[mesRefIdx]}/${anoRefComp} vs. ${MESES[mesAnteriorIdx]}/${mesAnteriorAno} — Regime de Competência, use o filtro Mês/Ano acima pra escolher outro mês`}>
        <div className="grid grid-cols-2 gap-6">
          <div className="flex flex-col gap-1">
            <span className="text-[11px] text-slate-500 uppercase tracking-wide">Receita Bruta</span>
            <div className="flex items-baseline gap-3">
              <span className="font-mono tabular-nums text-xl font-semibold text-slate-900">{fmtBRL(comparativoMensal.atual.receitaBruta)}</span>
              {comparativoMensal.deltaReceitaPct != null && (
                <span className={`text-sm font-medium ${comparativoMensal.deltaReceitaPct >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                  {comparativoMensal.deltaReceitaPct >= 0 ? "▲" : "▼"} {Math.abs(comparativoMensal.deltaReceitaPct).toFixed(0)}%
                </span>
              )}
            </div>
            <span className="text-[11px] text-slate-400">{MESES[mesAnteriorIdx]}/{mesAnteriorAno}: {fmtBRL(comparativoMensal.anterior.receitaBruta)}</span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-[11px] text-slate-500 uppercase tracking-wide">EBITDA</span>
            <div className="flex items-baseline gap-3">
              <span className={`font-mono tabular-nums text-xl font-semibold ${comparativoMensal.atual.ebitda >= 0 ? "text-slate-900" : "text-rose-600"}`}>{fmtBRL(comparativoMensal.atual.ebitda)}</span>
              {comparativoMensal.deltaEbitdaPct != null && (
                <span className={`text-sm font-medium ${comparativoMensal.deltaEbitdaPct >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                  {comparativoMensal.deltaEbitdaPct >= 0 ? "▲" : "▼"} {Math.abs(comparativoMensal.deltaEbitdaPct).toFixed(0)}%
                </span>
              )}
            </div>
            <span className="text-[11px] text-slate-400">{MESES[mesAnteriorIdx]}/{mesAnteriorAno}: {fmtBRL(comparativoMensal.anterior.ebitda)}</span>
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-3 gap-4">
        <Gauge
          label="Liquidez Seca"
          value={resumo.caixa.indiceLiquidezSeca}
          min={0} max={3}
          meta={parametros.metaLiquidezSeca}
          bands={[{ upTo: parametros.metaLiquidezSeca * 0.67, color: SEMANTIC.vermelhoClaro }, { upTo: parametros.metaLiquidezSeca, color: SEMANTIC.laranjaClaro }, { upTo: 3, color: SEMANTIC.verdeClaro }]}
          formatValue={(v) => `${v.toFixed(2)}x`}
          sub={`(Caixa Disponível + Contas a Receber em aberto) ÷ Contas a Pagar em aberto — meta ${parametros.metaLiquidezSeca.toFixed(2)}x configurável em Governança`}
          tooltip="O que já é caixa ou vai virar caixa via cobrança, sem contar aplicações."
        />
        <Gauge
          label="Liquidez Corrente"
          value={resumo.caixa.indiceLiquidezCorrente}
          min={0} max={3}
          meta={parametros.metaLiquidezCorrente}
          bands={[{ upTo: parametros.metaLiquidezCorrente * 0.67, color: SEMANTIC.vermelhoClaro }, { upTo: parametros.metaLiquidezCorrente, color: SEMANTIC.laranjaClaro }, { upTo: 3, color: SEMANTIC.verdeClaro }]}
          formatValue={(v) => `${v.toFixed(2)}x`}
          sub={`(Caixa Disponível + Aplicações + Contas a Receber em aberto) ÷ Contas a Pagar em aberto — meta ${parametros.metaLiquidezCorrente.toFixed(2)}x configurável em Governança`}
          tooltip="Tudo somado, incluindo o que pode ser resgatado de aplicações."
        />
        <Gauge
          label="Inadimplência"
          value={resumo.contasReceber.inadimplenciaPct}
          min={0} max={20}
          meta={16}
          bands={[{ upTo: 5, color: SEMANTIC.verdeClaro }, { upTo: 10, color: SEMANTIC.laranjaClaro }, { upTo: 20, color: SEMANTIC.vermelhoClaro }]}
          formatValue={(v) => `${v.toFixed(1)}%`}
          sub="Vencido ÷ Carteira AR — <5% verde, 5-10% amarelo, >10% vermelho"
        />
      </div>

      <ResumoCartoes entidades={entidades} filtros={filtros} />

      <Panel title="Composição do Caixa do Mês" subtitle={`Caixa Inicial → Operacional → Investimentos → Financiamentos → Caixa Final — Data-base: ${fmtData(resumo.dataReferencia)} (sempre o mês corrente real, não segue o filtro Mês/Ano abaixo)`}>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={waterfallData} margin={{ top: 20 }}>
            {/* Um gradiente por cor do waterfall: topo saturado, base mais
                clara. Dá volume à barra sem sombra, que em barra fica suja. */}
            <defs>
              {Object.entries(COR_WATERFALL).map(([k, cor]) => (
                <linearGradient key={k} id={`gradWf-${k}`} x1="0" y1="0" x2="0" y2="1">
                  {gradienteBarraStops(cor).map((s) => <stop key={s.offset} {...s} />)}
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid {...GRID} />
            <XAxis dataKey="label" {...EIXO} />
            <YAxis {...EIXO} fontSize={10} tickFormatter={fmtBRLShort} width={56} />
            <Tooltip {...tooltipProps()} formatter={(v, name, props) => name === "delta" ? [fmtBRL(props.payload.valorReal), "Valor"] : [null, null]} />
            <Bar dataKey="base" stackId="wf" fill="transparent" isAnimationActive={false} />
            <Bar dataKey="delta" stackId="wf" radius={RAIO_BARRA_CHEIA} key={animKey} {...ANIM}>
              {waterfallData.map((d, i) => <Cell key={i} fill={`url(#gradWf-${d.cor})`} />)}
              <LabelList dataKey="valorReal" position="top" formatter={fmtBRLShort} style={{ fontSize: 11, fill: "#475569" }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </Panel>

      <Panel title="Alertas Executivos" subtitle={resumo.alertas.length === 0 ? "Nenhum alerta sustentado pelos dados atuais" : `${resumo.alertas.length} ponto(s) de atenção`}>
        <InfoNote>
          Cada linha aponta pro card/tela onde o número completo está. Severidade <span className="text-rose-600 font-medium">Alta</span> = liquidez
          projetada fica negativa, caixa consolidado ATUAL abaixo do mínimo configurado, ou título já vencido; <span className="text-amber-600 font-medium">Média</span> = caixa
          projetado (futuro) abaixo do mínimo, pagamento/recebimento relevante próximo, concentração de carteira acima de {parametros.limiteConcentracaoPct}%,
          ou desvio orçamentário acima de {fmtBRL(parametros.materialidadeValor)} e {parametros.materialidadePct}% ao mesmo tempo — cortes configuráveis em Governança;
          <span className="text-brand-violet-deep font-medium"> Informativa</span> = evento de rotina (ex.: sweep automático de caixa), não é risco.
        </InfoNote>
        {resumo.alertas.length === 0 ? <span className="text-sm text-slate-400">Sem alertas no momento.</span> : (
          <div className="flex flex-col gap-2 mt-3">
            {resumo.alertas.map((a, i) => {
              const cor = a.severidade === "Alta" ? "text-rose-600" : a.severidade === "Média" ? "text-amber-600" : "text-brand-violet-deep";
              const tone = a.severidade === "Alta" ? "rose" : a.severidade === "Média" ? "amber" : "indigo";
              const Icon = a.severidade === "Informativa" ? Info : AlertTriangle;
              return (
                <div key={i} className={`flex items-start gap-2 text-sm ${cor}`}>
                  <Icon size={14} className="mt-0.5 shrink-0" />
                  <span>{TEXTO_ALERTA[a.tipo]?.(a) ?? a.tipo}</span>
                  <Badge tone={tone}>{a.severidade}</Badge>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      <div className="grid grid-cols-3 gap-4">
        <Panel title="Evolução do Caixa (30 dias)" className="col-span-2">
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={sparkData}>
              <defs>
                <linearGradient id="gradDash" x1="0" y1="0" x2="0" y2="1">
                  {gradienteStops(BRAND.ciano).map((s) => <stop key={s.offset} {...s} />)}
                </linearGradient>
              </defs>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="data" {...EIXO} fontSize={10} />
              {/* Achado (comando dashboard-causa-raiz, 2b): a série diária JÁ
                  oscila de verdade dia a dia (entradas/saídas reais variam)
                  — o que achatava a linha era o eixo Y partindo de 0 por
                  padrão, espremendo uma variação real de ~R$ 20-30k lá no
                  topo de uma escala de ~R$ 800k+. Mesmo ajuste já usado no
                  sparkline de Câmbio (TesourariaPage.jsx): domain
                  dataMin/dataMax em vez de deixar o Recharts assumir [0,
                  max]. Não mexemos em buildFluxoCaixaDiario — os valores
                  continuam os mesmos, só a escala do eixo mudou. */}
              <YAxis {...EIXO} fontSize={10} tickFormatter={fmtBRLShort} width={56} domain={["dataMin", "dataMax"]} />
              <Tooltip {...tooltipProps({ linha: true })} formatter={(v) => fmtBRL(v)} />
              <ReferenceLine y={0} stroke={SEMANTIC.vermelho} strokeDasharray="2 4" />
              <Area dataKey="saldo" key={animKey} {...areaProps(BRAND.ciano, "gradDash")} />
            </AreaChart>
          </ResponsiveContainer>
        </Panel>
        <Panel title="Despesas por Centro de Custo (Top 6)">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={resumo.despesasPorCentroCusto} layout="vertical" margin={{ left: 20 }}>
              {/* Barra horizontal: gradiente no eixo X, saturado na origem */}
              <defs>
                <linearGradient id="gradCC" x1="0" y1="0" x2="1" y2="0">
                  {gradienteBarraStops(BRAND.roxo, { topo: 1, base: 0.55 }).map((s) => <stop key={s.offset} {...s} />)}
                </linearGradient>
              </defs>
              <CartesianGrid {...GRID} vertical horizontal={false} />
              <XAxis type="number" {...EIXO} fontSize={10} tickFormatter={fmtBRLShort} />
              <YAxis type="category" dataKey="nome" {...EIXO} fontSize={10} width={90} />
              <Tooltip {...tooltipProps()} formatter={(v) => fmtBRL(v)} />
              <Bar dataKey="valor" fill="url(#gradCC)" radius={RAIO_BARRA_H} key={animKey} {...ANIM} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Panel title="Top Clientes (em aberto)">
          {resumo.contasReceber.concentracaoTop5.map((c) => (
            <div key={c.id} className="flex justify-between text-sm py-1 border-b border-slate-100"><span className="text-slate-600">{c.nome}</span><span className="font-mono">{fmtBRL(c.valor)}</span></div>
          ))}
        </Panel>
        <Panel title="Top Fornecedores (em aberto)">
          {resumo.contasPagar.concentracaoTop5.map((c) => (
            <div key={c.id} className="flex justify-between text-sm py-1 border-b border-slate-100"><span className="text-slate-600">{c.nome}</span><span className="font-mono">{fmtBRL(c.valor)}</span></div>
          ))}
          {resumo.contasPagar.despesasInternas > 0 && (
            <div className="flex justify-between text-xs text-slate-400 pt-2 mt-1">
              <span>Despesas internas (sem fornecedor vinculado)</span><span className="font-mono">{fmtBRL(resumo.contasPagar.despesasInternas)}</span>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
