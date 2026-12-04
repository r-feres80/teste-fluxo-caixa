// Rebalanceia o atraso dos recebimentos AR Realizados para a faixa do
// CLAUDE.md (Em dia 65-70%, Atrasado 10-15%, Antecipado o restante) e cria
// atraso que cruza o fim de mês (título vencido no fim do mês e pago nos
// primeiros dias úteis do mês seguinte), para a foto de fim de mês da
// Evolução de Inadimplência não ficar em 0% (decisão do Rodrigo, 04/12/2026).
// Lê o estado ATUAL de lancamentosImportados.json e altera só dataPagamento.
// Protegidos: janela visível de 30 dias da Composição do Recebimento (baixa
// atual OU nova dentro dela nunca muda), "Gerado —", transferências e contas
// fora da Receita Operacional (pc1.01). Rodar verificar-massa-sintetica antes/depois.
import fs from "node:fs";

const PATH = new URL("../src/data/lancamentosImportados.json", import.meta.url);
const data = JSON.parse(fs.readFileSync(PATH, "utf8"));
const hoje = new Date().toISOString().slice(0, 10);
const add = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dow = (iso) => new Date(iso + "T00:00:00Z").getUTCDay();
const util = (iso, passo) => { let d = iso; while (dow(d) === 0 || dow(d) === 6) d = add(d, passo); return d; };
const diff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const JANELA = add(hoje, -29);
const ALVO = { atrasado: 0.125, emDia: 0.675 }; // antecipado = resto (~20%)
const PCT_FIM_DE_MES = 0.03; // vencido na foto de fim de mês, sobre a carteira daquele dia
const classe = (l) => { const x = diff(l.dataVencimento, l.dataPagamento); return x > 0 ? "atrasado" : x < 0 ? "antecipado" : "emDia"; };
const fimDoMes = (iso) => { const d = new Date(iso.slice(0, 7) + "-01T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0); return d.toISOString().slice(0, 10); };

const relatorio = [];
for (const empresaId of [...new Set(data.map((l) => l.empresaId))]) {
  const realizados = data.filter((l) => l.empresaId === empresaId && l.tipo === "Entrada" && !l.transferencia
    && l.situacao === "Realizado" && l.dataPagamento && l.dataPagamento <= hoje);
  if (!realizados.length) continue;
  const T = realizados.reduce((s, l) => s + l.valor, 0);
  const elegivel = (l) => l.dataPagamento < JANELA && (l.contaGerencialId || "").startsWith("pc1.01")
    && !(l.observacao || "").includes("Gerado —") && l.dataVencimento < JANELA;
  const pool = realizados.filter(elegivel);
  const fixo = { atrasado: 0, emDia: 0, antecipado: 0 };
  realizados.filter((l) => !elegivel(l)).forEach((l) => { fixo[classe(l)] += l.valor; });
  const alvoPool = { atrasado: T * ALVO.atrasado - fixo.atrasado, emDia: T * ALVO.emDia - fixo.emDia };

  // Carteira aproximada em cada fim de mês (para dosar o atraso que cruza o mês).
  const carteiraEm = (ref) => data.filter((l) => l.empresaId === empresaId && l.tipo === "Entrada" && !l.transferencia
    && l.situacao !== "Cancelado" && (l.dataEmissao || l.dataVencimento) <= ref && !(l.dataPagamento && l.dataPagamento <= ref)
    && !(l.situacao === "Realizado" && !l.dataPagamento)).reduce((s, l) => s + l.valor, 0);

  const novo = new Map();
  let somaAtr = 0;
  // 1) Atraso que cruza o fim de mês: vencimento nos últimos 6 dias do mês.
  const porMes = {};
  pool.forEach((l) => { const fm = fimDoMes(l.dataVencimento); if (diff(l.dataVencimento, fm) <= 5) (porMes[fm] ||= []).push(l); });
  Object.keys(porMes).sort().forEach((fm) => {
    const orcamento = carteiraEm(fm) * PCT_FIM_DE_MES * (0.8 + (hash(fm) % 40) / 100); // modulado por mês
    let soma = 0;
    porMes[fm].sort((a, b) => hash(a.id) - hash(b.id)).forEach((l) => {
      if (soma >= orcamento || somaAtr + l.valor > alvoPool.atrasado) return;
      const pag = util(add(fm, 1 + (hash(l.id) % 4)), 1);
      if (pag >= JANELA || diff(l.dataVencimento, pag) > 10) return;
      novo.set(l.id, pag); soma += l.valor; somaAtr += l.valor;
    });
  });
  // 2) Demais: completa atrasado (+1..+10), depois em dia, resto antecipado (-1..-5).
  let somaDia = 0;
  pool.filter((l) => !novo.has(l.id)).sort((a, b) => hash(a.id + "b") - hash(b.id + "b")).forEach((l) => {
    const h = hash(l.id);
    let pag;
    if (somaAtr < alvoPool.atrasado) { pag = util(add(l.dataVencimento, 1 + (h % 10)), 1); if (pag < JANELA && pag > l.dataVencimento) { somaAtr += l.valor; novo.set(l.id, pag); return; } }
    if (somaDia < alvoPool.emDia) { somaDia += l.valor; novo.set(l.id, l.dataVencimento); return; }
    pag = util(add(l.dataVencimento, -(1 + (h % 5))), -1);
    if (pag < l.dataEmissao) pag = l.dataVencimento;
    novo.set(l.id, pag);
  });
  let mudou = 0;
  data.forEach((l) => { if (novo.has(l.id) && novo.get(l.id) !== l.dataPagamento) { l.dataPagamento = novo.get(l.id); mudou++; } });
  const comp = { atrasado: 0, emDia: 0, antecipado: 0 };
  realizados.forEach((l) => { comp[classe(l)] += l.valor; });
  relatorio.push(`${empresaId}: ${mudou} baixas alteradas de ${pool.length} elegíveis · Em dia ${(comp.emDia / T * 100).toFixed(1)}% · Atrasado ${(comp.atrasado / T * 100).toFixed(1)}% · Antecipado ${(comp.antecipado / T * 100).toFixed(1)}%`);
}
fs.writeFileSync(PATH, JSON.stringify(data, null, 2) + "\n");
relatorio.forEach((r) => console.log(r));
