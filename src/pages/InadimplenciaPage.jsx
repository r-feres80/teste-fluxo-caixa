import React, { useMemo, useState } from "react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, LineChart, Line, CartesianGrid, Legend, LabelList, ReferenceLine } from "recharts";
import { Panel, KPI, Gauge, InfoNote, selectCls, DateInputBR } from "../components/ui/Primitives.jsx";
import { fmtBRL, fmtBRLShort, fmtData } from "../utils/formatUtils.js";
import {
  calcularCarteiraEAging, calcularConcentracaoPorParceiro, calcularEvolucaoInadimplenciaCarteira, calcularPDD,
  calcularDSOMensal, FAIXAS_AGING_RECEBIDOS, calcularAgingVencidosRecebidos, calcularAging3Faixas,
} from "../financial-engine/aging.js";
import { diffDaysISO, getDataAtualSistema, addDaysISO, endOfMonthISO } from "../utils/dateUtils.js";
import { PDD_FAIXAS_PADRAO, MESES } from "../config/appConfig.js";
import {
  BRAND, SEMANTIC, EIXO, GRID, ANIM, RAIO_BARRA,
  tooltipProps, linhaProps, gradienteBarraStops,
} from "../utils/chartTheme.js";

// Inadimplência é módulo de FATO (mesma base de Contas a Receber): aging e
// vencimentos sempre a partir de "hoje" real — ver getDataAtualSistema.
const fmtPct1 = (v) => `${(v ?? 0).toFixed(1).replace(".", ",")}%`;

// Régua de atraso desta tela (leitura executiva até 90 dias): 46-60 e 61-90
// aparecem na escala mesmo vazias; +90 só entra no gráfico se tiver saldo.
const REGUA_INAD = [
  { key: "r1a15", label: "1-15", max: 15 },
  { key: "r16a30", label: "16-30", max: 30 },
  { key: "r31a45", label: "31-45", max: 45 },
  { key: "r46a60", label: "46-60", max: 60 },
  { key: "r61a90", label: "61-90", max: 90 },
  { key: "r90mais", label: "+90", max: Infinity },
];
const faixaRegua = (dias) => REGUA_INAD.find((f) => dias <= f.max) ?? REGUA_INAD[REGUA_INAD.length - 1];
const LEGENDA_PROPS = { wrapperStyle: { fontSize: 11 }, iconSize: 10 };
const rotuloValorBarra = (v) => (v > 0 ? fmtBRLShort(v) : "");
// DSO de gestão = carteira ÷ faturamento do mês × dias do mês. Com menos de
// 15 dias úteis no mês corrente, usa o último mês fechado (curadoria
// 04/12/2026) — ver calcularDSOMensal. Nada de janela rolling de 90 dias.
const MIN_DIAS_UTEIS_DSO = 15;

export default function InadimplenciaPage({ data }) {
  const { entidades, filtros, parametros } = data;
  const hoje = getDataAtualSistema();

  // Só títulos FATURADOS até a data-base (emissão <= hoje): título com
  // emissão futura é receita prevista, não é carteira a cobrar — entraria no
  // denominador e diluiria % vencido e DSO (revisão CFO, 04/12/2026).
  const lancamentosAR = useMemo(() => entidades.lancamentos.filter((l) =>
    l.tipo === "Entrada" && !l.transferencia && (filtros.empresaId === "TODAS" || l.empresaId === filtros.empresaId)
    && !((l.dataEmissao || "") > hoje)
  ), [entidades.lancamentos, filtros.empresaId, hoje]);
  const naoFaturado = useMemo(() => entidades.lancamentos.filter((l) =>
    l.tipo === "Entrada" && !l.transferencia && (filtros.empresaId === "TODAS" || l.empresaId === filtros.empresaId)
    && (l.situacao === "Previsto" || l.situacao === "Em aberto") && (l.dataEmissao || "") > hoje
  ).reduce((s, l) => s + l.valor, 0), [entidades.lancamentos, filtros.empresaId, hoje]);

  const { abertos, totalVencido, totalCarteira } = useMemo(
    () => calcularCarteiraEAging(lancamentosAR, hoje), [lancamentosAR, hoje]
  );
  const inadimplenciaPct = totalCarteira > 0 ? (totalVencido / totalCarteira) * 100 : 0;
  const metaInad90 = parametros.metaInadimplencia90Pct ?? 4;
  // Meta de inadimplência (decisão do Rodrigo, 04/12/2026): compara o VENCIDO
  // TOTAL (÷ carteira AR) com a meta — mesma base do gauge.
  const dentroDaMetaVencido = inadimplenciaPct <= metaInad90;
  const aging3 = useMemo(() => calcularAging3Faixas(abertos, hoje, metaInad90), [abertos, hoje, metaInad90]);

  const vencidos = useMemo(() => abertos.filter((l) => diffDaysISO(l.dataVencimento, hoje) > 0), [abertos, hoje]);

  // Filtro de "Títulos Vencidos em Aberto": mês de vencimento (mesmo padrão
  // de Contas a Pagar/Receber — Bloco 4, auditoria item 3) + data (De/Até) +
  // cliente + faixa de atraso, com totalizador — ver item 9/Etapa 3.
  const faixaDoAtraso = (l) => {
    return faixaRegua(diffDaysISO(l.dataVencimento, hoje)).key;
  };
  const [fMes, setFMes] = useState("todos");
  const [fDataDe, setFDataDe] = useState("");
  const [fDataAte, setFDataAte] = useState("");
  const [fClienteId, setFClienteId] = useState("TODOS");
  const [fFaixa, setFFaixa] = useState("TODAS");
  const mesesDisponiveis = useMemo(() => {
    const set = new Set(vencidos.map((l) => l.dataVencimento.slice(0, 7)));
    return Array.from(set).sort();
  }, [vencidos]);
  const clientesComVencido = useMemo(() => {
    const ids = new Set(vencidos.map((l) => l.clienteFornecedorId).filter(Boolean));
    return entidades.clientes.filter((c) => ids.has(c.id)).sort((a, b) => a.nome.localeCompare(b.nome));
  }, [vencidos, entidades.clientes]);
  const vencidosFiltrados = useMemo(() => vencidos.filter((l) => {
    if (fClienteId !== "TODOS" && l.clienteFornecedorId !== fClienteId) return false;
    if (fFaixa !== "TODAS" && faixaDoAtraso(l) !== fFaixa) return false;
    if (fMes !== "todos" && !l.dataVencimento.startsWith(fMes)) return false;
    if (fDataDe && l.dataVencimento < fDataDe) return false;
    if (fDataAte && l.dataVencimento > fDataAte) return false;
    return true;
  }), [vencidos, fClienteId, fFaixa, fMes, fDataDe, fDataAte, hoje]);
  const totalFiltrado = vencidosFiltrados.reduce((s, l) => s + l.valor, 0);
  const concentracaoVencidos = useMemo(() => calcularConcentracaoPorParceiro(vencidos, 5), [vencidos]);
  // Mesmo critério do card/gauge: vencido em aberto ÷ carteira, foto no fim de cada mês.
  const evolucaoInadimplencia = useMemo(() => calcularEvolucaoInadimplenciaCarteira(lancamentosAR, hoje, 6), [lancamentosAR, hoje]);
  // Aging de Vencidos Recebidos: mudou de Contas a Receber pra cá (Bloco 4)
  // — histórico de atraso já liquidado (Data de baixa − Vencimento), é
  // conceito de inadimplência, não de carteira em aberto.
  // Aging de Vencidos Recebidos: últimos 12 meses de baixas (período explícito).
  const inicioRecebidos = addDaysISO(hoje, -364);
  const agingVencidosRecebidos = useMemo(() => calcularAgingVencidosRecebidos(
    lancamentosAR.filter((l) => l.dataPagamento && l.dataPagamento >= inicioRecebidos && l.dataPagamento <= hoje)
  ), [lancamentosAR, inicioRecebidos, hoje]);
  const chartAgingRecebidos = FAIXAS_AGING_RECEBIDOS.map((f) => ({ faixa: f.label, valor: agingVencidosRecebidos.buckets[f.key] }));
  const pdd = useMemo(() => calcularPDD(lancamentosAR, hoje, parametros.pddFaixas || PDD_FAIXAS_PADRAO), [lancamentosAR, hoje, parametros.pddFaixas]);

  const dsoMes = useMemo(() => calcularDSOMensal(lancamentosAR, hoje, MIN_DIAS_UTEIS_DSO), [lancamentosAR, hoje]);
  const dso = dsoMes.dso;
  const maiorAtraso = vencidos.reduce((m, l) => Math.max(m, diffDaysISO(l.dataVencimento, hoje)), 0);
  const vencidoAte30 = vencidos.filter((l) => diffDaysISO(l.dataVencimento, hoje) <= 30).reduce((s, l) => s + l.valor, 0);
  const qtdVencidoAte30 = vencidos.filter((l) => diffDaysISO(l.dataVencimento, hoje) <= 30).length;
  // A vencer do MÊS CORRENTE (data-base até o fim do mês) — mesmo recorte da
  // tela de Faturamento; o total a vencer de todos os meses fica no subtítulo.
  const fimMesAtual = endOfMonthISO(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)) - 1);
  const aVencerMes = abertos.filter((l) => l.dataVencimento >= hoje && l.dataVencimento <= fimMesAtual).reduce((s, l) => s + l.valor, 0);
  const rotuloMesAtual = `${MESES[Number(hoje.slice(5, 7)) - 1].toLowerCase()}/${hoje.slice(2, 4)}`;
  const dataBase = fmtData(hoje);

  // Aging da Carteira aqui é escopo exclusivo de vencidos (Inadimplência não
  // é sobre o que ainda vai vencer) — sem a barra "A vencer", que já aparece
  // em Contas a Receber.
  const chartData = useMemo(() => {
    const soma = Object.fromEntries(REGUA_INAD.map((f) => [f.key, 0]));
    vencidos.forEach((l) => { soma[faixaRegua(diffDaysISO(l.dataVencimento, hoje)).key] += l.valor; });
    return REGUA_INAD.filter((f) => f.key !== "r90mais" || soma[f.key] > 0).map((f) => ({ faixa: `${f.label} d`, valor: soma[f.key] }));
  }, [vencidos, hoje]);

  return (
    <div className="flex flex-col gap-6">
      <div data-testid="data-base-inad" className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-sm font-semibold text-slate-800">Posição da carteira AR em {fmtData(hoje)} (data-base)</span>
        <span className="text-xs text-slate-500">
          Empresa: {filtros.empresaId === "TODAS" ? "Consolidado" : (entidades.empresas.find((e) => e.id === filtros.empresaId)?.nome ?? filtros.empresaId)}
          {" · "}foto do dia, não acumulado do mês · dias de atraso = data-base − vencimento
        </span>
      </div>
      <InfoNote>
        Inadimplência de Contas a Receber: títulos com Vencimento já passado em relação a hoje (situação "Vencido"),
        ainda sem baixa. O histórico de atraso já liquidado (títulos Realizados com atraso) está em "Aging de Vencidos Recebidos" abaixo.
      </InfoNote>

      <Panel title={`Saúde da Carteira AR · ${dataBase}`} subtitle={`Carteira em aberto (foto do dia), em 3 faixas — dias = data-base − vencimento`}
        right={<span data-testid="badge-meta-inad90" className={`text-xs font-semibold px-2.5 py-1 rounded-full ${dentroDaMetaVencido ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
          {dentroDaMetaVencido ? "Dentro da meta" : "Acima da meta"} · vencido {fmtPct1(inadimplenciaPct)} (meta ≤ {fmtPct1(metaInad90)})
        </span>}>
        <div className="grid grid-cols-4 gap-4 items-center">
          <div className="flex flex-col">
            <span data-testid="kpi-pct-vencido" className="tabular-nums text-3xl font-semibold text-rose-600" style={{ fontFamily: "'JetBrains Mono', 'Fira Mono', monospace", letterSpacing: "-.02em" }}>
              {fmtPct1(inadimplenciaPct)}
            </span>
            <span className="text-xs text-slate-500 uppercase tracking-wide">vencido ÷ carteira</span>
          </div>
          {[
            { k: "emDia", label: `A vencer · de ${dataBase} em diante`, valor: aging3.emDia, linha: `${fmtPct1(aging3.emDiaPct)} da carteira · todos os meses futuros`, cor: SEMANTIC.verdeClaro, periodo: `Dos quais vencem em ${rotuloMesAtual} (até ${fmtData(fimMesAtual)}): ${fmtBRL(aVencerMes)}` },
            { k: "atraso", label: `${maiorAtraso > 0 && maiorAtraso < 90 ? `Vencido 1–${maiorAtraso} dias` : "Vencido 1–90 dias"} · ${dataBase}`, valor: aging3.atraso1a90, pct: aging3.atraso1a90Pct, cor: SEMANTIC.laranjaClaro, periodo: `Vencimento antes de ${dataBase}, sem baixa`, extra: maiorAtraso > 0 && maiorAtraso < 90 ? `sem saldo de ${maiorAtraso + 1} a 90 dias` : null },
            { k: "inad90", label: `Inadimpl. +90 dias · ${dataBase}`, valor: aging3.inad90, pct: aging3.inad90Pct, cor: SEMANTIC.vermelhoClaro, periodo: `Vencimento há mais de 90 dias de ${dataBase}` },
          ].map((f) => (
            <div key={f.k} data-testid={`faixa-${f.k}`} className="flex flex-col gap-0.5 pl-3" style={{ borderLeft: `3px solid ${f.cor}` }}>
              <span className="text-slate-500 text-xs font-medium uppercase tracking-wide">{f.label}</span>
              <span className="tabular-nums text-lg font-semibold text-slate-800">{fmtBRL(f.valor)}</span>
              <span className="text-xs text-slate-500">{f.linha ?? `${fmtPct1(f.pct)} da carteira`}{f.extra ? ` · ${f.extra}` : ""}</span>
              <span data-testid={`periodo-${f.k}`} className="text-[11px] text-slate-400">{f.periodo}</span>
            </div>
          ))}
        </div>
        <div className="relative mt-4">
          <div className="flex h-2.5 w-full rounded-full overflow-hidden bg-slate-100">
            <div style={{ width: `${aging3.emDiaPct}%`, background: SEMANTIC.verdeClaro }} />
            <div style={{ width: `${aging3.atraso1a90Pct}%`, background: SEMANTIC.laranjaClaro }} />
            <div style={{ width: `${aging3.inad90Pct}%`, background: SEMANTIC.vermelhoClaro }} />
          </div>
          {/* Linha de meta: limite do vencido total medido a partir do fim da barra */}
          <div className="absolute -top-1" style={{ left: `${Math.max(0, 100 - aging3.metaPct)}%`, height: 18, borderLeft: "2px dashed #475569" }}
            title={`Meta de inadimplência (vencido total): ${fmtPct1(metaInad90)}`} />
          <div className="flex justify-between text-[11px] text-slate-400 mt-1">
            <span className="flex gap-3">
              <span><span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: SEMANTIC.verdeClaro }} />A vencer (todos os meses)</span>
              <span><span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: SEMANTIC.laranjaClaro }} />{maiorAtraso > 0 && maiorAtraso < 90 ? `Vencido 1–${maiorAtraso} d` : "Vencido 1–90 d"}</span>
              <span><span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: SEMANTIC.vermelhoClaro }} />+90</span>
            </span>
            <span>Linha tracejada = meta de vencido total ({fmtPct1(metaInad90)}, configurável em Governança)</span>
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-3 gap-4">
        <KPI label={`Vencido ≤ 30 dias · ${dataBase}`} value={fmtBRL(vencidoAte30)} tone={vencidoAte30 > 0 ? "negative" : "neutral"} sub={`${totalVencido > 0 ? fmtPct1((vencidoAte30 / totalVencido) * 100) : "0,0%"} do vencido (${fmtBRL(totalVencido)}) · ${qtdVencidoAte30} títulos com atraso de 1 a 30 dias`} />
        <KPI label={`Carteira AR · ${dataBase}`} value={fmtBRL(totalCarteira)} tone="neutral" sub={`A vencer ${fmtBRL(aging3.emDia)} (de ${dataBase} em diante) + Vencido ${fmtBRL(totalVencido)} = ${fmtBRL(totalCarteira)} · foto do dia, não acumulado mensal. Fora: ${fmtBRLShort(naoFaturado)} previsto ainda não faturado`} />
        <KPI label={`DSO / PMR · ${dsoMes.rotuloMes}`} value={dso != null ? `${dso.toFixed(0)} dias` : "—"}
          sub={`${dsoMes.usouMesFechado ? `DSO ${dsoMes.rotuloMes} · mês corrente insuficiente para cálculo (${dsoMes.diasUteisDecorridos} dias úteis, mín. ${MIN_DIAS_UTEIS_DSO}). ` : `Mês corrente até ${dataBase}. `}Carteira em ${fmtData(dsoMes.ref)} (${fmtBRLShort(dsoMes.carteira)}) ÷ faturamento do mês (${fmtBRLShort(dsoMes.faturamento)}) × ${dsoMes.dias} dias`} />
      </div>

      <div className="grid grid-cols-3 gap-4">
        <KPI label={`Maior atraso · ${dataBase}`} value={maiorAtraso > 0 ? `${maiorAtraso} dias` : "—"} tone={maiorAtraso > 30 ? "negative" : "neutral"} sub="Título vencido mais antigo ainda sem baixa" />
        <KPI label={`Provisão PDD · ${dataBase}`} value={fmtBRL(pdd.provisaoTotal)} tone={pdd.provisaoTotal > 0 ? "negative" : "neutral"} sub={`${pdd.saldoVencido > 0 ? ((pdd.provisaoTotal / pdd.saldoVencido) * 100).toFixed(1).replace(".", ",") : "0,0"}% do vencido · carteira líquida ${fmtBRL(totalCarteira - pdd.provisaoTotal)}`}
          tooltip="R$ 0,00 é esperado, não é bug, sempre que todo o vencido estiver dentro da faixa 1-30 dias — política intencional (configurável em Governança) de não provisionar atraso recente. A provisão só aparece quando o atraso passa de 30 dias." />
        <Panel title={`PDD por Faixa de Atraso · ${dataBase}`} subtitle="Percentuais configuráveis em Governança">
          <div className="flex flex-col gap-1 text-xs">
            {pdd.porFaixa.filter((f) => f.saldo > 0).map((f) => (
              <div key={f.key} className="flex justify-between text-slate-600">
                <span>{f.label} dias ({f.pct}%)</span>
                <span className="font-mono tabular-nums">{fmtBRL(f.provisao)}</span>
              </div>
            ))}
            {pdd.porFaixa.every((f) => f.saldo === 0) && <span className="text-slate-400">Nenhum título vencido em aberto.</span>}
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Gauge
          label={`Inadimplência · ${dataBase}`}
          value={inadimplenciaPct}
          min={0} max={20} meta={metaInad90}
          bands={[{ upTo: Math.min(metaInad90, 9.9), color: SEMANTIC.verdeClaro }, { upTo: 10, color: SEMANTIC.laranjaClaro }, { upTo: 20, color: SEMANTIC.vermelhoClaro }]}
          formatValue={fmtPct1}
          sub={`Vencido ÷ carteira — traço = meta ${fmtPct1(metaInad90)}; verde até a meta, amarelo até 10%, vermelho acima`}
        />
        <Panel title={`Evolução Mensal de Inadimplência (%) · ${evolucaoInadimplencia[0]?.label ?? ""} a ${evolucaoInadimplencia[evolucaoInadimplencia.length - 1]?.label ?? ""}`} subtitle={`Vencido em aberto ÷ carteira AR — foto no último dia de cada mês; mês atual = posição em ${dataBase}`}>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={evolucaoInadimplencia}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="label" {...EIXO} fontSize={11} />
              <YAxis {...EIXO} fontSize={11} tickFormatter={(v) => `${v.toFixed(0)}%`} tickLine={false} axisLine={false} />
              <Tooltip {...tooltipProps()} formatter={(v) => `${v.toFixed(1)}%`} />
              <Legend {...LEGENDA_PROPS} />
              <ReferenceLine y={metaInad90} stroke="#475569" strokeDasharray="4 4" label={{ value: `Meta ${fmtPct1(metaInad90)}`, position: "insideTopRight", fontSize: 10, fill: "#475569" }} />
              <Line type="monotone" dataKey="pct" name="Vencido ÷ carteira (%)" stroke={SEMANTIC.vermelho} strokeWidth={2.25} dot={false} activeDot={{ r: 5, fill: SEMANTIC.vermelho, stroke: "#fff", strokeWidth: 2 }} />
            </LineChart>
          </ResponsiveContainer>
        </Panel>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Panel title={`Aging da Carteira · ${dataBase}`} subtitle={`Vencido em aberto (R$), por dias de atraso — régua até 90 dias`}>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={chartData} margin={{ top: 18, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="inadAging" x1="0" y1="0" x2="0" y2="1">
                  {gradienteBarraStops(SEMANTIC.laranjaClaro).map((s) => <stop key={s.offset} {...s} />)}
                </linearGradient>
              </defs>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="faixa" {...EIXO} fontSize={11} interval={0} />
              <YAxis {...EIXO} fontSize={11} tickFormatter={fmtBRLShort} />
              <Tooltip {...tooltipProps()} formatter={(v) => fmtBRL(v)} />
              <Legend {...LEGENDA_PROPS} />
              <Bar dataKey="valor" name="Vencido em aberto (R$)" radius={RAIO_BARRA} fill="url(#inadAging)" {...ANIM}>
                <LabelList dataKey="valor" position="top" fontSize={10} fill="#475569" formatter={rotuloValorBarra} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title={`Top 5 Devedores (Vencido) · ${dataBase}`} subtitle={`% sobre o total vencido (${fmtBRL(totalVencido)})`}>
          {concentracaoVencidos.length === 0 ? <span className="text-sm text-slate-400">Nenhum título vencido em aberto.</span> : (
            <div className="flex flex-col gap-2">
              {concentracaoVencidos.map((c) => (
                <div key={c.id} className="flex items-center justify-between text-sm">
                  <span className="text-slate-600">{entidades.clientes.find((p) => p.id === c.id)?.nome ?? "—"}</span>
                  <span className="font-mono tabular-nums text-slate-700">{fmtBRL(c.valor)} ({c.pct.toFixed(0)}%)</span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <Panel title={`Aging de Vencidos Recebidos · ${fmtData(inicioRecebidos)} a ${dataBase}`} subtitle={`Baixas com atraso nos últimos 12 meses — dias de atraso = data de baixa − vencimento`}>
        {agingVencidosRecebidos.total === 0 ? <span className="text-sm text-slate-400">Nenhum título Realizado com atraso na liquidação.</span> : (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={chartAgingRecebidos} margin={{ top: 18, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="inadAgingRecebidos" x1="0" y1="0" x2="0" y2="1">
                  {gradienteBarraStops(BRAND.roxo).map((s) => <stop key={s.offset} {...s} />)}
                </linearGradient>
              </defs>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="faixa" {...EIXO} fontSize={11} interval={0} tickFormatter={(v) => `${v} d`} />
              <YAxis {...EIXO} fontSize={11} tickFormatter={fmtBRLShort} />
              <Tooltip {...tooltipProps()} formatter={(v) => fmtBRL(v)} />
              <Legend {...LEGENDA_PROPS} />
              <Bar dataKey="valor" name="Recebido com atraso (R$)" radius={RAIO_BARRA} fill="url(#inadAgingRecebidos)" {...ANIM}>
                <LabelList dataKey="valor" position="top" fontSize={10} fill="#475569" formatter={rotuloValorBarra} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </Panel>

      <Panel
        title={`Títulos Vencidos em Aberto · ${dataBase}`}
        subtitle="Filtre por mês de vencimento, data, cliente ou faixa de atraso"
        right={
          <div className="flex items-center gap-2">
            <select value={fMes} onChange={(e) => setFMes(e.target.value)} className={selectCls + " w-auto"}>
              <option value="todos">Todos os meses</option>
              {mesesDisponiveis.map((m) => {
                const [ano, mes] = m.split("-");
                return <option key={m} value={m}>{MESES[Number(mes) - 1]}/{ano}</option>;
              })}
            </select>
            <DateInputBR value={fDataDe} onChange={setFDataDe} className={selectCls + " w-auto"} />
            <span className="text-slate-400 text-xs">até</span>
            <DateInputBR value={fDataAte} onChange={setFDataAte} className={selectCls + " w-auto"} />
            <select value={fClienteId} onChange={(e) => setFClienteId(e.target.value)} className={selectCls + " w-auto"}>
              <option value="TODOS">Todos os clientes</option>
              {clientesComVencido.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
            <select value={fFaixa} onChange={(e) => setFFaixa(e.target.value)} className={selectCls + " w-auto"}>
              <option value="TODAS">Todas faixas</option>
              {REGUA_INAD.map((f) => <option key={f.key} value={f.key}>{f.label} dias</option>)}
            </select>
          </div>
        }
      >
        {vencidosFiltrados.length === 0 ? <InfoNote>Nenhum título vencido para os filtros atuais.</InfoNote> : (
          <div>
          <div data-testid="lista-vencidos-scroll" className="overflow-auto max-h-96 border-b border-slate-100">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white z-10"><tr className="text-left text-slate-500 text-xs uppercase border-b border-slate-200"><th className="py-2 pr-4">Vencimento</th><th className="py-2 pr-4">Cliente</th><th className="py-2 pr-4">Documento</th><th className="py-2 pr-4 text-right">Dias em Atraso</th><th className="py-2 pr-4 text-right">Valor</th></tr></thead>
              <tbody>
                {vencidosFiltrados.sort((a, b) => (a.dataVencimento < b.dataVencimento ? -1 : 1)).map((l) => (
                  <tr key={l.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-2 pr-4 text-slate-500 font-mono text-xs">{fmtData(l.dataVencimento)}</td>
                    <td className="py-2 pr-4 text-slate-700">{entidades.clientes.find((p) => p.id === l.clienteFornecedorId)?.nome ?? "—"}</td>
                    <td className="py-2 pr-4 text-slate-500 text-xs">{l.documento}</td>
                    <td className="py-2 pr-4 text-right font-mono tabular-nums text-rose-600">{diffDaysISO(l.dataVencimento, hoje)}</td>
                    <td className="py-2 pr-4 text-right font-mono tabular-nums">{fmtBRL(l.valor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
            <div className="flex justify-between items-center text-sm font-medium text-slate-600 mt-3 pt-3 border-t border-slate-200">
              <span>{vencidosFiltrados.length} título(s)</span>
              <span className="font-mono tabular-nums">{fmtBRL(totalFiltrado)}</span>
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
