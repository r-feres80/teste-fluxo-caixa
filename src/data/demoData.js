// Dataset demonstrativo — 100% fictício, em português, moeda R$/pt-BR.
// Construído para exercitar toda a hierarquia de Plano de Contas e Centro
// de Custo desde a Fase 1. Lançamentos reais de movimento entram na Fase 2.

// Versão do bundle de dados demo. Incrementar sempre que lancamentosImportados.json
// ou qualquer dado demo for atualizado. useAppData verifica na carga: se o valor
// armazenado no localStorage difere deste, força regeneração automática do demoFresco().
export const DEMO_DATA_VERSION = "2026-12-04-v10"; // Rebalanceia atraso dos recebidos AR (scripts/rebalancear-atraso-recebidos-ar.mjs)

import { todayISO, addDaysISO } from "../utils/dateUtils.js";
import lancamentosImportadosRaw from "./lancamentosImportados.json" with { type: "json" };
import clientesImportados from "./clientesImportados.json" with { type: "json" };
import fornecedoresImportados from "./fornecedoresImportados.json" with { type: "json" };
import orcamentoItensGerados from "./orcamentoItensGerados.json" with { type: "json" };

// DRE/DFC/Tesouraria/Fluxo de Caixa/Contas a Pagar/Receber são módulos de
// FATO: sempre o "hoje" real do dispositivo, nunca uma data fixa. O dado real
// importado (Leva 3) usa datas fixas (maio-novembro/2026, planilha real de
// teste) — diferente da massa sintética anterior, que era evergreen. Ver
// disciplina completa em demoDataGenerator.js.

export const demoEmpresas = [
  { id: "e1", nome: "Tintas ABC Ltda", cnpj: "12.345.678/0001-01", ativo: true },
];

export const demoUnidades = [
  { id: "u1", empresaId: "e1", nome: "Matriz - São Paulo", ativo: true },
  { id: "u2", empresaId: "e1", nome: "CD - Guarulhos", ativo: true },
];

// Expandido de 4 -> 10 (Bloco B/Etapa 1) para a carteira de ~2.000
// lançamentos sintéticos não concentrar tudo em 4 parceiros só. Leva 3
// (import real) acrescenta mais 6 clientes/6 fornecedores que apareciam na
// planilha real e não existiam ainda — ver clientesImportados.json/
// fornecedoresImportados.json (auto-criados pela função real de import,
// scripts/mesmo fluxo de "Importar Dados").
const demoClientesBase = [
  { id: "c1", nome: "Construtora Delta Paulista Ltda", documento: "12.345.678/0001-90", ativo: true, regiao: "Sudeste" },
  { id: "c2", nome: "Casa Nova Materiais de Construção", documento: "23.456.789/0001-11", ativo: true, regiao: "Sul" },
  { id: "c3", nome: "Pinturas Horizonte Engenharia", documento: "34.567.890/0001-22", ativo: true, regiao: "Sudeste" },
  { id: "c4", nome: "Rede Constrular Materiais Ltda", documento: "45.678.901/0001-33", ativo: true, regiao: "Sudeste" },
  { id: "c5", nome: "Distribuidora Cores do Nordeste", documento: "56.789.012/0001-44", ativo: true, regiao: "Nordeste" },
  { id: "c6", nome: "Construtora Meridional Sul Ltda", documento: "67.890.123/0001-55", ativo: true, regiao: "Sul" },
  { id: "c7", nome: "Max Construções Centro-Oeste", documento: "78.901.234/0001-66", ativo: true, regiao: "Centro-Oeste" },
  { id: "c8", nome: "Pinturas Especiais Paulistana", documento: "89.012.345/0001-77", ativo: true, regiao: "Sudeste" },
  { id: "c9", nome: "Volare Empreendimentos Imobiliários", documento: "90.123.456/0001-88", ativo: true, regiao: "Sul" },
  { id: "c10", nome: "Nordestão Materiais de Construção", documento: "01.234.567/0001-99", ativo: true, regiao: "Nordeste" },
];
export const demoClientes = [...demoClientesBase, ...clientesImportados];

const demoFornecedoresBase = [
  { id: "f1", nome: "Química Brasil Pigmentos e Resinas", documento: "11.222.333/0001-44", ativo: true },
  { id: "f2", nome: "Transportadora Rápido Brasil", documento: "22.333.444/0001-55", ativo: true },
  { id: "f3", nome: "Embalagens Metálicas Sul Ltda", documento: "33.444.555/0001-66", ativo: true },
  { id: "f4", nome: "Escritório Contábil Confiança", documento: "44.555.666/0001-77", ativo: true },
  { id: "f5", nome: "Resina Polimérica Paulista Ltda", documento: "55.666.777/0001-88", ativo: true },
  { id: "f6", nome: "TiO2 Brasil Pigmentos Especiais", documento: "66.777.888/0001-99", ativo: true },
  { id: "f7", nome: "Logística Expressa Brasil", documento: "77.888.999/0001-00", ativo: true },
  { id: "f8", nome: "Manutenção Industrial Ágil Ltda", documento: "88.999.000/0001-11", ativo: true },
];
export const demoFornecedores = [...demoFornecedoresBase, ...fornecedoresImportados];

export const demoBancos = [
  { id: "b1", nome: "Banco do Brasil", codigo: "001", ativo: true },
  { id: "b2", nome: "Itaú Unibanco", codigo: "341", ativo: true },
  { id: "b3", nome: "Bradesco", codigo: "237", ativo: true },
  { id: "b4", nome: "Caixa Econômica Federal", codigo: "104", ativo: true },
  { id: "b5", nome: "Santander", codigo: "033", ativo: true },
];

// Saldo inicial USADO DIRETO, sem calibração/residual (ver comentário grande
// perto de demoLancamentos abaixo): calibrarContasBancarias (ainda em
// demoDataGenerator.js, só não chamada mais) forçava o saldoInicial pra
// fechar num alvo artificial de Caixa Disponível, o que exigia saldo
// NEGATIVO sempre que o fluxo Realizado ficasse forte demais — problema
// resolvido regenerando os VALORES dos lançamentos na origem (Custos/
// Despesas + pool de Receitas Financeiras) até Caixa Disponível/Liquidez
// caírem na faixa-alvo organicamente, sem precisar de nenhum ajuste de
// saldoInicial. 5 contas líquidas com pesos próximos (em vez de
// concentradas em 1-2 contas) — Composição do Caixa em Tesouraria fica mais
// distribuída (item 2/Etapa 4).
// cb3/cb7/cb8 (semLiquidez="true") ganham 3 campos extras (comando
// DFC-mapeamento item 2a): modalidade, taxaAnual (% ao ano) e dataAplicacao
// (ISO) — só essas contas, contas correntes normais não usam. prazoDias é
// SEMPRE calculado dinamicamente (diffDaysISO(dataAplicacao, hoje) em
// aplicacoesFinanceiras.js), nunca armazenado aqui: evita um campo que
// desatualiza sozinho conforme os dias passam. cb7/cb8 nascem com
// saldoInicial=0 — todo o principal delas entra via lançamento de aporte
// (transferência pc4.07) dentro da janela mai-nov/2026, não por saldo
// pré-existente (diferente de cb3, cujo saldoInicial já vem de antes da
// janela rastreada).
const demoContasBancariasBase = [
  { id: "cb1", bancoId: "b2", empresaId: "e1", apelido: "Conta Movimento", agencia: "1234", numero: "56789-0", saldoInicial: 395000, semLiquidez: "false", ativo: true },
  { id: "cb2", bancoId: "b1", empresaId: "e1", apelido: "Conta Movimento", agencia: "5678", numero: "12345-6", saldoInicial: 342000, semLiquidez: "false", ativo: true },
  // cb3 = CDB DI com liquidez diária (D+0), premissa explícita (liquidezDiaria);
  // também é a conta destino do sweep. LCI (carência), Tesouro Selic (D+1) e
  // tranches CDB (cb9–cb11, prazo) NÃO são D+0.
  { id: "cb3", bancoId: "b2", empresaId: "e1", apelido: "Aplicação CDB", agencia: "1234", numero: "99887-1", saldoInicial: 150000, semLiquidez: "true", ativo: true, modalidade: "CDB", taxaAnual: 12.5, dataAplicacao: "2025-11-01", dataVencimento: "2026-12-15", liquidezDiaria: true },
  { id: "cb4", bancoId: "b3", empresaId: "e1", apelido: "Conta Movimento", agencia: "4321", numero: "34521-9", saldoInicial: 328170, semLiquidez: "false", ativo: true },
  { id: "cb5", bancoId: "b4", empresaId: "e1", apelido: "Conta Movimento", agencia: "9012", numero: "34567-8", saldoInicial: 325000, semLiquidez: "false", ativo: true },
  { id: "cb6", bancoId: "b5", empresaId: "e1", apelido: "Conta Movimento", agencia: "3456", numero: "78901-2", saldoInicial: 323000, semLiquidez: "false", ativo: true },
  { id: "cb7", bancoId: "b1", empresaId: "e1", apelido: "Aplicação LCI", agencia: "5678", numero: "77123-4", saldoInicial: 0, semLiquidez: "true", ativo: true, modalidade: "LCI", taxaAnual: 10.8, dataAplicacao: "2026-06-01", dataVencimento: "2027-06-01" },
  { id: "cb8", bancoId: "b3", empresaId: "e1", apelido: "Aplicação Tesouro Selic", agencia: "4321", numero: "88456-2", saldoInicial: 0, semLiquidez: "true", ativo: true, modalidade: "Tesouro Selic", taxaAnual: 11.9, dataAplicacao: "2024-01-15", dataVencimento: "2026-01-15" },
  // cb9/cb10/cb11 — cenário "aperto de tesouraria" (comando
  // cenario-tesouraria-aperto): varredura de quase todo o saldo líquido
  // (cb1/cb2/cb4/cb5/cb6) pra 3 tranches de CDB, via aporte real
  // (transferência) datado na própria dataAplicacao de cada tranche —
  // saldoInicial=0, todo o principal vem do aporte, mesmo padrão de
  // cb7/cb8. Resultado: Disponível cai pra R$10.000 (mínimo operacional),
  // Aplicações sobe na mesma proporção — nenhum caixa criado/destruído.
  { id: "cb9", bancoId: "b2", empresaId: "e1", apelido: "Aplicação CDB - Tranche 1", agencia: "1234", numero: "55201-3", saldoInicial: 0, semLiquidez: "true", ativo: true, modalidade: "CDB", taxaAnual: 12.5, dataAplicacao: "2026-05-11", dataVencimento: "2027-05-11" },
  { id: "cb10", bancoId: "b1", empresaId: "e1", apelido: "Aplicação CDB - Tranche 2", agencia: "5678", numero: "55202-1", saldoInicial: 0, semLiquidez: "true", ativo: true, modalidade: "CDB", taxaAnual: 12.5, dataAplicacao: "2026-06-11", dataVencimento: "2027-06-11" },
  { id: "cb11", bancoId: "b1", empresaId: "e1", apelido: "Aplicação CDB - Tranche 3", agencia: "5678", numero: "55203-8", saldoInicial: 0, semLiquidez: "true", ativo: true, modalidade: "CDB", taxaAnual: 12.5, dataAplicacao: "2026-07-31", dataVencimento: "2027-07-31" },
];

export const demoProjetos = [
  { id: "p1", empresaId: "e1", nome: "Lançamento Linha Premium", ativo: true },
  { id: "p2", empresaId: "e1", nome: "Expansão Canal Distribuição", ativo: true },
];

// ---- Plano de Contas Gerencial (hierárquico) ----
// tipo: Sintética (agrupadora, não recebe lançamento) | Analítica (recebe lançamento)

export const demoPlanoDeContas = [
  { id: "pc1", codigo: "1", descricao: "RECEITAS", contaPaiId: null, tipo: "Sintética", natureza: "Credora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Fora do DFC", subgrupoDFC: "", entradaSaida: "Entrada", centroCustoObrigatorio: false, aceitaOrcamento: false, ativo: true },
  { id: "pc1.01", codigo: "1.01", descricao: "Receita Operacional", contaPaiId: "pc1", tipo: "Sintética", natureza: "Credora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Fora do DFC", subgrupoDFC: "", entradaSaida: "Entrada", centroCustoObrigatorio: false, aceitaOrcamento: false, ativo: true },
  { id: "pc1.01.01", codigo: "1.01.01", descricao: "Venda de Produtos", contaPaiId: "pc1.01", tipo: "Sintética", natureza: "Credora", classificacaoDRE: "Receita Bruta", classificacaoDFC: "Operacional", subgrupoDFC: "Entradas", entradaSaida: "Entrada", centroCustoObrigatorio: false, aceitaOrcamento: false, ativo: true },
  { id: "pc1.01.01.01", codigo: "1.01.01.01", descricao: "Tintas Imobiliárias", contaPaiId: "pc1.01.01", tipo: "Analítica", natureza: "Credora", classificacaoDRE: "Receita Bruta", classificacaoDFC: "Operacional", subgrupoDFC: "Entradas", entradaSaida: "Entrada", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc1.01.01.02", codigo: "1.01.01.02", descricao: "Tintas Industriais", contaPaiId: "pc1.01.01", tipo: "Analítica", natureza: "Credora", classificacaoDRE: "Receita Bruta", classificacaoDFC: "Operacional", subgrupoDFC: "Entradas", entradaSaida: "Entrada", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc1.01.01.03", codigo: "1.01.01.03", descricao: "Vernizes e Stains", contaPaiId: "pc1.01.01", tipo: "Analítica", natureza: "Credora", classificacaoDRE: "Receita Bruta", classificacaoDFC: "Operacional", subgrupoDFC: "Entradas", entradaSaida: "Entrada", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc1.01.01.04", codigo: "1.01.01.04", descricao: "Impermeabilizantes", contaPaiId: "pc1.01.01", tipo: "Analítica", natureza: "Credora", classificacaoDRE: "Receita Bruta", classificacaoDFC: "Operacional", subgrupoDFC: "Entradas", entradaSaida: "Entrada", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc1.01.01.05", codigo: "1.01.01.05", descricao: "Texturas e Grafiato", contaPaiId: "pc1.01.01", tipo: "Analítica", natureza: "Credora", classificacaoDRE: "Receita Bruta", classificacaoDFC: "Operacional", subgrupoDFC: "Entradas", entradaSaida: "Entrada", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  // pc1.01.03-05: mesmo grupo/DRE de Venda de Produtos/Prestação de Serviços —
  // mantidas como contas distintas (nomes diferentes na planilha real, Leva 3)
  // em vez de mescladas; DRE totaliza por classificacaoDRE, então "Receita
  // Bruta" soma as duas gerações corretamente mesmo com nomes duplicando
  // conceito. Ver relato ao usuário sobre essa escolha.
  { id: "pc1.01.05", codigo: "1.01.05", descricao: "Outras Receitas", contaPaiId: "pc1.01", tipo: "Analítica", natureza: "Credora", classificacaoDRE: "Receita Bruta", classificacaoDFC: "Operacional", subgrupoDFC: "Entradas", entradaSaida: "Entrada", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc1.02", codigo: "1.02", descricao: "Deduções", contaPaiId: "pc1", tipo: "Sintética", natureza: "Devedora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Fora do DFC", subgrupoDFC: "", entradaSaida: "Saída", centroCustoObrigatorio: false, aceitaOrcamento: false, ativo: true },
  { id: "pc1.02.01", codigo: "1.02.01", descricao: "Impostos sobre Vendas", contaPaiId: "pc1.02", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Deduções", classificacaoDFC: "Operacional", subgrupoDFC: "Impostos", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc1.02.02", codigo: "1.02.02", descricao: "COFINS", contaPaiId: "pc1.02", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Deduções", classificacaoDFC: "Operacional", subgrupoDFC: "Impostos", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc1.02.03", codigo: "1.02.03", descricao: "ICMS ST", contaPaiId: "pc1.02", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Deduções", classificacaoDFC: "Operacional", subgrupoDFC: "Impostos", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc1.02.04", codigo: "1.02.04", descricao: "PIS", contaPaiId: "pc1.02", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Deduções", classificacaoDFC: "Operacional", subgrupoDFC: "Impostos", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc1.02.05", codigo: "1.02.05", descricao: "ISS", contaPaiId: "pc1.02", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Deduções", classificacaoDFC: "Operacional", subgrupoDFC: "Impostos", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },

  { id: "pc2", codigo: "2", descricao: "CUSTOS", contaPaiId: null, tipo: "Sintética", natureza: "Devedora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Fora do DFC", subgrupoDFC: "", entradaSaida: "Saída", centroCustoObrigatorio: false, aceitaOrcamento: false, ativo: true },
  { id: "pc2.01", codigo: "2.01", descricao: "Custos Operacionais", contaPaiId: "pc2", tipo: "Sintética", natureza: "Devedora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Fora do DFC", subgrupoDFC: "", entradaSaida: "Saída", centroCustoObrigatorio: false, aceitaOrcamento: false, ativo: true },
  { id: "pc2.01.01", codigo: "2.01.01", descricao: "Matéria-Prima", contaPaiId: "pc2.01", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Custos", classificacaoDFC: "Operacional", subgrupoDFC: "Saídas Diretas", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc2.01.02", codigo: "2.01.02", descricao: "Mercadorias", contaPaiId: "pc2.01", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Custos", classificacaoDFC: "Operacional", subgrupoDFC: "Saídas Diretas", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc2.01.03", codigo: "2.01.03", descricao: "Fretes", contaPaiId: "pc2.01", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Custos", classificacaoDFC: "Operacional", subgrupoDFC: "Saídas Diretas", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  // Reclassificada de Despesas Administrativas/Real Estate e Facilities (era
  // pc3.02.02) — decisão de negócio: energia elétrica reflete consumo da
  // operação, não da sede. Id mantido igual ao original só pra não quebrar
  // o contaGerencialId dos 77 lançamentos que já referenciam essa conta (37
  // Realizado + 40 Previsto) — só codigo/contaPaiId/classificacaoDRE/
  // subgrupoDFC mudaram; nenhum lançamento precisou ser tocado.
  { id: "pc3.02.02", codigo: "2.01.06", descricao: "Energia Elétrica", contaPaiId: "pc2.01", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Custos", classificacaoDFC: "Operacional", subgrupoDFC: "Saídas Diretas", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },

  { id: "pc3", codigo: "3", descricao: "DESPESAS OPERACIONAIS", contaPaiId: null, tipo: "Sintética", natureza: "Devedora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Fora do DFC", subgrupoDFC: "", entradaSaida: "Saída", centroCustoObrigatorio: false, aceitaOrcamento: false, ativo: true },
  { id: "pc3.01", codigo: "3.01", descricao: "Pessoal", contaPaiId: "pc3", tipo: "Sintética", natureza: "Devedora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Fora do DFC", subgrupoDFC: "", entradaSaida: "Saída", centroCustoObrigatorio: false, aceitaOrcamento: false, ativo: true },
  { id: "pc3.01.01", codigo: "3.01.01", descricao: "Salários", contaPaiId: "pc3.01", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas com Pessoal", classificacaoDFC: "Operacional", subgrupoDFC: "Pessoal", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc3.01.02", codigo: "3.01.02", descricao: "Encargos", contaPaiId: "pc3.01", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas com Pessoal", classificacaoDFC: "Operacional", subgrupoDFC: "Impostos de Folha", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc3.01.03", codigo: "3.01.03", descricao: "Benefícios", contaPaiId: "pc3.01", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas com Pessoal", classificacaoDFC: "Operacional", subgrupoDFC: "Benefícios", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc3.01.04", codigo: "3.01.04", descricao: "13º Salário", contaPaiId: "pc3.01", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas com Pessoal", classificacaoDFC: "Operacional", subgrupoDFC: "Pessoal", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc3.01.05", codigo: "3.01.05", descricao: "Férias", contaPaiId: "pc3.01", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas com Pessoal", classificacaoDFC: "Operacional", subgrupoDFC: "Pessoal", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc3.01.06", codigo: "3.01.06", descricao: "INSS", contaPaiId: "pc3.01", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas com Pessoal", classificacaoDFC: "Operacional", subgrupoDFC: "Impostos de Folha", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc3.01.07", codigo: "3.01.07", descricao: "IRRF", contaPaiId: "pc3.01", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas com Pessoal", classificacaoDFC: "Operacional", subgrupoDFC: "Impostos de Folha", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc3.01.08", codigo: "3.01.08", descricao: "Assistência Médica/Odontológica", contaPaiId: "pc3.01", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas com Pessoal", classificacaoDFC: "Operacional", subgrupoDFC: "Benefícios", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc3.01.09", codigo: "3.01.09", descricao: "Seguro de Vida", contaPaiId: "pc3.01", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas com Pessoal", classificacaoDFC: "Operacional", subgrupoDFC: "Benefícios", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc3.02", codigo: "3.02", descricao: "Administrativas", contaPaiId: "pc3", tipo: "Sintética", natureza: "Devedora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Fora do DFC", subgrupoDFC: "", entradaSaida: "Saída", centroCustoObrigatorio: false, aceitaOrcamento: false, ativo: true },
  { id: "pc3.02.01", codigo: "3.02.01", descricao: "Aluguel", contaPaiId: "pc3.02", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas Administrativas", classificacaoDFC: "Operacional", subgrupoDFC: "Real Estate e Facilities", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc3.02.03", codigo: "3.02.03", descricao: "Sistemas e Suporte em TI", contaPaiId: "pc3.02", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas Administrativas", classificacaoDFC: "Operacional", subgrupoDFC: "Outros Operacionais", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc3.02.04", codigo: "3.02.04", descricao: "Condomínio", contaPaiId: "pc3.02", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas Administrativas", classificacaoDFC: "Operacional", subgrupoDFC: "Real Estate e Facilities", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc3.02.05", codigo: "3.02.05", descricao: "Contabilidade", contaPaiId: "pc3.02", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas Administrativas", classificacaoDFC: "Operacional", subgrupoDFC: "Terceiros e Consultorias", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc3.02.06", codigo: "3.02.06", descricao: "Jurídico", contaPaiId: "pc3.02", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas Administrativas", classificacaoDFC: "Operacional", subgrupoDFC: "Terceiros e Consultorias", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc3.02.08", codigo: "3.02.08", descricao: "Telefonia e Internet", contaPaiId: "pc3.02", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas Administrativas", classificacaoDFC: "Operacional", subgrupoDFC: "Real Estate e Facilities", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc3.03", codigo: "3.03", descricao: "Comercial", contaPaiId: "pc3", tipo: "Sintética", natureza: "Devedora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Fora do DFC", subgrupoDFC: "", entradaSaida: "Saída", centroCustoObrigatorio: false, aceitaOrcamento: false, ativo: true },
  { id: "pc3.03.01", codigo: "3.03.01", descricao: "Marketing e Publicidade", contaPaiId: "pc3.03", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas Comerciais", classificacaoDFC: "Operacional", subgrupoDFC: "Marketing e Publicidade", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc3.03.02", codigo: "3.03.02", descricao: "Comissões sobre Vendas", contaPaiId: "pc3.03", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas Comerciais", classificacaoDFC: "Operacional", subgrupoDFC: "Comissões", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc3.03.05", codigo: "3.03.05", descricao: "Despesas de Viagem", contaPaiId: "pc3.03", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas Comerciais", classificacaoDFC: "Operacional", subgrupoDFC: "Viagens", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc3.04", codigo: "3.04", descricao: "Despesas Diversas", contaPaiId: "pc3", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Outras Despesas Operacionais", classificacaoDFC: "Operacional", subgrupoDFC: "Outros Operacionais", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  // --- Pesquisa e Desenvolvimento — CPC 04 (Indústria de Transformação) ---
  // Fase Pesquisa (item 54): SEMPRE despesa — nunca capitaliza. Classificação DRE: "Despesas com P&D", DFC Operacional/P&D.
  { id: "pc3.05", codigo: "3.05", descricao: "Pesquisa e Desenvolvimento (P&D)", contaPaiId: "pc3", tipo: "Sintética", natureza: "Devedora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Fora do DFC", subgrupoDFC: "", entradaSaida: "Saída", centroCustoObrigatorio: false, aceitaOrcamento: false, ativo: true },
  { id: "pc3.05.01", codigo: "3.05.01", descricao: "P&D — Pesquisa de Fórmulas e Compostos", contaPaiId: "pc3.05", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas com P&D", classificacaoDFC: "Operacional", subgrupoDFC: "P&D", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc3.05.02", codigo: "3.05.02", descricao: "P&D — Mão de Obra Pesquisa", contaPaiId: "pc3.05", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas com P&D", classificacaoDFC: "Operacional", subgrupoDFC: "P&D", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc3.05.03", codigo: "3.05.03", descricao: "P&D — Materiais, Reagentes e Protótipos", contaPaiId: "pc3.05", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas com P&D", classificacaoDFC: "Operacional", subgrupoDFC: "P&D", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc3.05.04", codigo: "3.05.04", descricao: "P&D — Serviços Externos / Universidades", contaPaiId: "pc3.05", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas com P&D", classificacaoDFC: "Operacional", subgrupoDFC: "P&D", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },

  { id: "pc4", codigo: "4", descricao: "RESULTADO FINANCEIRO", contaPaiId: null, tipo: "Sintética", natureza: "Devedora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Fora do DFC", subgrupoDFC: "", entradaSaida: "Saída", centroCustoObrigatorio: false, aceitaOrcamento: false, ativo: true },
  { id: "pc4.01", codigo: "4.01", descricao: "Receitas Financeiras", contaPaiId: "pc4", tipo: "Analítica", natureza: "Credora", classificacaoDRE: "Receitas Financeiras", classificacaoDFC: "Investimento", subgrupoDFC: "Aplicações e Resgates", entradaSaida: "Entrada", centroCustoObrigatorio: false, aceitaOrcamento: true, ativo: true },
  { id: "pc4.02", codigo: "4.02", descricao: "Juros", contaPaiId: "pc4", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas Financeiras", classificacaoDFC: "Financiamento", subgrupoDFC: "Despesas Financeiras", entradaSaida: "Saída", centroCustoObrigatorio: false, aceitaOrcamento: true, ativo: true },
  { id: "pc4.03", codigo: "4.03", descricao: "Tarifas Bancárias", contaPaiId: "pc4", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Despesas Financeiras", classificacaoDFC: "Operacional", subgrupoDFC: "Despesas Bancárias", entradaSaida: "Saída", centroCustoObrigatorio: false, aceitaOrcamento: true, ativo: true },
  { id: "pc4.05", codigo: "4.05", descricao: "Captações", contaPaiId: "pc4", tipo: "Analítica", natureza: "Credora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Financiamento", subgrupoDFC: "Captações", entradaSaida: "Entrada", centroCustoObrigatorio: false, aceitaOrcamento: true, ativo: true },
  { id: "pc4.06", codigo: "4.06", descricao: "Recuperação de Créditos", contaPaiId: "pc4", tipo: "Analítica", natureza: "Credora", classificacaoDRE: "Receitas Financeiras", classificacaoDFC: "Operacional", subgrupoDFC: "Entradas", entradaSaida: "Entrada", centroCustoObrigatorio: false, aceitaOrcamento: true, ativo: true },

  { id: "pc5", codigo: "5", descricao: "INVESTIMENTOS", contaPaiId: null, tipo: "Sintética", natureza: "Devedora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Fora do DFC", subgrupoDFC: "", entradaSaida: "Saída", centroCustoObrigatorio: false, aceitaOrcamento: false, ativo: true },
  { id: "pc5.01", codigo: "5.01", descricao: "Máquinas e Equipamentos", contaPaiId: "pc5", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Investimento", subgrupoDFC: "Investimentos", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc5.02", codigo: "5.02", descricao: "Tecnologia", contaPaiId: "pc5", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Investimento", subgrupoDFC: "Investimentos", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc5.03", codigo: "5.03", descricao: "Veículos", contaPaiId: "pc5", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Investimento", subgrupoDFC: "Investimentos", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc5.05", codigo: "5.05", descricao: "Capex - Projetos", contaPaiId: "pc5", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Investimento", subgrupoDFC: "Investimentos", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  // Aporte/Resgate de Aplicações Financeiras — comando DFC-caixa-real: agora
  // que "caixa" do DFC é só o Disponível (contas líquidas), aplicar em CDB/
  // LCI/Tesouro é USO de caixa (Atividades de Investimento, igual Aquisição
  // de Imobilizado), resgatar é FONTE de caixa. Só o lado da transferência
  // que toca uma conta líquida (contaBancariaId semLiquidez != "true") entra
  // aqui — o lado que entra/sai da própria aplicação nunca teve efeito sobre
  // o Disponível, então fica de fora (ver filtrarParaCaixaDisponivel em
  // lancamentos.js). aceitaOrcamento false: aporte/resgate é decisão de
  // tesouraria pontual, não faz sentido orçar como uma despesa recorrente.
  { id: "pc5.06", codigo: "5.06", descricao: "Aplicações e Resgates", contaPaiId: "pc5", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Investimento", subgrupoDFC: "Aplicações e Resgates", entradaSaida: "Saída", centroCustoObrigatorio: false, aceitaOrcamento: false, ativo: true },
  // Fase Desenvolvimento (CPC 04 § 57): capitalizável SOMENTE se todos os 6 critérios do item 57 forem cumpridos.
  // Vai para o Balanço (Ativo Intangível) → Fora do DRE, DFC Investimento.
  { id: "pc5.07", codigo: "5.07", descricao: "Desenvolvimento — Ativos Intangíveis (CPC 04 § 57)", contaPaiId: "pc5", tipo: "Sintética", natureza: "Devedora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Fora do DFC", subgrupoDFC: "", entradaSaida: "Saída", centroCustoObrigatorio: false, aceitaOrcamento: false, ativo: true },
  { id: "pc5.07.01", codigo: "5.07.01", descricao: "Desenvolvimento — Novos Produtos e Fórmulas", contaPaiId: "pc5.07", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Investimento", subgrupoDFC: "Investimentos", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },
  { id: "pc5.07.02", codigo: "5.07.02", descricao: "Desenvolvimento — Software e Sistemas Internos", contaPaiId: "pc5.07", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Investimento", subgrupoDFC: "Investimentos", entradaSaida: "Saída", centroCustoObrigatorio: true, aceitaOrcamento: true, ativo: true },

  // IRPJ e CSLL: a planilha real (Leva 3) traz "IRPJ" e "CSLL" como linhas
  // separadas, mas por decisão do usuário elas são remapeadas para esta
  // mesma conta combinada no momento da importação (ver ETAPA_ORIGEM_CONTA
  // em demoData.js/script de import) — não duas contas novas.
  { id: "pc6", codigo: "6", descricao: "IMPOSTOS SOBRE O LUCRO", contaPaiId: null, tipo: "Sintética", natureza: "Devedora", classificacaoDRE: "Fora do DRE", classificacaoDFC: "Fora do DFC", subgrupoDFC: "", entradaSaida: "Saída", centroCustoObrigatorio: false, aceitaOrcamento: false, ativo: true },
  { id: "pc6.01", codigo: "6.01", descricao: "IRPJ e CSLL", contaPaiId: "pc6", tipo: "Analítica", natureza: "Devedora", classificacaoDRE: "Impostos sobre o Lucro", classificacaoDFC: "Operacional", subgrupoDFC: "Impostos sobre o Lucro", entradaSaida: "Saída", centroCustoObrigatorio: false, aceitaOrcamento: true, ativo: true },
];

// ---- Centros de Custo (hierárquico) ----

export const demoCentrosCusto = [
  { id: "cc1000", codigo: "1000", nome: "Administrativo", centroPaiId: null, empresaId: "e1", responsavel: "Marina Souza", ativo: true },
  { id: "cc1100", codigo: "1100", nome: "Financeiro", centroPaiId: "cc1000", empresaId: "e1", responsavel: "Marina Souza", ativo: true },
  { id: "cc1200", codigo: "1200", nome: "Contabilidade", centroPaiId: "cc1000", empresaId: "e1", responsavel: "Paulo Ribeiro", ativo: true },
  { id: "cc1300", codigo: "1300", nome: "Recursos Humanos", centroPaiId: "cc1000", empresaId: "e1", responsavel: "Camila Duarte", ativo: true },

  { id: "cc2000", codigo: "2000", nome: "Comercial", centroPaiId: null, empresaId: "e1", responsavel: "Rafael Torres", ativo: true },
  { id: "cc2100", codigo: "2100", nome: "Vendas", centroPaiId: "cc2000", empresaId: "e1", responsavel: "Rafael Torres", ativo: true },
  { id: "cc2200", codigo: "2200", nome: "Marketing", centroPaiId: "cc2000", empresaId: "e1", responsavel: "Juliana Prado", ativo: true },

  { id: "cc3000", codigo: "3000", nome: "Operações", centroPaiId: null, empresaId: "e2", responsavel: "Eduardo Nascimento", ativo: true },
  { id: "cc3100", codigo: "3100", nome: "Produção", centroPaiId: "cc3000", empresaId: "e2", responsavel: "Eduardo Nascimento", ativo: true },
  { id: "cc3200", codigo: "3200", nome: "Logística", centroPaiId: "cc3000", empresaId: "e2", responsavel: "Fernanda Lima", ativo: true },
];

// ---- Massa de dados real (Leva 3) — 3.192 lançamentos de teste importados
// da planilha real do usuário (lancamentos_3k_mai_nov.csv), processados pela
// MESMA função de import que a tela "Importar Dados" usa (normalizarLinha/
// marcarDuplicados de financial-engine/importacao.js — ver
// lancamentosImportados.json). Substitui a massa sintética da Bloco B/Etapa
// 1 (gerarMassaSintetica ainda existe em demoDataGenerator.js, só não é mais
// chamada aqui). Datas são FIXAS (maio-novembro/2026, não evergreen) — dado
// real de teste, não sintético relativo a HOJE.
//
// Correção completa de EBITDA (checkpoint pós-Leva 3): os VALORES das 617
// linhas Realizado de Custos/Despesas Operacionais (pc2.*/pc3.*) foram
// REGENERADOS na origem (lancamentosImportados.json), não reescalados por
// fator fixo — técnica de redistribuição por peso aleatório de
// gerarCarteiraAberta (Etapa 1), com o TOTAL-ALVO encontrado por busca
// binária real (gera -> roda calcularDRE de verdade -> ajusta -> repete)
// até a margem EBITDA YTD cair em 10-15% da Receita Bruta Realizada (fechou
// em 12,5%, ficou intocado desde então). Isso tornou o fluxo de caixa
// Realizado fortemente positivo, jogando Caixa Disponível/Liquidez bem
// acima de qualquer faixa razoável — nessa rodada isso tinha sido aceito
// como trade-off (Caixa/Liquidez "sem faixa-alvo").
//
// Comando consolidado, Bloco 1 (decisão do usuário — reabre esse trade-off):
// investigando por que Liquidez não descia mesmo weakening Custos/Despesas,
// achamos a causa real: um pool de Receitas Financeiras Realizado
// (Aplicações Financeiras/pc4.04 + Captações/pc4.05 + Recuperação de
// Créditos/pc4.06) somando R$3,15M — 80% do tamanho da própria Receita
// Bruta, mesmo tipo de valor de teste desproporcional dos Custos originais,
// só que do lado de Entrada, por isso nunca tinha sido tocado (regra era
// "não mexer em Entradas/Receita", mas esse pool não é Receita Bruta/
// Vendas). Regenerado com a MESMA técnica (peso aleatório + busca binária,
// agora contra calcularIndiceLiquidezCaixa/calcularPosicaoConsolidada reais)
// até a Liquidez cair em 1,5x-1,9x — fechou em 1,70x, Caixa Disponível
// R$722.500, sem tocar em Custos/Despesas (EBITDA já estava em 12,5%,
// dentro da faixa, ficou exatamente igual) nem em AP/AR/saldoInicial. Caixa
// Disponível e Liquidez voltam a ter faixa-alvo, agora DERIVADA da
// Liquidez-alvo × AP em aberto. Ver scripts/verificar-massa-sintetica.mjs.
// Regra do dono (AP em dia): a empresa demo paga em dia, então o card "AP
// vencido" deve ficar em R$ 0 — só mostra atraso pontual real. Causa raiz do
// R$ 73.288 vencido: as datas da massa são FIXAS e envelhecem; títulos de Saída
// Previsto/Em aberto passavam do vencimento a cada dia. Correção relativa à
// data de carga (vale nos próximos dias, sem regerar o JSON): título de Saída
// não pago com vencimento < hoje é baixado como Realizado, pago NO vencimento.
// NÃO mexe em: Entradas (inadimplência AR é intencional), transferências,
// e cenário de aperto de tesouraria (IMP-/FOLHA-202608-). Lançamentos
// "Gerado —" de Saída também são baixados: regra do dono (03/12/2026) é AP
// vencido = R$ 0,00 na demo; a proteção do CLAUDE.md vale para recalibração de AR.
const DOCS_APERTO = /^(IMP|FOLHA)-202608-/;
export function baixarAPVencidoDemo(lancamentos, hoje) {
  return lancamentos.map((l) => {
    if (l.tipo !== "Saída" || l.transferencia) return l;
    if (l.situacao !== "Previsto" && l.situacao !== "Em aberto") return l;
    if (l.dataPagamento || !(l.dataVencimento < hoje)) return l;
    if (DOCS_APERTO.test(l.documento || "")) return l;
    return { ...l, situacao: "Realizado", dataPagamento: l.dataVencimento, baixaAutomaticaDemo: true };
  });
}
// Recalibração do aging AR (04/12/2026, decisão do Rodrigo). Mesma causa raiz
// do AP: datas FIXAS envelhecem, e títulos de Entrada a vencer viravam
// "atraso" a cada dia (chegou a 15,5% da carteira). Correção relativa à data
// de carga, só em dataVencimento de Entrada em aberto — não mexe em valor,
// competência, emissão, dataPagamento (Composição do Recebimento intacta),
// Realizados, transferências nem lançamentos "Gerado —". Seleção estável por
// hash do id. Perfil por empresa (sobre a carteira AR aberta):
// - Vencido total ~8,5% (acima da meta de 4% de propósito), em poucos
//   títulos, todos com 1-45 dias de atraso; nada em 46-90 nem +90;
// - Demais vencidos: rolados para hoje+1..14 (seguem na carteira a vencer;
//   saldo projetado em 30 dias não muda, só o dia em que entram). Janela
//   curta (14d) pra não empurrar títulos pra outro ano/forecast.
const AGING_AR_DEMO = { pctVencido: 0.085, diasMaxAtraso: 45 };
function hashId(id) {
  let h = 2166136261;
  for (const c of String(id)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function calibrarAgingARDemo(lancamentos, hoje) {
  const ehARAberto = (l) => l.tipo === "Entrada" && !l.transferencia && !l.dataPagamento
    && (l.situacao === "Previsto" || l.situacao === "Em aberto")
    && !(l.observacao || "").includes("Gerado —");
  const novoVenc = new Map();
  const empresas = [...new Set(lancamentos.filter(ehARAberto).map((l) => l.empresaId))];
  empresas.forEach((empresaId) => {
    const abertos = lancamentos.filter((l) => ehARAberto(l) && l.empresaId === empresaId);
    // Base = carteira já FATURADA (emissão <= hoje), a mesma da tela.
    const total = abertos.filter((l) => !((l.dataEmissao || "") > hoje)).reduce((s, l) => s + l.valor, 0);
    const alvo = total * AGING_AR_DEMO.pctVencido;
    // Prioriza títulos que já estão vencidos na massa original; depois os demais.
    const ordem = [...abertos].sort((a, b) => (Number(b.dataVencimento < hoje) - Number(a.dataVencimento < hoje))
      || (hashId(a.id) - hashId(b.id)) || String(a.id).localeCompare(String(b.id)));
    let soma = 0;
    const escolhidos = new Set();
    for (const l of ordem) {
      if (soma >= alvo * 0.99) break;
      if (soma + l.valor > alvo * 1.01) continue;
      const venc = addDaysISO(hoje, -(1 + (hashId(l.id) % AGING_AR_DEMO.diasMaxAtraso)));
      if (!(venc > l.dataEmissao)) continue;
      novoVenc.set(l.id, venc);
      escolhidos.add(l.id);
      soma += l.valor;
    }
    abertos.forEach((l) => {
      if (escolhidos.has(l.id) || !(l.dataVencimento < hoje)) return;
      novoVenc.set(l.id, addDaysISO(hoje, 1 + (hashId(l.id) % 14)));
    });
  });
  return lancamentos.map((l) => (novoVenc.has(l.id) ? { ...l, dataVencimento: novoVenc.get(l.id), agingRecalibradoDemo: true } : l));
}
export const demoLancamentos = calibrarAgingARDemo(baixarAPVencidoDemo(lancamentosImportadosRaw, todayISO()), todayISO());
export const demoContasBancarias = demoContasBancariasBase;

// Comando consolidado, Bloco 2 (decisão do usuário): removida a geração
// automática de orçamento sintético (gerarOrcamentoAutomatico, ainda em
// demoDataGenerator.js, só não chamada mais). O app agora sobe SEM nenhum
// item de orçamento pré-carregado — orçamento passa a vir exclusivamente
// da planilha real, importada pela tela "Importar Orçamento". Evita que a
// checagem de duplicata (marcarDuplicadosOrcamento, que não considera
// empresa — só conta+ano+mês) rejeite a importação real por colidir com o
// orçamento sintético pré-existente (792 itens cobrindo os 12 meses de
// toda conta orçável — quase qualquer linha real de um orçamento de
// verdade ia bater "duplicada" contra algum desses).
// Etapa 1B (2026-11-06): orçamento sintético coerente com o Realizado (±10-15%),
// gerado por scripts/regenerar-1a.mjs em src/data/orcamentoItensGerados.json.
export const demoOrcamentoItens = orcamentoItensGerados;

// ─────────────────────────────────────────────────────────────────────────
// Cartões de crédito corporativos (comando cartao-corporativo, 13/11/2026)
//
// Dado fictício, pedido pelo usuário para validar a tela antes da
// importação real. Fica em coleção PRÓPRIA (demoDespesasCartao), fora de
// `lancamentos`, por decisão explícita de manter o módulo isolado: compra
// de cartão não sai do caixa na data da compra, e injetá-la no motor de
// lançamentos distorceria DPO, projeção de fluxo e liquidez sem ninguém
// ter pedido.
//
// As datas são geradas a partir da data CORRENTE do sistema, não fixas —
// o módulo nasce imune à regressão de datas fixas que afeta a massa antiga
// (ver "Prioridade atual" no CLAUDE.md).
// ─────────────────────────────────────────────────────────────────────────

export const demoCartoes = [
  { id: "cart1", bancoId: "b2", empresaId: "e1", apelido: "Visa Corporativo",        final: "4162", titular: "Fernanda Almeida", limite: 120000, diaFechamento: 20, diaVencimento: 28, ativo: true },
  { id: "cart2", bancoId: "b1", empresaId: "e1", apelido: "Mastercard Comercial",   final: "7734", titular: "Ricardo Nunes",    limite:  80000, diaFechamento: 25, diaVencimento:  5, ativo: true },
  { id: "cart3", bancoId: "b3", empresaId: "e1", apelido: "Visa Infinite Diretoria",final: "9021", titular: "André Monteiro",   limite: 150000, diaFechamento: 15, diaVencimento: 22, ativo: true },
  { id: "cart4", bancoId: "b5", empresaId: "e1", apelido: "Mastercard Operações",   final: "5508", titular: "Bruno Fonseca",    limite:  60000, diaFechamento: 10, diaVencimento: 18, ativo: true },
];

function gerarDespesasCartao() {
  const hoje = new Date();
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  // Perfil de gasto por cartão: quais centros de custo ele costuma usar e
  // que tipo de despesa aparece. Mantém o dado plausível em vez de aleatório.
  const perfis = {
    cart1: { ccs: ["cc1100", "cc1200", "cc1300"], descr: ["Assinatura ERP financeiro", "Material de escritório", "Treinamento equipe financeira", "Taxa cartório", "Certificado digital A3"] },
    cart2: { ccs: ["cc2100", "cc2200"], descr: ["Anúncios online tintas", "Feira Construção & Revestimento — estande", "Brindes para distribuidores", "Viagem comercial clientes", "Hospedagem equipe vendas"] },
    cart3: { ccs: ["cc1000", "cc2000", "cc3000"], descr: ["Passagem aérea diretoria", "Hotel — reunião conselho", "Consultoria estratégica avulsa", "Almoço de negócios", "Assinatura de pesquisa setorial tintas"] },
    cart4: { ccs: ["cc3100", "cc3200"], descr: ["Combustível frota entrega", "Peça de reposição dosadora", "EPI — reposição linha produção", "Manutenção misturador industrial", "Frete expresso matéria-prima"] },
  };

  // Semente fixa: a base demo precisa ser reproduzível entre recargas.
  let semente = 20261113;
  const rnd = () => { semente = (semente * 1103515245 + 12345) % 2147483648; return semente / 2147483648; };

  const out = [];
  let seq = 0;
  for (const cartao of demoCartoes) {
    const perfil = perfis[cartao.id];
    // 75 dias para trás cobre ciclo corrente + fatura fechada em aberto +
    // ao menos uma fatura já paga, que é o que dá sentido ao "em aberto".
    for (let diasAtras = 75; diasAtras >= 0; diasAtras--) {
      const d = new Date(hoje);
      d.setDate(d.getDate() - diasAtras);
      const dow = d.getDay();
      if (dow === 0 || dow === 6) continue;          // compra corporativa em dia útil
      if (rnd() > 0.45) continue;                     // nem todo dia tem compra

      const data = iso(d);
      const cc = perfil.ccs[Math.floor(rnd() * perfil.ccs.length)];
      const descricao = perfil.descr[Math.floor(rnd() * perfil.descr.length)];
      // Valor proporcional ao limite, para o utilizado ficar em faixa sadia
      // (45%-70% do limite) em vez de estourar ou ficar irrisório.
      const base = cartao.limite / 170;
      const valor = Math.round((base * (0.35 + rnd() * 1.5)) * 100) / 100;

      out.push({
        id: `dc${++seq}`,
        cartaoId: cartao.id,
        empresaId: cartao.empresaId,
        data,
        descricao,
        valor,
        centroCustoId: cc,
        // faturaPaga é resolvido abaixo, por ciclo
      });
    }
  }
  return out;
}

// Uma fatura está paga quando o VENCIMENTO dela já passou. Marcar por
// "as N mais antigas" produzia fatura fechada vencida há duas semanas e
// ainda em aberto — cenário implausível, e fazia "próximo vencimento"
// apontar para o passado.
// Em aberto fica, portanto: o ciclo corrente + a fatura já fechada cujo
// vencimento ainda não chegou. Quais cartões têm as duas coisas depende do
// dia de fechamento de cada um, o que exercita os dois caminhos do cálculo.
function marcarFaturasPagas(despesas) {
  const hojeISO = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })();

  for (const d of despesas) {
    const c = demoCartoes.find((x) => x.id === d.cartaoId);
    const dt = new Date(d.data + "T00:00:00");
    let ano = dt.getFullYear(), mes = dt.getMonth();
    if (dt.getDate() > c.diaFechamento) { mes += 1; if (mes > 11) { mes = 0; ano += 1; } }
    d.ciclo = `${ano}-${String(mes + 1).padStart(2, "0")}`;

    // vencimento do ciclo: se o dia de vencimento é <= o de fechamento,
    // ele cai no mês seguinte ao do ciclo
    let va = ano, vm = mes;
    if (c.diaVencimento <= c.diaFechamento) { vm += 1; if (vm > 11) { vm = 0; va += 1; } }
    const ultimo = new Date(va, vm + 1, 0).getDate();
    const venc = `${va}-${String(vm + 1).padStart(2, "0")}-${String(Math.min(c.diaVencimento, ultimo)).padStart(2, "0")}`;

    if (venc < hojeISO) d.faturaPaga = true;
  }
  return despesas;
}

// Ajusta as despesas EM ABERTO de cada cartão para a utilização cair numa
// faixa sadia (45%-68% do limite), variando por cartão. Sem isso o valor
// depende de quantos dias úteis caíram no ciclo, e a tela nasce ora com 12%
// ora estourando o limite.
function calibrarUtilizacao(despesas) {
  let semente = 777;
  const rnd = () => { semente = (semente * 1103515245 + 12345) % 2147483648; return semente / 2147483648; };
  for (const c of demoCartoes) {
    const abertas = despesas.filter((d) => d.cartaoId === c.id && !d.faturaPaga);
    const soma = abertas.reduce((s, d) => s + d.valor, 0);
    if (soma <= 0) continue;
    const alvo = c.limite * (0.45 + rnd() * 0.23);
    const fator = alvo / soma;
    for (const d of abertas) d.valor = Math.round(d.valor * fator * 100) / 100;
  }
  return despesas;
}

export const demoDespesasCartao = calibrarUtilizacao(marcarFaturasPagas(gerarDespesasCartao()));
