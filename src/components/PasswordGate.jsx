import React, { useState } from "react";
import { Sparkles, AlertTriangle } from "lucide-react";
import { APP_NAME, APP_TAGLINE } from "../config/appConfig.js";

// ---------------------------------------------------------------------
// REMENDO TEMPORÁRIO — proteção por senha única e compartilhada (não é
// autenticação por usuário). Deve ser removido/substituído inteiro quando
// a migração para Supabase (login real, por usuário) acontecer.
// A senha vem de VITE_APP_PASSWORD (embutida no bundle em tempo de build).
// ---------------------------------------------------------------------

const SENHA_CONFIGURADA = import.meta.env.VITE_APP_PASSWORD;
const CHAVE_SESSAO = "cfo-fi-v2-unlocked";

function jaDesbloqueadoNestaSessao() {
  try { return window.sessionStorage.getItem(CHAVE_SESSAO) === "1"; }
  catch { return false; }
}
function marcarDesbloqueado() {
  try { window.sessionStorage.setItem(CHAVE_SESSAO, "1"); }
  catch {}
}
export function limparSessaoDesbloqueio() {
  try { window.sessionStorage.removeItem(CHAVE_SESSAO); }
  catch {}
}

export default function PasswordGate({ children }) {
  const [desbloqueado, setDesbloqueado] = useState(jaDesbloqueadoNestaSessao);
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState(false);

  if (desbloqueado) return children;

  const semSenhaConfigurada = !SENHA_CONFIGURADA;

  const tentar = (e) => {
    e.preventDefault();
    if (semSenhaConfigurada) return;
    if (senha === SENHA_CONFIGURADA) { marcarDesbloqueado(); setDesbloqueado(true); }
    else setErro(true);
  };

  return (
    // h-screen + overflow-hidden e o robô em flex-1/min-h-0: a tela de login
    // inteira cabe na viewport sem rolagem em qualquer altura de monitor (o
    // notebook do usuário é 1366x768, onde o layout antigo cortava o robô).
    // O robô encolhe pra ocupar só o espaço que sobra; object-contain mantém
    // a proporção. Não trocar por altura fixa — volta a estourar em tela baixa.
    <div
      className="h-screen overflow-hidden flex items-center justify-center px-4 py-6"
      style={{ background: "linear-gradient(160deg, #a78bfa 0%, #60a5fa 55%, #67e8f9 100%)" }}
    >
      <div className="w-full max-w-sm h-full flex flex-col items-center justify-center gap-5">
        {/* Header */}
        <div className="flex flex-col items-center gap-2 text-center shrink-0">
          <div
            className="w-16 h-16 rounded-3xl flex items-center justify-center"
            style={{
              background: "rgba(255,255,255,0.2)",
              backdropFilter: "blur(8px)",
              boxShadow: "0 8px 32px rgba(0,0,0,0.2)",
            }}
          >
            <Sparkles size={30} className="text-white" />
          </div>
          <div className="text-white font-extrabold text-2xl tracking-tight">{APP_NAME}</div>
          <div className="text-white/70 text-sm">{APP_TAGLINE}</div>
        </div>

        {/* Form card */}
        <div
          className="w-full rounded-2xl p-5 flex flex-col gap-3 shrink-0"
          style={{
            background: "rgba(255,255,255,0.15)",
            backdropFilter: "blur(16px)",
            border: "1px solid rgba(255,255,255,0.3)",
            boxShadow: "0 8px 40px rgba(0,0,0,0.2)",
          }}
        >
          {semSenhaConfigurada ? (
            <div className="flex items-start gap-2 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded px-3 py-2">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <span>Senha de acesso não configurada (VITE_APP_PASSWORD ausente neste build). Contate quem administra o projeto.</span>
            </div>
          ) : (
            <form onSubmit={tentar} className="flex flex-col gap-3">
              <input
                type="password"
                autoFocus
                value={senha}
                onChange={(e) => { setSenha(e.target.value); setErro(false); }}
                placeholder="Senha de acesso"
                className="w-full px-4 py-3 rounded-xl text-base outline-none"
                style={{
                  background: "rgba(255,255,255,0.9)",
                  border: erro ? "2px solid #f43f5e" : "2px solid transparent",
                  color: "#1e293b",
                  fontSize: "1rem",
                }}
              />
              {erro && <span className="text-xs text-rose-200 -mt-2">Senha incorreta.</span>}
              <button
                type="submit"
                className="w-full py-3 rounded-xl text-base font-bold transition-all duration-150 hover:scale-[1.02] active:scale-[0.98]"
                style={{
                  background: "rgba(255,255,255,0.95)",
                  color: "#0a6cff",
                  boxShadow: "0 4px 16px rgba(0,0,0,0.15)",
                }}
              >
                Entrar
              </button>
            </form>
          )}
        </div>

        {/* Robot — flex-1/min-h-0 faz ele encolher pro espaço que sobra */}
        <img
          src="/cfobot.png"
          alt="CFO Bot"
          className="flex-1 min-h-0 w-auto max-w-full object-contain"
          style={{ maxHeight: 420, filter: "drop-shadow(0 8px 28px rgba(0,0,0,0.2))" }}
        />

        <p className="text-white/40 text-xs text-center shrink-0">
          Proteção temporária — substituída por autenticação Supabase em breve.
        </p>
      </div>
    </div>
  );
}
