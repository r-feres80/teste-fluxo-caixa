// Smoke e2e: desbloqueia o PasswordGate e percorre as telas principais,
// falhando em qualquer console.error ou pageerror.
import { test, expect } from "@playwright/test";

const SENHA = process.env.VITE_APP_PASSWORD;

const TELAS = [
  { slug: "dashboard", label: "Dashboard Executivo" },
  { slug: "forecast", label: "Forecast" },
  { slug: "cenarios", label: "Cenários" },
  { slug: "aplicacoes-financeiras", label: "Aplicações Financeiras" },
  { slug: "orcado-realizado", label: "Orçado x Realizado" },
  { slug: "inadimplencia", label: "Inadimplência" },
];

test("smoke: login + telas principais sem erro de console", async ({ page }) => {
  test.skip(!SENHA, "VITE_APP_PASSWORD não definida no ambiente");
  const erros = [];
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const url = msg.location()?.url ?? "";
    // Única exceção: o browser pede /favicon.ico sozinho e o app não tem
    // favicon (index.html não declara um). Não é erro do app.
    if (/\/favicon\.ico$/.test(url) && /404/.test(msg.text())) return;
    erros.push(`console.error: ${msg.text()} ${url}`);
  });
  page.on("pageerror", (err) => erros.push(`pageerror: ${err.message}`));
  page.on("response", (r) => { if (r.status() >= 400) erros.push(`HTTP ${r.status()}: ${r.url()}`); });

  await page.goto("/");
  await page.getByPlaceholder("Senha de acesso").fill(SENHA);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByPlaceholder("Senha de acesso")).toHaveCount(0);
  await page.screenshot({ path: "qa-evidence/00-landing.png", fullPage: true });

  // Landing → Dashboard (pílula do grupo "Visão Geral")
  await page.getByText(TELAS[0].label, { exact: true }).first().click();
  const sidebar = page.locator("aside");
  await expect(sidebar).toBeVisible();

  // Carrega a massa demo para validar as telas COM dados (não só renderização).
  page.on("dialog", (d) => d.accept());
  await sidebar.getByText("Governança").first().click();
  await page.getByRole("button", { name: /Carregar Dados Demonstrativos/ }).click();
  await page.waitForTimeout(1500);

  for (const [i, tela] of TELAS.entries()) {
    await sidebar.getByRole("button", { name: tela.label, exact: true }).click();
    const breadcrumb = page.locator("header span.font-semibold");
    await expect(breadcrumb).toHaveText(tela.label);
    // a página precisa ter conteúdo renderizado abaixo do header
    const conteudo = page.locator("div.p-8").first();
    await expect(conteudo).not.toBeEmpty();
    await page.waitForTimeout(600); // animações/recharts
    await page.screenshot({ path: `qa-evidence/${String(i + 1).padStart(2, "0")}-${tela.slug}.png`, fullPage: true });
    expect(erros, `Erros em ${tela.label}:\n${erros.join("\n")}`).toEqual([]);
  }
});
