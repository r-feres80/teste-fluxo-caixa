// Smoke e2e (Playwright). O webServer faz build + `vite preview`.
// A senha do PasswordGate vem SOMENTE de process.env.VITE_APP_PASSWORD
// (definida no ambiente do comando, nunca gravada em arquivo versionado).
import { defineConfig, devices } from "@playwright/test";
import fs from "node:fs";

const PORT = 4173;
// Usa o Chromium pré-instalado se o da versão do @playwright/test não existir.
const CHROMIUM_FALLBACK = "/opt/pw-browsers/chromium";
const launchOptions = fs.existsSync(CHROMIUM_FALLBACK) ? { executablePath: CHROMIUM_FALLBACK } : {};

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  outputDir: "qa-evidence/test-results",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    launchOptions,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, launchOptions } }],
  webServer: {
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    timeout: 180_000,
    reuseExistingServer: false,
  },
});
