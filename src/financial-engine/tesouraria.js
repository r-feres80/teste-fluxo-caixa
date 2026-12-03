import { valorComSinal, estaRealizado, excluirTransferencias } from "./lancamentos.js";

/** Saldo de uma conta bancária = saldo inicial + todo Realizado pago/recebido até a Data de Referência (inclui transferências — dinheiro que de fato mudou de conta). */
export function calcularSaldoConta(conta, lancamentos, dataReferencia) {
  const movimento = lancamentos
    .filter((l) => l.contaBancariaId === conta.id && estaRealizado(l) && l.dataPagamento && l.dataPagamento <= dataReferencia)
    .reduce((s, l) => s + valorComSinal(l), 0);
  return conta.saldoInicial + movimento;
}

export function calcularSaldosPorConta(contasBancarias, lancamentos, dataReferencia) {
  return contasBancarias.map((conta) => ({ conta, saldo: calcularSaldoConta(conta, lancamentos, dataReferencia) }));
}

export function calcularSaldoPorBanco(contasBancarias, lancamentos, dataReferencia) {
  const saldos = calcularSaldosPorConta(contasBancarias, lancamentos, dataReferencia);
  const porBanco = new Map();
  saldos.forEach(({ conta, saldo }) => porBanco.set(conta.bancoId, (porBanco.get(conta.bancoId) || 0) + saldo));
  return porBanco;
}

export function calcularSaldoPorEmpresa(contasBancarias, lancamentos, dataReferencia) {
  const saldos = calcularSaldosPorConta(contasBancarias, lancamentos, dataReferencia);
  const porEmpresa = new Map();
  saldos.forEach(({ conta, saldo }) => porEmpresa.set(conta.empresaId, (porEmpresa.get(conta.empresaId) || 0) + saldo));
  return porEmpresa;
}

/** Conta de Aplicação que recebe o sweep de uma empresa: a de menor id entre
 * as aplicações ativas. Exportada para a Tesouraria reconhecer essa conta
 * como liquidez diária (D+0) sem duplicar o critério. */
export function contaAplicacaoSweep(contasBancarias, empresaId) {
  return contasBancarias
    .filter((c) => c.ativo && c.semLiquidez === "true" && c.empresaId === empresaId)
    .sort((a, b) => Number(a.id.slice(2)) - Number(b.id.slice(2)))[0];
}

/**
 * Aplicação de liquidez diária (D+0): resgatável no mesmo dia, entra nas
 * projeções e na cobertura de caixa. Reconhecida por:
 *  - campo explícito `liquidezDiaria: true` na conta (premissa: o modelo não
 *    tinha campo de liquidez/resgate; criado para CDB DI e afins), ou
 *  - ser a conta de Aplicação que recebe o sweep da empresa (o sweep devolve
 *    esse dinheiro via resgate automático quando o líquido cai do mínimo).
 */
export function ehLiquidezDiaria(conta, contasBancarias) {
  if (conta.semLiquidez !== "true" || !conta.ativo) return false;
  if (conta.liquidezDiaria === true) return true;
  return contaAplicacaoSweep(contasBancarias, conta.empresaId)?.id === conta.id;
}

export function calcularPosicaoConsolidada(contasBancarias, lancamentos, dataReferencia) {
  const saldos = calcularSaldosPorConta(contasBancarias.filter((c) => c.ativo), lancamentos, dataReferencia);
  const total = saldos.reduce((s, { saldo }) => s + saldo, 0);
  const aplicacoes = saldos.filter(({ conta }) => conta.semLiquidez === "true").reduce((s, { saldo }) => s + saldo, 0);
  const disponivel = total - aplicacoes;
  // Regra do dono (projeções/cobertura/alertas de falta de caixa): somam as
  // aplicações de liquidez diária (D+0). Disponível continua SEM aplicações.
  const aplicacoesLiquidezDiaria = saldos
    .filter(({ conta }) => ehLiquidezDiaria(conta, contasBancarias))
    .reduce((s, { saldo }) => s + saldo, 0);
  const caixaComLiquidezDiaria = disponivel + aplicacoesLiquidezDiaria;
  return { total, aplicacoes, disponivel, aplicacoesLiquidezDiaria, caixaComLiquidezDiaria, saldos };
}

/** Entradas/Saídas do dia — só movimento operacional real (exclui transferências internas). */
export function calcularMovimentoDoDia(lancamentos, data) {
  const doDia = excluirTransferencias(lancamentos).filter((l) => estaRealizado(l) && l.dataPagamento === data);
  const entradas = doDia.filter((l) => l.tipo === "Entrada").reduce((s, l) => s + l.valor, 0);
  const saidas = doDia.filter((l) => l.tipo === "Saída").reduce((s, l) => s + l.valor, 0);
  return { entradas, saidas, lancamentos: doDia };
}

export function listarTransferencias(lancamentos) {
  const grupos = new Map();
  lancamentos.filter((l) => l.transferencia).forEach((l) => {
    const g = grupos.get(l.transferenciaGrupoId) || [];
    g.push(l);
    grupos.set(l.transferenciaGrupoId, g);
  });
  return Array.from(grupos.entries()).map(([id, itens]) => ({ id, itens }));
}
