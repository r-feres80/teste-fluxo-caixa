import React, { useState, useMemo } from "react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid } from "recharts";
import {
  BRAND, SEMANTIC, EIXO, GRID, ANIM, RAIO_BARRA, tooltipProps, gradienteBarraStops,
} from "../utils/chartTheme.js";
import { Panel, Field, inputCls, InfoNote } from "../components/ui/Primitives.jsx";
import { fmtBRL, fmtBRLShort } from "../utils/formatUtils.js";
import { mesesDoPeriodo, getDataAtualSistema } from "../utils/dateUtils.js";
import { calcularDRE } from "../financial-engine/dre.js";
import { excluirTransferencias } from "../financial-engine/lancamentos.js";
import { calcularPosicaoConsolidada } from "../financial-engine/tesouraria.js";
import { buildFluxoCaixaDiario, menorPontoDaSerie } from "../financial-engine/fluxoCaixa.js";
import { aplicarPremissasDRE, aplicarPremissasCaixa, PREMISSAS_BASE } from "../financial-engine/cenarios.js";
import { calcularCarteiraEAging } from "../financial-engine/aging.js";

const SLIDER = ({ label, value, onChange }) => (
  <Field label={label}><input type="number" value={value} onChange={(e) => onChange(Number(e.target.value) || 0)} className={inputCls} /></Field>
);

// P13 — Tabela de sensibilidade: cruza variações de receita × custos+despesas
// Cada célula mostra EBITDA e Caixa 90d para aquela combinação
const STEPS_RECEITA = [-20, -10, 0, +10, +20]; // colunas
const STEPS_CUSTOS  = [-20, -10, 0, +10, +20]; // linhas (mesmo delta aplicado a custos e despesas)

function corCelula(valor, base) {
  if (base === 0) return "text-slate-400";
  const delta = valor - base;
  if (delta > 0) return "text-emerald-400";
  if (delta < 0) return "text-rose-400";
  return "text-slate-300";
}

function TabelaSensibilidade({ forecastDRE, caixaFim, menorBase, recebiveisAbertos, pagaveisAbertos }) {
  const [metrica, setMetrica] = useState("ebitda"); // "ebitda" | "caixa"

  const baseEbitda = forecastDRE.ebitda;
  const baseCaixa = caixaFim;

  const celulas = useMemo(() => {
    return STEPS_CUSTOS.map((custosPct) =>
      STEPS_RECEITA.map((receitaPct) => {
        const dre = aplicarPremissasDRE(forecastDRE, { receitaPct, custosPct, despesasPct: custosPct, percNaoRecebimento: 0, percAtrasoPagamento: 0 });
        const caixa = aplicarPremissasCaixa(
          { caixaProjetadoBase: caixaFim, menorProjetadoBase: menorBase, recebiveisEmAberto: recebiveisAbertos, pagaveisEmAberto: pagaveisAbertos },
          { percNaoRecebimento: custosPct > 0 ? custosPct / 2 : 0, percAtrasoPagamento: 0 }
        );
        return { ebitda: dre.ebitda, caixa: caixa.caixaProjetado };
      })
    );
  }, [forecastDRE, caixaFim, menorBase, recebiveisAbertos, pagaveisAbertos]);

  const valor = (linha, col) => metrica === "ebitda" ? celulas[linha][col].ebitda : celulas[linha][col].caixa;
  const base = metrica === "ebitda" ? baseEbitda : baseCaixa;

  return (
    <Panel title="Tabela de Sensibilidade">
      <div className="flex gap-3 mb-3">
        <span className="text-xs text-slate-400">Métrica:</span>
        {[{ id: "ebitda", label: "EBITDA" }, { id: "caixa", label: "Caixa 90d" }].map((m) => (
          <button
            key={m.id}
            onClick={() => setMetrica(m.id)}
            className={`text-xs px-2 py-0.5 rounded border transition-colors ${metrica === m.id ? "bg-indigo-600 border-indigo-500 text-white" : "border-slate-600 text-slate-400 hover:border-slate-400"}`}
          >
            {m.label}
          </button>
        ))}
        <span className="ml-auto text-xs text-slate-500">Linhas: Δ Custos+Despesas | Colunas: Δ Receita</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr>
              <th className="text-left text-slate-500 font-normal px-2 py-1 border-b border-slate-700">Custos / Receita</th>
              {STEPS_RECEITA.map((r) => (
                <th key={r} className="text-center text-slate-400 font-medium px-3 py-1 border-b border-slate-700">
                  {r >= 0 ? `+${r}%` : `${r}%`}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {STEPS_CUSTOS.map((c, li) => (
              <tr key={c} className={li % 2 === 0 ? "bg-white/[0.02]" : ""}>
                <td className="text-slate-400 font-medium px-2 py-1.5 border-r border-slate-700/50">
                  {c >= 0 ? `+${c}%` : `${c}%`}
                </td>
                {STEPS_RECEITA.map((_, ci) => {
                  const v = valor(li, ci);
                  const isBase = c === 0 && STEPS_RECEITA[ci] === 0;
                  return (
                    <td
                      key={ci}
                      className={`text-center px-3 py-1.5 font-mono tabular-nums ${corCelula(v, base)} ${isBase ? "ring-1 ring-inset ring-indigo-500/60 rounded bg-indigo-900/20" : ""}`}
                    >
                      {fmtBRLShort(v)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500 mt-2">
        🟢 acima da base · 🔴 abaixo · célula destacada = cenário Base (Forecast). Δ Custos aplica o mesmo delta a Custos e Despesas.
      </p>
    </Panel>
  );
}

export default function CenariosPage({ data }) {
  const { entidades, filtros } = data;
  const meses = mesesDoPeriodo(filtros);

  // P13 — dataReferencia vem sempre do sistema (não do filtro editável pelo usuário)
  const dataReferencia = getDataAtualSistema();

  const [otimista, setOtimista] = useState({ receitaPct: 0, custosPct: 0, despesasPct: 0, percNaoRecebimento: 0, percAtrasoPagamento: 0 });
  const [pessimista, setPessimista] = useState({ receitaPct: 0, custosPct: 0, despesasPct: 0, percNaoRecebimento: 0, percAtrasoPagamento: 0 });

  const lancamentosPeriodo = useMemo(() => excluirTransferencias(entidades.lancamentos).filter((l) => {
    if (filtros.empresaId !== "TODAS" && l.empresaId !== filtros.empresaId) return false;
    const [ano, mes] = l.competencia.split("-").map(Number);
    return ano === filtros.anoRef && meses.includes(mes - 1);
  }), [entidades.lancamentos, filtros.empresaId, filtros.anoRef, meses]);

  const forecastDRE = useMemo(() => calcularDRE(lancamentosPeriodo.filter((l) => l.situacao !== "Cancelado"), entidades.planoDeContas), [lancamentosPeriodo, entidades.planoDeContas]);

  const contasFiltradas = entidades.contasBancarias.filter((c) => c.ativo && (filtros.empresaId === "TODAS" || c.empresaId === filtros.empresaId));

  // P13 — usa dataReferencia do sistema e posicao.disponivel (líquido, sem aplicações)
  const posicao = useMemo(() => calcularPosicaoConsolidada(contasFiltradas, entidades.lancamentos, dataReferencia), [contasFiltradas, entidades.lancamentos, dataReferencia]);
  const serie = useMemo(() => buildFluxoCaixaDiario({ lancamentos: entidades.lancamentos.filter((l) => filtros.empresaId === "TODAS" || l.empresaId === filtros.empresaId), saldoInicialConsolidado: posicao.disponivel, dataReferencia, diasHorizonte: 90 }), [entidades.lancamentos, filtros.empresaId, posicao.disponivel, dataReferencia]);
  const menor = useMemo(() => menorPontoDaSerie(serie), [serie]);
  const caixaFim = serie[serie.length - 1]?.saldo ?? posicao.disponivel;

  const recebiveisAbertos = useMemo(() => calcularCarteiraEAging(entidades.lancamentos.filter((l) => l.tipo === "Entrada" && !l.transferencia), dataReferencia).totalCarteira, [entidades.lancamentos, dataReferencia]);
  const pagaveisAbertos = useMemo(() => calcularCarteiraEAging(entidades.lancamentos.filter((l) => l.tipo === "Saída" && !l.transferencia), dataReferencia).totalCarteira, [entidades.lancamentos, dataReferencia]);

  const dreOtimista = aplicarPremissasDRE(forecastDRE, otimista);
  const drePessimista = aplicarPremissasDRE(forecastDRE, pessimista);
  const caixaOtimista = aplicarPremissasCaixa({ caixaProjetadoBase: caixaFim, menorProjetadoBase: menor.saldo, recebiveisEmAberto: recebiveisAbertos, pagaveisEmAberto: pagaveisAbertos }, otimista);
  const caixaPessimista = aplicarPremissasCaixa({ caixaProjetadoBase: caixaFim, menorProjetadoBase: menor.saldo, recebiveisEmAberto: recebiveisAbertos, pagaveisEmAberto: pagaveisAbertos }, pessimista);

  const chartEbitda = [
    { cenario: "Pessimista", EBITDA: drePessimista.ebitda, Resultado: drePessimista.resultadoGerencial },
    { cenario: "Base (Forecast)", EBITDA: forecastDRE.ebitda, Resultado: forecastDRE.resultadoGerencial },
    { cenario: "Otimista", EBITDA: dreOtimista.ebitda, Resultado: dreOtimista.resultadoGerencial },
  ];
  const chartCaixa = [
    { cenario: "Pessimista", "Caixa (90d)": caixaPessimista.caixaProjetado, "Menor Ponto": caixaPessimista.menorProjetado },
    { cenario: "Base", "Caixa (90d)": caixaFim, "Menor Ponto": menor.saldo },
    { cenario: "Otimista", "Caixa (90d)": caixaOtimista.caixaProjetado, "Menor Ponto": caixaOtimista.menorProjetado },
  ];

  return (
    <div className="flex flex-col gap-6">
      <InfoNote>Cenários usam só as premissas que você define abaixo — com tudo em 0%, Otimista e Pessimista ficam idênticos ao Base (Forecast).</InfoNote>

      <div className="grid grid-cols-2 gap-4">
        <Panel title="Premissas — Cenário Otimista">
          <div className="grid grid-cols-2 gap-3">
            <SLIDER label="Receita (%)" value={otimista.receitaPct} onChange={(v) => setOtimista({ ...otimista, receitaPct: v })} />
            <SLIDER label="Custos (%)" value={otimista.custosPct} onChange={(v) => setOtimista({ ...otimista, custosPct: v })} />
            <SLIDER label="Despesas (%)" value={otimista.despesasPct} onChange={(v) => setOtimista({ ...otimista, despesasPct: v })} />
            <SLIDER label="% Pagamentos adiados (melhora caixa)" value={otimista.percAtrasoPagamento} onChange={(v) => setOtimista({ ...otimista, percAtrasoPagamento: v })} />
          </div>
        </Panel>
        <Panel title="Premissas — Cenário Pessimista">
          <div className="grid grid-cols-2 gap-3">
            <SLIDER label="Receita (%)" value={pessimista.receitaPct} onChange={(v) => setPessimista({ ...pessimista, receitaPct: v })} />
            <SLIDER label="Custos (%)" value={pessimista.custosPct} onChange={(v) => setPessimista({ ...pessimista, custosPct: v })} />
            <SLIDER label="Despesas (%)" value={pessimista.despesasPct} onChange={(v) => setPessimista({ ...pessimista, despesasPct: v })} />
            <SLIDER label="% Recebimentos não confirmados" value={pessimista.percNaoRecebimento} onChange={(v) => setPessimista({ ...pessimista, percNaoRecebimento: v })} />
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Panel title="Impacto sobre EBITDA e Resultado">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={chartEbitda}>
              <defs>
                <linearGradient id="cenEbitda" x1="0" y1="0" x2="0" y2="1">{gradienteBarraStops(BRAND.roxo).map((s) => <stop key={s.offset} {...s} />)}</linearGradient>
                <linearGradient id="cenResultado" x1="0" y1="0" x2="0" y2="1">{gradienteBarraStops(SEMANTIC.verde).map((s) => <stop key={s.offset} {...s} />)}</linearGradient>
              </defs>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="cenario" {...EIXO} />
              <YAxis {...EIXO} tickFormatter={fmtBRLShort} />
              <Tooltip {...tooltipProps()} formatter={(v) => fmtBRL(v)} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="EBITDA" fill="url(#cenEbitda)" radius={RAIO_BARRA} {...ANIM} />
              <Bar dataKey="Resultado" fill="url(#cenResultado)" radius={RAIO_BARRA} {...ANIM} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
        <Panel title="Impacto sobre o Caixa (90 dias)">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={chartCaixa}>
              <defs>
                <linearGradient id="cenMenor" x1="0" y1="0" x2="0" y2="1">{gradienteBarraStops(SEMANTIC.laranja).map((s) => <stop key={s.offset} {...s} />)}</linearGradient>
                <linearGradient id="cenCaixa" x1="0" y1="0" x2="0" y2="1">{gradienteBarraStops(BRAND.ciano).map((s) => <stop key={s.offset} {...s} />)}</linearGradient>
              </defs>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="cenario" {...EIXO} />
              <YAxis {...EIXO} tickFormatter={fmtBRLShort} />
              <Tooltip {...tooltipProps()} formatter={(v) => fmtBRL(v)} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Menor Ponto" fill="url(#cenMenor)" radius={RAIO_BARRA} {...ANIM} />
              <Bar dataKey="Caixa (90d)" fill="url(#cenCaixa)" radius={RAIO_BARRA} {...ANIM} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
      </div>

      {/* P13 — Tabela de sensibilidade */}
      <TabelaSensibilidade
        forecastDRE={forecastDRE}
        caixaFim={caixaFim}
        menorBase={menor.saldo}
        recebiveisAbertos={recebiveisAbertos}
        pagaveisAbertos={pagaveisAbertos}
      />
    </div>
  );
}
