import React from "react";
import { PiggyBank, Percent, TrendingDown, TrendingUp, Info, AlertTriangle, CalendarClock } from "lucide-react";
import { Panel, KPI, InfoNote } from "../components/ui/Primitives.jsx";
import { fmtBRL, fmtData } from "../utils/formatUtils.js";
import { calcularAplicacoesFinanceiras } from "../financial-engine/aplicacoesFinanceiras.js";
import { getDataAtualSistema } from "../utils/dateUtils.js";

// Comando DFC-mapeamento item 2e — módulo de FATO (saldo/rendimento sempre
// "hoje" real, mesmo padrão de Tesouraria), sem filtro de Mês/Ano: uma
// aplicação financeira é uma posição viva, não um período fechado.
export default function AplicacoesFinanceirasPage({ data }) {
  const { entidades, filtros, parametros: parametrosApp } = data;
  const hoje = getDataAtualSistema();
  // parametros vive em data (useAppData), não em entidades — o commit original
  // lia entidades.parametros (sempre undefined) e ignorava a Governança.
  const parametros = parametrosApp ?? {};
  const taxaCDI = parametros.taxaCDIReferencia ?? 10.5;
  const diasAlerta = parametros.diasAlertaVencimentoAplicacao ?? 30;

  const contasFiltradas = entidades.contasBancarias.filter((c) => filtros.empresaId === "TODAS" || c.empresaId === filtros.empresaId);
  const { linhas, totais } = calcularAplicacoesFinanceiras({
    contasBancarias: contasFiltradas,
    lancamentos: entidades.lancamentos,
    dataReferencia: hoje,
    taxaCDIReferencia: taxaCDI,
    diasAlertaVencimento: diasAlerta,
  });

  const nomeBanco = (id) => entidades.bancos.find((b) => b.id === id)?.nome ?? "—";
  const nomeEmpresa = (id) => entidades.empresas.find((e) => e.id === id)?.nome ?? "—";

  // P11 — alertas de vencimento próximo
  const vencendoEmBreve = linhas.filter((l) => l.alertaVencimento);
  const vencidas = linhas.filter((l) => l.vencida);

  if (linhas.length === 0) {
    return <InfoNote tone="amber">Nenhuma conta de Aplicação Financeira (semLiquidez) cadastrada para os filtros atuais.</InfoNote>;
  }

  return (
    <div className="flex flex-col gap-6">
      {/* P11 — Alerta de vencimento */}
      {vencidas.length > 0 && (
        <InfoNote tone="amber">{/* InfoNote só tem tons slate/amber */}
          <span className="font-semibold">⚠ {vencidas.length} aplicação(ões) com vencimento expirado:</span>{" "}
          {vencidas.map((l) => `${l.apelido} (${fmtData(l.dataVencimento)})`).join(" · ")} — verificar renovação ou resgate.
        </InfoNote>
      )}
      {vencendoEmBreve.length > 0 && (
        <InfoNote tone="amber">
          <span className="font-semibold">🔔 {vencendoEmBreve.length} aplicação(ões) vencendo nos próximos {diasAlerta} dias:</span>{" "}
          {vencendoEmBreve.map((l) => `${l.apelido} em ${l.diasParaVencer}d (${fmtData(l.dataVencimento)})`).join(" · ")} — planejar renovação ou realocação.
        </InfoNote>
      )}

      <div className="grid grid-cols-5 gap-4">
        <KPI label="Valor Aplicado (Principal)" value={fmtBRL(totais.principal)} icon={PiggyBank} tone="neutral" basis="caixa"
          sub={`Data-base: ${fmtData(hoje)}`} />
        <KPI label="Rendimento Bruto" value={fmtBRL(totais.rendimentoBruto)} icon={TrendingUp} tone="positive" basis="caixa" />
        <KPI label="IR Calculado" value={fmtBRL(totais.irCalculado)} icon={Percent} tone="negative" basis="caixa"
          tooltip="Tabela regressiva de IR sobre renda fixa (padrão Receita Federal), aplicada sobre o Rendimento Bruto conforme o prazo desde a Data de Aplicação." />
        <KPI label="Rendimento Líquido" value={fmtBRL(totais.rendimentoLiquido)} icon={TrendingDown} tone="neutral" basis="caixa" />
        {/* P11 — KPI de rendimento projetado 12m */}
        <KPI label="Rendimento Projetado 12m" value={fmtBRL(totais.rendimentoProjetado12m)} icon={CalendarClock} tone="positive" basis="caixa"
          tooltip={`Estimativa bruta: Principal × Taxa a.a. de cada aplicação. CDI de referência: ${taxaCDI.toFixed(1)}% a.a. (configurável em Governança).`} />
      </div>

      <Panel title="Aplicações Financeiras" subtitle="Uma linha por conta de aplicação (semLiquidez) — Valor Aplicado é só o principal, não inclui rendimento já creditado">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500 text-xs uppercase border-b border-slate-200">
                <th className="py-2 pr-4">Modalidade</th>
                <th className="py-2 pr-4">Instituição</th>
                <th className="py-2 pr-4">Empresa</th>
                <th className="py-2 pr-4 text-right">Valor Aplicado</th>
                <th className="py-2 pr-4 text-right">Taxa a.a.</th>
                <th className="py-2 pr-4 text-right">Spread vs CDI</th>
                <th className="py-2 pr-4 text-right">Rendimento Bruto</th>
                <th className="py-2 pr-4 text-right">Prazo</th>
                <th className="py-2 pr-4 text-right">Alíquota IR</th>
                <th className="py-2 pr-4 text-right">IR Calculado</th>
                <th className="py-2 pr-4 text-right">Rend. Líquido</th>
                <th className="py-2 text-right">Vencimento</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.id} className={`border-b border-slate-100 ${l.vencida ? "bg-rose-50" : l.alertaVencimento ? "bg-amber-50" : ""}`}>
                  <td className="py-2 pr-4 text-slate-800 font-medium">
                    {l.modalidade ?? <span className="text-amber-600 flex items-center gap-1"><Info size={11} />sem modalidade</span>}
                    <div className="text-xs text-slate-400 font-normal">{l.apelido}</div>
                  </td>
                  <td className="py-2 pr-4 text-slate-600 text-xs">{nomeBanco(l.bancoId)}</td>
                  <td className="py-2 pr-4 text-slate-600 text-xs">{nomeEmpresa(l.empresaId)}</td>
                  <td className="py-2 pr-4 text-right font-mono tabular-nums text-slate-800">{fmtBRL(l.principal)}</td>

                  {/* P11 — Taxa a.a. */}
                  <td className="py-2 pr-4 text-right font-mono tabular-nums text-slate-800">
                    {l.taxaAnual != null ? `${l.taxaAnual.toFixed(1)}%` : <span className="text-slate-400">—</span>}
                  </td>

                  {/* P11 — Spread vs CDI */}
                  <td className="py-2 pr-4 text-right font-mono tabular-nums text-xs" title={`CDI ref: ${taxaCDI.toFixed(1)}% a.a.`}>
                    {l.spreadVsCDI == null ? <span className="text-slate-400">—</span> : (
                      <span className={l.spreadVsCDI >= 0 ? "text-emerald-600" : "text-rose-600"}>
                        {l.spreadVsCDI >= 0 ? "+" : ""}{l.spreadVsCDI.toFixed(1)}pp
                      </span>
                    )}
                  </td>

                  <td className="py-2 pr-4 text-right font-mono tabular-nums text-emerald-600">{fmtBRL(l.rendimentoBruto)}</td>
                  <td className="py-2 pr-4 text-right font-mono tabular-nums text-slate-600">{l.prazoDias == null ? "—" : `${l.prazoDias} dias`}</td>
                  <td className="py-2 pr-4 text-right text-slate-600 text-xs" title={l.faixaIR?.label}>
                    {l.faixaIR ? `${(l.faixaIR.aliquota * 100).toFixed(1)}%` : "—"}
                  </td>
                  <td className="py-2 pr-4 text-right font-mono tabular-nums text-rose-600">{l.irCalculado == null ? "—" : fmtBRL(l.irCalculado)}</td>
                  <td className="py-2 pr-4 text-right font-mono tabular-nums font-semibold text-slate-800">
                    {l.rendimentoLiquido == null ? fmtBRL(l.rendimentoBruto) : fmtBRL(l.rendimentoLiquido)}
                  </td>

                  {/* P11 — Vencimento com badge */}
                  <td className="py-2 text-right text-xs">
                    {l.dataVencimento == null ? (
                      <span className="text-slate-400">—</span>
                    ) : l.vencida ? (
                      <span className="text-rose-600 font-semibold flex items-center justify-end gap-1">
                        <AlertTriangle size={11} />{fmtData(l.dataVencimento)}
                      </span>
                    ) : l.alertaVencimento ? (
                      <span className="text-amber-600 font-semibold flex items-center justify-end gap-1">
                        <AlertTriangle size={11} />{l.diasParaVencer}d
                      </span>
                    ) : (
                      <span className="text-slate-600">{fmtData(l.dataVencimento)}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-semibold text-slate-800 border-t-2 border-slate-200">
                <td className="py-2.5 pr-4" colSpan={3}>Total</td>
                <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{fmtBRL(totais.principal)}</td>
                <td className="py-2.5 pr-4" />{/* taxa */}
                <td className="py-2.5 pr-4" />{/* spread */}
                <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-emerald-600">{fmtBRL(totais.rendimentoBruto)}</td>
                <td className="py-2.5 pr-4" />
                <td className="py-2.5 pr-4" />
                <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-rose-600">{fmtBRL(totais.irCalculado)}</td>
                <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{fmtBRL(totais.rendimentoLiquido)}</td>
                <td className="py-2.5" />
              </tr>
            </tfoot>
          </table>
        </div>

        {linhas.some((l) => l.incompleto) && (
          <div className="mt-3">
            <InfoNote tone="amber">
              Uma ou mais contas de Aplicação não têm Modalidade/Data de Aplicação cadastrada — para essas linhas, Alíquota de IR e IR Calculado ficam em branco.
              Rendimento Líquido exibido é o Rendimento Bruto até a Modalidade/Data de Aplicação serem cadastradas.
            </InfoNote>
          </div>
        )}
      </Panel>

      <InfoNote>
        Taxa a.a. cadastrada na conta — rendimento projetado 12m é estimativa bruta (Principal × Taxa), não considera reinvestimento ou variação do CDI.
        Spread vs CDI usa o CDI de referência configurado em Governança (atualmente {taxaCDI.toFixed(1)}% a.a. — atualizar conforme BACEN).
        IR: tabela regressiva de renda fixa (Receita Federal) sobre o Rendimento Bruto realizado, pelo prazo corrido desde a Data de Aplicação.
        Vencimento expirado (vermelho) ou dentro de {diasAlerta} dias (âmbar) são sinais de ação — planejar renovação ou realocação com antecedência.
      </InfoNote>
    </div>
  );
}
