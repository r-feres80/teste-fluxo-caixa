// P22 — Score de Qualidade de Dados
// Função pura: recebe o resumo executivo já calculado + lastUpdated (ISO string
// ou null) e devolve { score: 0–100, nivel: "verde"|"amarelo"|"vermelho", fatores }.
// Declarada em módulo separado (escopo de módulo) para evitar TDZ ao ser
// consumida em useMemo/useEffect no Dashboard — ver CLAUDE.md, regra TDZ.

// Pesos dos 4 fatores (devem somar 100)
const PESO_FRESCOR        = 35; // horas desde lastUpdated
const PESO_CONCILIACAO    = 25; // títulos Previsto vencidos sem baixa
const PESO_ORCAMENTO      = 25; // cobertura orçamentária dos lançamentos
const PESO_COMPLETUDE     = 15; // lançamentos Realizados sem parceiro

/**
 * @param {object} resumo  - saída de construirResumoExecutivo()
 * @param {string|null} lastUpdated - ISO timestamp da última gravação (useAppData)
 * @param {Array}  lancamentos - lista bruta de lançamentos filtrados pelo empresa
 * @param {number} [agora] - epoch ms (injetável para teste; padrão Date.now())
 * @returns {{ score: number, nivel: string, fatores: object }}
 */
export function calcularScoreQualidade(resumo, lastUpdated, lancamentos, agora = Date.now()) {
  // --- Fator 1: Frescor (35 pts) ---
  // 100% até 2h, decai linearmente até 0% em 48h
  let ptsFrescor = PESO_FRESCOR;
  let horasDesdeUpdate = null;
  if (lastUpdated) {
    horasDesdeUpdate = (agora - new Date(lastUpdated).getTime()) / 3_600_000;
    const pctFrescor = Math.max(0, 1 - Math.max(0, horasDesdeUpdate - 2) / 46);
    ptsFrescor = Math.round(PESO_FRESCOR * pctFrescor);
  }

  // --- Fator 2: Conciliações pendentes (25 pts) ---
  // Sem alerta = 100%; 1-5 pendentes = 60%; 6-20 = 20%; >20 = 0%
  const alertaConciliacao = resumo.alertas.find((a) => a.tipo === "conciliacao_pendente");
  let ptsConciliacao = PESO_CONCILIACAO;
  let qtdPendentes = 0;
  if (alertaConciliacao) {
    qtdPendentes = alertaConciliacao.qtd;
    const pct = qtdPendentes <= 5 ? 0.6 : qtdPendentes <= 20 ? 0.2 : 0;
    ptsConciliacao = Math.round(PESO_CONCILIACAO * pct);
  }

  // --- Fator 3: Cobertura orçamentária (25 pts) ---
  // % de desvios "tem orçamento" / total do mês do orcadoRealizado
  // Proxy: se o resumo tem desvioTotalVsOrcamento ≠ 0 e previstoTotalPeriodo > 0,
  // calculamos a cobertura pelos nós com orçamento vs sem orçamento.
  // Como não temos o numerador diretamente, usamos presença de alerta de desvio
  // acima de 20% como proxy de baixa cobertura orçamentária.
  const alertasDesvio = resumo.alertas.filter((a) => a.tipo === "desvio_orcamentario");
  let ptsOrcamento = PESO_ORCAMENTO;
  if (alertasDesvio.length >= 3) ptsOrcamento = Math.round(PESO_ORCAMENTO * 0.5);
  else if (alertasDesvio.length >= 1) ptsOrcamento = Math.round(PESO_ORCAMENTO * 0.75);

  // --- Fator 4: Completude de parceiro (15 pts) ---
  // % de lançamentos Realizados (Entrada com cliente / Saída com fornecedor)
  const realizados = (lancamentos || []).filter(
    (l) => l.situacao === "Realizado" && !l.transferencia
  );
  let ptsCompletude = PESO_COMPLETUDE;
  if (realizados.length > 0) {
    const semParceiro = realizados.filter(
      // O modelo de dados usa clienteFornecedorId (esqueletofinanceiro.md);
      // clienteId/fornecedorId não existem e zeravam este fator sempre.
      (l) => !l.clienteFornecedorId
    ).length;
    const pct = 1 - semParceiro / realizados.length;
    ptsCompletude = Math.round(PESO_COMPLETUDE * pct);
  }

  const score = ptsFrescor + ptsConciliacao + ptsOrcamento + ptsCompletude;
  const nivel = score >= 75 ? "verde" : score >= 50 ? "amarelo" : "vermelho";

  return {
    score,
    nivel,
    fatores: {
      frescor:     { pts: ptsFrescor,     max: PESO_FRESCOR,     horasDesdeUpdate },
      conciliacao: { pts: ptsConciliacao, max: PESO_CONCILIACAO, qtdPendentes },
      orcamento:   { pts: ptsOrcamento,   max: PESO_ORCAMENTO,   alertas: alertasDesvio.length },
      completude:  { pts: ptsCompletude,  max: PESO_COMPLETUDE,  total: realizados.length },
    },
  };
}
