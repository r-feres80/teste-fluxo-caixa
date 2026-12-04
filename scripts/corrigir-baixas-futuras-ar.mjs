// Corrige recebimentos AR "Realizado" com dataPagamento no FUTURO (dado
// inconsistente: baixa que ainda não aconteceu). Decisão do Rodrigo em
// 04/12/2026. Lê o estado ATUAL de lancamentosImportados.json (nunca
// regenera do zero) e altera só dataPagamento desses títulos.
// Regra (CLAUDE.md, Composição do Recebimento): mix modulado por título —
// ~67% Em dia (baixa = vencimento), ~13% Atrasado (+1..+5 dias), resto
// Antecipado (-1..-5 dias). Vencimento futuro → Antecipado entre os últimos
// dias úteis. Baixa sempre em dia útil, >= emissão e < hoje. Protege
// "Gerado —" e transferências. Rodar verificar-massa-sintetica antes/depois.
import fs from "node:fs";

const PATH = new URL("../src/data/lancamentosImportados.json", import.meta.url);
const data = JSON.parse(fs.readFileSync(PATH, "utf8"));
const hoje = new Date().toISOString().slice(0, 10);
const add = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dow = (iso) => new Date(iso + "T00:00:00Z").getUTCDay();
const diaUtilAnterior = (iso) => { let d = iso; while (dow(d) === 0 || dow(d) === 6) d = add(d, -1); return d; };
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const limite = diaUtilAnterior(add(hoje, -1));

const alvo = data.filter((l) => l.tipo === "Entrada" && !l.transferencia && l.situacao === "Realizado"
  && l.dataPagamento && l.dataPagamento > hoje && !(l.observacao || "").includes("Gerado —"));
const log = [];
alvo.forEach((l) => {
  const h = hash(l.id);
  let pag;
  if (l.dataVencimento <= limite) {
    const r = h % 100;
    const off = r < 67 ? 0 : r < 80 ? 1 + (h % 5) : -(1 + (h % 5));
    pag = add(l.dataVencimento, off);
  } else {
    pag = add(limite, -(h % 5)); // antecipado: últimos dias úteis antes de hoje
  }
  if (pag > limite) pag = limite;
  pag = diaUtilAnterior(pag);
  if (pag < l.dataEmissao) pag = l.dataEmissao;
  log.push([l.id, l.documento, l.dataVencimento, l.dataPagamento, pag, l.valor]);
  l.dataPagamento = pag;
});
fs.writeFileSync(PATH, JSON.stringify(data, null, 2) + "\n");
console.log(`Corrigidos ${log.length} títulos, R$ ${log.reduce((s, x) => s + x[5], 0)}`);
log.forEach((x) => console.log(x.join(" | ")));
