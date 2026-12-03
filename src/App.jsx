import React, { useState, useMemo, useEffect } from "react";
import {
  LayoutGrid, Landmark, ArrowDownCircle, ArrowUpCircle, TrendingUp, FileText,
  Scale, Wallet, Activity, GitBranch, Upload, Settings2, Sparkles, Save,
  Table2, AlertOctagon, List, Lightbulb, LogOut, CreditCard,
  PiggyBank, ChevronLeft, Receipt,
} from "lucide-react";
import { APP_NAME, APP_DISCLAIMER } from "./config/appConfig.js";
import { useLanguage } from "./i18n/LanguageContext.jsx";
import { IDIOMAS } from "./i18n/translations.js";
import { useAppData } from "./hooks/useAppData.js";
import { GlobalFilterBar } from "./components/ui/GlobalFilterBar.jsx";
import { fmtDataHora } from "./utils/formatUtils.js";
import { construirResumoExecutivo } from "./financial-engine/resumoExecutivo.js";
import { calcularSaudeModulos, gerarInsightDoDia } from "./utils/moduleHealth.js";
import { limparSessaoDesbloqueio } from "./components/PasswordGate.jsx";
import FinanceCopilotWidget from "./components/copilot/FinanceCopilotWidget.jsx";

import GovernancaPage from "./pages/GovernancaPage.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import TesourariaPage from "./pages/TesourariaPage.jsx";
import AplicacoesFinanceirasPage from "./pages/AplicacoesFinanceirasPage.jsx";
import CartoesPage from "./pages/CartoesPage.jsx";
import ContasAPagarPage from "./pages/ContasAPagarPage.jsx";
import ContasAReceberPage from "./pages/ContasAReceberPage.jsx";
import FaturamentoPage from "./pages/FaturamentoPage.jsx";
import FluxoCaixaPage from "./pages/FluxoCaixaPage.jsx";
import DFCDiretoPage from "./pages/DFCDiretoPage.jsx";
import DREPage from "./pages/DREPage.jsx";
import InadimplenciaPage from "./pages/InadimplenciaPage.jsx";
import OrcadoRealizadoPage from "./pages/OrcadoRealizadoPage.jsx";
import OrcamentoPage from "./pages/OrcamentoPage.jsx";
import ForecastPage from "./pages/ForecastPage.jsx";
import CenariosPage from "./pages/CenariosPage.jsx";
import PlanoDeContasPage from "./pages/PlanoDeContasPage.jsx";
import ImportarDadosPage from "./pages/ImportarDadosPage.jsx";
import ImportarOrcamentoPage from "./pages/ImportarOrcamentoPage.jsx";
// Produto é camada de indicadores/analytics sobre dado de origem, nunca um
// sistema transacional com cadastro manual — toda base mestre (Empresas,
// Unidades, Clientes, Fornecedores, Bancos, Contas Bancárias, Centros de
// Custo, Projetos, Plano de Contas) chega pronta via upload de planilha
// (ImportarDadosPage cria automaticamente o que faltar). Único dado editável
// na UI é o Orçamento (OrcamentoPage). Plano de Contas tem tela própria
// (PlanoDeContasPage) mas é somente leitura — ver item 12/Etapa 4 e comando
// consolidado Bloco 3.
//
// Menu reorganizado (comando consolidado, Bloco 3): "Fluxo de Caixa" e "DFC
// Gerencial" viraram uma tela só (FluxoCaixaPage) — ver comentário na
// própria página. "DFC Direto" virou só "DFC" (dfc-direto id preservado).
// "Lançamentos" (formulário manual) foi removida — contradiz o modelo
// "tudo por upload, zero intervenção manual".
// "label" abaixo é o fallback em português (chave de tradução em
// i18n/translations.js é "nav.<id>") — usado só se o idioma selecionado não
// tiver a chave, nunca renderizado direto (ver t("nav." + id) no JSX).
const NAV = [
  { id: "dashboard", label: "Dashboard Executivo", icon: LayoutGrid, Page: DashboardPage },
  { id: "tesouraria", label: "Tesouraria", icon: Landmark, Page: TesourariaPage },
  { id: "aplicacoes-financeiras", label: "Aplicações Financeiras", icon: PiggyBank, Page: AplicacoesFinanceirasPage },
  { id: "cartoes", label: "Cartões Corporativos", icon: CreditCard, Page: CartoesPage },
  { id: "fluxo-caixa", label: "Fluxo de Caixa", icon: TrendingUp, Page: FluxoCaixaPage },
  { id: "dfc-direto", label: "DFC", icon: Table2, Page: DFCDiretoPage },
  { id: "contas-pagar", label: "Contas a Pagar", icon: ArrowDownCircle, Page: ContasAPagarPage },
  { id: "contas-receber", label: "Contas a Receber", icon: ArrowUpCircle, Page: ContasAReceberPage },
  { id: "faturamento", label: "Faturamento", icon: Receipt, Page: FaturamentoPage },
  { id: "inadimplencia", label: "Inadimplência", icon: AlertOctagon, Page: InadimplenciaPage },
  { id: "orcamento", label: "Orçamento", icon: Wallet, Page: OrcamentoPage },
  { id: "orcado-realizado", label: "Orçado x Realizado", icon: Scale, Page: OrcadoRealizadoPage },
  { id: "forecast", label: "Forecast", icon: Activity, Page: ForecastPage },
  { id: "cenarios", label: "Cenários", icon: GitBranch, Page: CenariosPage },
  { id: "dre", label: "DRE Gerencial", icon: FileText, Page: DREPage },
  { id: "plano-de-contas", label: "Plano de Contas", icon: List, Page: PlanoDeContasPage },
  { id: "importar", label: "Importar Dados", icon: Upload, Page: ImportarDadosPage },
  { id: "importar-orcamento", label: "Importar Orçamento", icon: Upload, Page: ImportarOrcamentoPage },
];

// Módulos de FATO: sempre a data real do sistema (getDataAtualSistema), sem
// Data de Referência/Período/Mês/Ano editáveis — nada aqui pode dessincronizar
// porque não existe mais estado de período para esses módulos lerem.
// "fluxo-caixa" e "dre" SAÍRAM daqui no Bloco 3: a projeção de Fluxo de
// Caixa continua sempre a partir de hoje (isso não muda), mas a síntese DFC
// e o DRE agora usam o Mês/Ano do Filtro Global — precisam do seletor
// visível. "dfc-direto" continua FATO porque já tem filtro de mês PRÓPRIO,
// independente do Filtro Global (ver comentário em DFCDiretoPage.jsx).
// "dashboard" SAIU daqui no Bloco 4 (pendência 2): os cards de caixa/EBITDA
// YTD continuam sempre "hoje real" (não usam o filtro), mas o novo painel
// "Comparativo Mensal" precisa do seletor Mês/Ano visível — ver
// DashboardPage.jsx.
const NAV_FATO = new Set(["tesouraria", "aplicacoes-financeiras", "cartoes", "dfc-direto", "contas-pagar", "contas-receber", "inadimplencia"]);

// Governança é roteada à parte de NAV (ver JSX), mas entra no modo ícones
// como mais um item do grupo Dados — por isso precisa de ícone/label aqui.
const GOVERNANCA_ITEM = { id: "governanca", label: "Governança", icon: Settings2 };
const ALL_NAV_ITEMS = [...NAV, GOVERNANCA_ITEM];

// Agrupamento do modo ícones — puramente de apresentação, não afeta
// roteamento. "id" é a chave estável de tradução (i18n/translations.js,
// "group.<id>") e de lookup interno (GROUP_ACCENT, memória de animação);
// "title" é só o fallback em português.
const ICON_GROUPS = [
  { id: "visao-geral", title: "Visão Geral", ids: ["dashboard"] },
  { id: "controle-caixa", title: "Controle de Caixa", ids: ["tesouraria", "aplicacoes-financeiras", "cartoes", "fluxo-caixa", "dfc-direto"] },
  { id: "ap-ar", title: "Financeiro", ids: ["contas-pagar", "contas-receber", "faturamento", "inadimplencia"] },
  { id: "planejamento", title: "Planejamento (FP&A)", ids: ["orcamento", "orcado-realizado", "forecast", "cenarios", "dre"] },
  { id: "dados", title: "Dados", ids: ["plano-de-contas", "importar", "importar-orcamento", "governanca"] },
];

// Classes literais (não interpoladas) para o Tailwind JIT conseguir detectar.
const GROUP_ACCENT = {
  "Visão Geral": "bg-brand-purple",
  "Controle de Caixa": "bg-brand-blue",
  "AP/AR": "bg-amber-500",
  "Planejamento (FP&A)": "bg-brand-cyan",
  "Dados": "bg-vel-text-muted",
};

// Contagem de acesso por módulo (item 3 — ordenação adaptativa da landing).
// Puramente local: nunca sai do navegador, não é dado de negócio nem é
// persistido junto do estado financeiro (chave própria no localStorage).
const USAGE_STORAGE_KEY = "cfo-fi-v2-module-usage";

function lerUsoModulos() {
  try {
    return JSON.parse(window.localStorage.getItem(USAGE_STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}

function gravarUsoModulos(usage) {
  try {
    window.localStorage.setItem(USAGE_STORAGE_KEY, JSON.stringify(usage));
  } catch {
    // localStorage indisponível — a ordenação simplesmente não persiste entre sessões.
  }
}

// Classes literais (não interpoladas) para o Tailwind JIT — cor do pontinho
// de saúde por trás dos cortes de calcularSaudeModulos().
const STATUS_DOT = { red: "bg-rose-500", amber: "bg-amber-500", green: "bg-emerald-500" };

const INSIGHT_TONE = {
  red: { wrap: "bg-rose-900/20 border-rose-700/40 text-rose-400", icon: "text-rose-400" },
  amber: { wrap: "bg-amber-900/20 border-amber-700/40 text-amber-400", icon: "text-amber-400" },
  green: { wrap: "bg-emerald-900/20 border-emerald-700/40 text-emerald-400", icon: "text-emerald-400" },
};

// Memória entre montagens da LandingPage (ela desmonta a cada navegação, então
// um "antes/depois" de posição em DOM não sobrevive entre uma visita e outra —
// por isso a comparação de ordem fica aqui fora, no módulo, não em ref de
// componente). Guarda a última ordem exibida por grupo para detectar mudança.
const ultimaOrdemPorGrupo = {};

// Grade interna de um bloco/categoria — mesmo componente visual usado na
// Landing (cores por categoria, badge de saúde, reordenação por uso) e no
// modo ícones compacto dentro de uma tela (toggle sidebar↔ícones) — só muda
// a densidade (`compact`) e, no modo compacto, qual item está ativo
// (`activeId`, sem efeito na Landing, que nunca passa essa prop). 2-3 ícones
// por linha dentro do próprio bloco, com reordenação por uso (mais acessado
// primeiro no grupo); quando a ordem muda em relação à última vez que esse
// grid foi mostrado, os ícones entram com uma pequena transição em cascata.
function IconGroupGrid({ group, usage, saude, onSelect, activeId, compact = false }) {
  const { t } = useLanguage();
  const idsOrdenados = useMemo(
    () => [...group.ids].sort((a, b) => (usage[b] || 0) - (usage[a] || 0)),
    [group.ids, usage]
  );
  const chaveOrdem = idsOrdenados.join(",");

  const [ordemMudou] = useState(() => {
    const anterior = ultimaOrdemPorGrupo[group.title];
    return anterior != null && anterior !== chaveOrdem;
  });
  useEffect(() => { ultimaOrdemPorGrupo[group.title] = chaveOrdem; }, [group.title, chaveOrdem]);

  const badgeSize = compact ? "w-9 h-9 rounded-lg" : "w-11 h-11 rounded-xl";
  const iconSize = compact ? 16 : 19;

  return (
    <div className="grid grid-cols-3 gap-1.5">
      {idsOrdenados.map((id, idx) => {
        const item = ALL_NAV_ITEMS.find((n) => n.id === id);
        if (!item) return null;
        const Icon = item.icon;
        const status = saude?.[id];
        const ativo = activeId === id;
        const label = t(`nav.${id}`);
        return (
          <button key={id} onClick={() => onSelect(id)} title={label}
            className={`flex flex-col items-center justify-center gap-1.5 p-2 rounded-lg border text-center transition-colors ${ativo ? "border-brand-purple bg-brand-purple/10" : "border-transparent hover:bg-vel-surface-alt hover:border-vel-border"}${ordemMudou ? " landing-tile-reorder" : ""}`}
            style={ordemMudou ? { animationDelay: `${idx * 35}ms` } : undefined}>
            <div className="relative">
              <div className={`${badgeSize} flex items-center justify-center text-white shadow-sm ${GROUP_ACCENT[group.title]}`}><Icon size={iconSize} /></div>
              {status && <span className={`absolute -top-1 -right-1 w-3 h-3 rounded-full border-2 border-white ${STATUS_DOT[status]}`} title={`Estado: ${status === "red" ? "atenção" : status === "amber" ? "monitorar" : "saudável"}`} />}
            </div>
            <span className={`text-[11px] leading-tight ${ativo ? "text-brand-lilac font-medium" : "text-vel-text-sub"}`}>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

// Faixa "Insight do dia" — frase curta derivada localmente do Resumo
// Executivo (mesmos alertas do Dashboard), sem chamada externa.
function InsightDoDia({ texto, tone }) {
  const iconColor = tone === "red" ? "#DC2626" : tone === "amber" ? "#D97706" : "#059669";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, background: "#F8FAFF", border: "1px solid #DBE4FF", borderRadius: 12, padding: "10px 16px" }}>
      <Lightbulb size={18} style={{ color: iconColor, flexShrink: 0 }} />
      <span style={{ fontSize: 16, color: "#334155", lineHeight: 1.4 }}>{texto}</span>
    </div>
  );
}

// Config de cor e ícone representativo por grupo (estilo Omie)
const GROUP_TILE_CFG = {
  "visao-geral":    { bg: "#1D4ED8", Icon: LayoutGrid },
  "controle-caixa": { bg: "#0891B2", Icon: Landmark },
  "ap-ar":          { bg: "#F59E0B", Icon: Scale },
  "planejamento":   { bg: "#0D9488", Icon: TrendingUp },
  "dados":          { bg: "#475569", Icon: Table2 },
};

// Tela de entrada estilo Omie — tiles grandes coloridos por grupo
function LandingPage({ onSelect, onLogout, resumo, saude, usage }) {
  const onVerComoLista = () => onSelect("dashboard");
  const { t } = useLanguage();
  const insight = useMemo(() => gerarInsightDoDia(resumo), [resumo]);
  const insightTone = saude.dashboard ?? "green";

  const alertasPorGrupo = useMemo(() => {
    const out = {};
    ICON_GROUPS.forEach((g) => {
      out[g.id] = g.ids.filter((id) => saude[id] === "red" || saude[id] === "amber").length;
    });
    return out;
  }, [saude]);

  return (
    <div className="min-h-screen bg-vel-bg text-vel-text flex flex-col items-center px-6 py-10">
      <LogoutButton onLogout={onLogout} />
      <div className="w-full max-w-6xl flex flex-col gap-6">
        <div className="flex flex-col items-center text-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-brand-purple flex items-center justify-center shadow-lg shadow-brand-purple/30"><Sparkles size={26} className="text-white" /></div>
          <div>
            <div className="text-vel-text font-bold text-2xl leading-tight">{APP_NAME}</div>
            <div className="text-vel-text-muted text-sm mt-1">{t("chrome.tagline")}</div>
          </div>
          <button onClick={onVerComoLista}
            className="mt-2 flex items-center gap-1.5 text-sm text-vel-text-muted hover:text-brand-cyan transition-colors">
            <List size={14} />{t("chrome.verComoLista")}
          </button>
        </div>
        <div
          className="font-extrabold text-4xl tracking-tight"
          style={{
            background: "linear-gradient(90deg,#1D4ED8 0%,#0EA5E9 55%,#22D3EE 100%)",
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
            color: "transparent",
          }}
        >
          {APP_NAME}
        </div>
        <div className="text-base mt-2 text-slate-500">{t("chrome.tagline")}</div>
      </div>

      {/* Insight */}
      <div className="px-8 pb-6 max-w-3xl mx-auto w-full">
        <InsightDoDia texto={insight} tone={insightTone} />
      </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {ICON_GROUPS.map((group) => (
            <div key={group.title} className="bg-vel-surface border border-vel-border rounded-xl p-4 flex flex-col gap-3">
              <div className="text-xs font-semibold text-vel-text-muted uppercase tracking-wide">{t(`group.${group.id}`)}</div>
              <IconGroupGrid group={group} usage={usage} saude={saude} onSelect={onSelect} />
            </div>
          ))}
        </div>

        <div className="flex justify-center pt-4">
          <img src="/cfobot.png" alt="CFO Bot" className="w-32"
            style={{ filter: "drop-shadow(0 8px 24px rgba(107,43,217,0.35))" }} />
        </div>
      </div>
    );
}

// Modo ícones compacto (toggle sidebar↔ícones dentro de uma tela) — mesmo
// visual da Landing (blocos por categoria, cores, badge de saúde), só mais
// denso, pra caber acima do conteúdo da página em vez de ocupar a tela toda.
function IconGridNav({ view, setView, saude, usage }) {
  const { t } = useLanguage();
  return (
    <div className="bg-vel-surface border-b border-vel-border px-8 py-4 flex flex-wrap gap-3">
      {ICON_GROUPS.map((group) => (
        <div key={group.title} className="bg-vel-surface-alt border border-vel-border rounded-lg p-3 flex flex-col gap-2">
          <div className="text-[10px] font-semibold text-vel-text-muted uppercase tracking-wide">{t(`group.${group.id}`)}</div>
          <IconGroupGrid group={group} usage={usage} saude={saude} onSelect={setView} activeId={view} compact />
        </div>
      ))}
    </div>
  );
}

function grupoDoId(id) {
  return ICON_GROUPS.find((g) => g.ids.includes(id))?.title;
}

// Sidebar estilo Conta Azul — estrutura limpa, fundo degradê roxo→azul→ciano
function SidebarNav({ view, irPara, saude, expanded }) {
  const { t } = useLanguage();
  const [tooltip, setTooltip] = React.useState(null);
  // Hover em estado, não em e.currentTarget.style: a versão anterior limpava
  // o fundo só `if (!active)`, então o item que virava ativo sob o cursor
  // guardava o cinza do hover para sempre. Ficava escondido sob o fundo do
  // ativo; com a pílula, apareceu.
  const [hoverId, setHoverId] = React.useState(null);

  // ── Pílula deslizante ───────────────────────────────────────────────────
  // Em vez de cada item pintar o próprio fundo quando ativo, existe UM
  // retângulo que viaja até o item selecionado. O destaque deixa de piscar
  // de um lugar pro outro e passa a mostrar o caminho percorrido.
  const navRef = React.useRef(null);
  const itemRefs = React.useRef(new Map());
  const [pilula, setPilula] = React.useState(null);
  const [animar, setAnimar] = React.useState(false);

  React.useLayoutEffect(() => {
    const nav = navRef.current;
    const alvo = view ? itemRefs.current.get(view) : null;
    if (!nav || !alvo) { setPilula(null); setAnimar(false); return; }

    const medir = () => {
      // getBoundingClientRect + scrollTop em vez de offsetTop: o botão tem
      // position:relative, então offsetParent muda conforme o ancestral
      // posicionado — a diferença de rects não depende disso.
      const rn = nav.getBoundingClientRect();
      const ra = alvo.getBoundingClientRect();
      setPilula({ top: ra.top - rn.top + nav.scrollTop, height: ra.height });
    };
    medir();

    // Só anima a partir do SEGUNDO posicionamento: ao abrir a tela a pílula
    // deve nascer no lugar, não voar desde o topo.
    const raf = requestAnimationFrame(() => setAnimar(true));
    window.addEventListener("resize", medir);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", medir); };
  }, [view, expanded, t]);

  return (
    <nav className="flex-1 py-2 overflow-y-auto">
      {ICON_GROUPS.map((group) => {
        const aberto = gruposAbertos.has(group.title);
        const grupoAtivo = grupoDoId(view) === group.title;
        return (
          <div key={group.title}>
            <button onClick={() => toggleGrupo(group.title)}
              className={`w-full flex items-center gap-2 px-5 py-2 text-[11px] font-semibold uppercase tracking-wide transition-colors ${grupoAtivo ? "text-brand-cyan" : "text-vel-text-muted hover:text-vel-text-sub"}`}>
              {aberto ? <ChevronDown size={13} className="shrink-0" /> : <ChevronRight size={13} className="shrink-0" />}
              <span className={`w-2 h-2 rounded-full shrink-0 ${GROUP_ACCENT[group.title]}`} />
              <span className="flex-1 text-left truncate">{t(`group.${group.id}`)}</span>
            </button>

            {aberto && group.ids.map((id) => {
              const item = ALL_NAV_ITEMS.find((n) => n.id === id);
              if (!item) return null;
              const Icon = item.icon;
              const active = view === id;
              const status = saude?.[id];
              return (
                <button key={id} onClick={() => irPara(id)}
                  className={`w-full flex items-center gap-3 pl-11 pr-5 py-2 text-sm transition-colors ${active ? "bg-brand-purple/15 text-brand-lilac border-r-2 border-brand-purple" : "text-vel-text-sub hover:text-vel-text hover:bg-vel-surface-alt"}`}>
                  <span className="relative shrink-0">
                    <Icon size={16} style={{ opacity: active ? 1 : 0.92 }} />
                    {status && (
                      <span
                        className={`absolute -top-1 -right-1 w-2 h-2 rounded-full ${STATUS_DOT[status]}`}
                        style={{ border: "1px solid #ffffff" }}
                      />
                    )}
                  </span>
                  <span
                    className="whitespace-nowrap truncate transition-opacity duration-200"
                    style={{ opacity: expanded ? 1 : 0, pointerEvents: expanded ? "auto" : "none", fontWeight: active ? 700 : 500, fontSize: "0.8125rem", letterSpacing: "0.01em" }}
                  >
                    {label}
                  </span>
                </button>
            );
            })}
          </div>
        );
      })}

      {/* Tooltip flutuante — só no modo colapsado */}
      {tooltip && !expanded && (
        <div
          className="pointer-events-none fixed z-[200]"
          style={{ top: tooltip.y, left: 72, transform: "translateY(-50%)" }}
        >
          <div
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap"
            style={{
              background: "#fff",
              color: "#1D4ED8",
              border: "1px solid rgba(29,78,216,.25)",
              boxShadow: "0 4px 16px rgba(6,95,70,.25)",
            }}
          >
            {tooltip.id && t(`nav.${tooltip.id}`)}
            <span
              className="absolute right-full top-1/2 -translate-y-1/2"
              style={{
                borderTop: "5px solid transparent",
                borderBottom: "5px solid transparent",
                borderRight: "5px solid #fff",
                display: "block",
                width: 0,
              }}
            />
          </div>
        </div>
      )}
    </nav>
  );
}

// Pills PT/EN/ES — Bloco 4 (item 1, escopo "só rótulos-chave": menu,
// títulos, marca/tagline e KPI do Dashboard, sem tocar gráfico/tooltip/
// tabela). Reaproveitado nos dois pontos fixos de topo (NavModeToggle e
// LogoutButton — este último só existe sozinho na landing).
function LanguageSwitcherPills() {
  const { idioma, setIdioma } = useLanguage();
  const pillLang = (active) => `flex items-center justify-center min-w-7 h-8 px-1 rounded-md text-[10px] font-semibold transition-colors ${active ? "bg-brand-purple text-white" : "text-vel-text-muted hover:text-vel-text hover:bg-vel-surface-alt"}`;
  return (
    <>
      {IDIOMAS.map((l) => (
        <button key={l} onClick={() => setIdioma(l)} title={l.toUpperCase()} className={pillLang(idioma === l)}>{l.toUpperCase()}</button>
      ))}
    </>
  );
}

function NavModeToggle({ navMode, setNavMode, onLogout }) {
  const { t } = useLanguage();
  const pill = (active) => `flex items-center justify-center w-8 h-8 rounded-md transition-colors ${active ? "bg-brand-purple text-white" : "text-vel-text-muted hover:text-vel-text hover:bg-vel-surface-alt"}`;
  return (
    <div className="fixed top-4 right-4 z-50 flex items-center gap-0.5 bg-vel-surface border border-vel-border rounded-lg shadow-lg p-1">
      <LanguageSwitcherPills />
      <span className="w-px h-5 bg-vel-border mx-0.5" />
      <button onClick={() => setNavMode("sidebar")} title={t("chrome.sidebar")} className={pill(navMode === "sidebar")}><PanelLeft size={15} /></button>
      <button onClick={() => setNavMode("icons")} title={t("chrome.icons")} className={pill(navMode === "icons")}><LayoutGrid size={15} /></button>
      <span className="w-px h-5 bg-vel-border mx-0.5" />
      <button onClick={onLogout} title={t("chrome.logout")} className="flex items-center justify-center w-8 h-8 rounded-md text-vel-text-muted hover:text-rose-400 hover:bg-rose-900/20 transition-colors"><LogOut size={15} /></button>
    </div>
  );
}

// Mesmo controle de "Sair" (+ idioma) da NavModeToggle, mas sozinho — usado
// na landing, que não tem o toggle sidebar/ícones (não existe tela ativa lá).
function LogoutButton({ onLogout }) {
  const { t } = useLanguage();
  return (
    <div className="fixed top-4 right-4 z-50 flex items-center gap-0.5 bg-vel-surface border border-vel-border rounded-lg shadow-lg p-1">
      <LanguageSwitcherPills />
      <span className="w-px h-5 bg-vel-border mx-0.5" />
      <button onClick={onLogout} title={t("chrome.logout")} className="flex items-center justify-center w-8 h-8 rounded-md text-vel-text-muted hover:text-rose-400 hover:bg-rose-900/20 transition-colors"><LogOut size={15} /></button>
    </div>
  );
}

export default function App() {
  const { t } = useLanguage();
  // view=null é a tela de entrada (landing) — mostrada ao abrir o app e ao
  // clicar no logo/"Início". Selecionar qualquer tela sai da landing.
  const [view, setView] = useState(null);
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const [usage, setUsage] = useState(lerUsoModulos);
  const appData = useAppData();

  // Mesma fonte usada pelo Dashboard/Finance Copilot — a landing não
  // recalcula indicador nenhum, só lê o Resumo Executivo já existente.
  const resumo = useMemo(
    () => construirResumoExecutivo({ entidades: appData.entidades, filtros: appData.filtros, parametros: appData.parametros }),
    [appData.entidades, appData.filtros, appData.parametros]
  );
  const saude = useMemo(() => calcularSaudeModulos(resumo), [resumo]);

  // Header: alertas e grupo atual — devem ficar ANTES de qualquer return
  // condicional para não violar as Rules of Hooks.
  const totalAlertas = useMemo(
    () => Object.values(saude).filter((s) => s === "red" || s === "amber").length,
    [saude]
  );
  const grupoAtual = useMemo(
    () => ICON_GROUPS.find((g) => g.ids.includes(view)),
    [view]
  );

  // Navegação instrumentada: toda troca de tela (landing, sidebar ou modo
  // ícones) conta como acesso ao módulo, para a ordenação adaptativa da landing.
  const irPara = (id) => {
    setUsage((atual) => {
      const proximo = { ...atual, [id]: (atual[id] || 0) + 1 };
      gravarUsoModulos(proximo);
      return proximo;
    });
    setView(id);
  };

  // Encerra a sessão autenticada (PasswordGate) e recarrega — mais simples e
  // robusto que tentar repropagar "trancado de novo" por props/estado: a
  // recarga garante que nenhum estado da sessão anterior sobra na tela.
  const sair = () => {
    limparSessaoDesbloqueio();
    window.location.reload();
  };

  if (!appData.loaded) {
    return <div className="min-h-screen bg-vel-bg flex items-center justify-center text-vel-text-muted text-sm">{t("chrome.carregando")}</div>;
  }

  if (view === null) {
    return (
      <LandingPage
        resumo={resumo}
        saude={saude}
        usage={usage}
        onSelect={irPara}
        onLogout={sair}
      />
    );
  }

  const navAtivo = NAV.find((n) => n.id === view);
  const tituloAtual = t(`nav.${navAtivo?.id ?? "governanca"}`);

  const conteudo = (
    <>
      <header className="border-b border-vel-border bg-vel-surface px-8 py-4 flex flex-col gap-3">
        <h1 className="text-vel-text font-semibold text-lg tracking-tight">{tituloAtual}</h1>
        <GlobalFilterBar filtros={appData.filtros} empresas={appData.entidades.empresas} unidades={appData.entidades.unidades} updateFiltros={appData.updateFiltros} mostrarPeriodo={!NAV_FATO.has(view)} />
      </header>

      {/* filter bar separada — linha própria abaixo do header */}
      <div className="border-b border-slate-200 bg-white px-6 py-2.5">
        <GlobalFilterBar filtros={appData.filtros} empresas={appData.entidades.empresas} unidades={appData.entidades.unidades} updateFiltros={appData.updateFiltros} mostrarPeriodo={!NAV_FATO.has(view)} />
      </div>

      <div className="p-8">
        {view === "governanca" && <GovernancaPage data={appData} />}
        {navAtivo && <navAtivo.Page data={appData} />}
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-vel-bg text-vel-text flex">
      <NavModeToggle navMode={navMode} setNavMode={setNavMode} onLogout={sair} />

      {navMode === "sidebar" && (
        <aside className="w-64 shrink-0 bg-vel-surface border-r border-vel-border flex flex-col">
          <div className="px-5 py-5 border-b border-vel-border">
            <button onClick={() => setView(null)} title={t("chrome.inicio")} className="flex items-center gap-2 text-left hover:opacity-80 transition-opacity">
              <div className="w-7 h-7 rounded bg-brand-purple flex items-center justify-center shrink-0"><Sparkles size={15} className="text-white" /></div>
              <div>
                <div className="text-vel-text font-semibold text-sm leading-none">{APP_NAME}</div>
                <div className="text-vel-text-sub text-[11px] mt-0.5">{t("chrome.subtitle")}</div>
              </div>
            </button>
            <div className="text-vel-text-muted text-[10px] mt-3 leading-snug">{t("chrome.tagline")}</div>
          </div>

          <SidebarNav view={view} irPara={irPara} saude={saude} expanded={sidebarExpanded} />

          <div className="px-5 py-4 border-t border-vel-border flex flex-col gap-2">
            <div className="flex items-center gap-2 text-[11px] text-vel-text-sub">
              <Save size={12} className={appData.savedFlash ? "text-brand-cyan" : "text-vel-text-muted"} />
              {appData.savedFlash ? t("chrome.salvo") : `${t("chrome.ultimaAtualizacao")}: ${appData.lastUpdated ? fmtDataHora(appData.lastUpdated) : "—"}`}
            </div>
            <div className="text-[10px] text-vel-text-muted leading-snug pt-1 border-t border-vel-border-light">{APP_DISCLAIMER}</div>
          </div>
        </aside>
      )}

      <main className="flex-1 min-w-0">
        {navMode === "icons" && (
          <div className="bg-vel-surface border-b border-vel-border px-8 py-3 flex items-center gap-2">
            <button onClick={() => setView(null)} title={t("chrome.inicio")} className="flex items-center gap-2 text-left hover:opacity-80 transition-opacity">
              <div className="w-7 h-7 rounded bg-brand-purple flex items-center justify-center shrink-0"><Sparkles size={15} className="text-white" /></div>
              <div>
                <div className="text-vel-text font-semibold text-sm leading-none">{APP_NAME}</div>
                <div className="text-vel-text-muted text-[10px] mt-0.5">{t("chrome.tagline")}</div>
              </div>
            </button>
          </div>
        )}

        {navMode === "icons" && <IconGridNav view={view} setView={irPara} saude={saude} usage={usage} />}

        {conteudo}
      </main>

      <FinanceCopilotWidget data={appData} />
    </div>
  );
}
