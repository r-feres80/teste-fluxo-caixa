import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  build: { outDir: "dist", sourcemap: false },
  // Vitest: só testes unitários do engine. e2e/ é do Playwright.
  test: {
    include: ["src/**/*.test.{js,jsx}"],
    environment: "node",
  },
});
