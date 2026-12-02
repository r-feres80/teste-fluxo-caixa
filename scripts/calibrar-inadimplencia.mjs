/**
 * calibrar-inadimplencia.mjs
 * Calibra inadimplência AR de e1 para a faixa 3–4% (meta CLAUDE.md).
 *
 * Lê o estado ATUAL de lancamentosImportados.json e aplica apenas
 * sobre os títulos alvo — nunca regenera a massa do zero.
 *
 * Estratégia:
 *   - Manter vencidos: s1379 (set/19), s1368 (out/01), s1399 (nov/08),
 *     s1452 (nov/26), s1694 (nov/27)  → R$7.164 vencido
 *   - Realizar 10 títulos restantes (nov/26 – dez/01) com dataPagamento
 *     modulada (Atrasado ~2–5 dias) → inadimp ≈ 3,04%
 *
 * Proteções:
 *   - Não toca lançamentos com observacao contendo "Gerado —"
 *   - Não toca lançamentos com situacao !== "Em aberto"
 */

import { readFileSync, writeFileSync } from 'fs';
import { execSync } from 'child_process';

const ARQUIVO = 'src/data/lancamentosImportados.json';

// IDs alvo: realizar esses 10 títulos
const IDS_REALIZAR = new Set([
  's1646', 's1459', 's1415', 's1590',
  's1608', 's1617', 's1366', 's1645',
  's1514', 's1385'
]);

// dataPagamento modulada por id: vencimento + N dias (atrasado, mas baixado)
// Modular dia a dia conforme CLAUDE.md — sem proporção fixa idêntica
const PAGAMENTOS = {
  s1646: '2026-11-28', // venc 26, pago +2d
  s1459: '2026-11-29', // venc 27, pago +2d
  s1415: '2026-12-01', // venc 28, pago +3d
  s1590: '2026-11-30', // venc 28, pago +2d
  s1608: '2026-12-02', // venc 28, pago +4d
  s1617: '2026-12-01', // venc 28, pago +3d
  s1366: '2026-12-02', // venc 29, pago +3d
  s1645: '2026-12-01', // venc 29, pago +2d
  s1514: '2026-12-02', // venc 30, pago +2d
  s1385: '2026-12-02', // venc dez01, pago +1d (Em dia/quase)
};

console.log('=== CALIBRAÇÃO DE INADIMPLÊNCIA ===\n');
console.log('--- BASELINE (antes) ---');
execSync('node scripts/verificar-massa-sintetica.mjs', { stdio: 'inherit' });

console.log('\n--- APLICANDO CALIBRAÇÃO ---');
const dados = JSON.parse(readFileSync(ARQUIVO, 'utf8'));

let alterados = 0;
let somaRealizado = 0;

for (const l of dados) {
  if (!IDS_REALIZAR.has(l.id)) continue;

  // Proteção: não toca "Gerado —"
  if (l.observacao?.includes('Gerado —')) {
    console.log(`  SKIP ${l.id}: observacao protegida`);
    continue;
  }

  // Proteção: só altera Em aberto
  if (l.situacao !== 'Em aberto') {
    console.log(`  SKIP ${l.id}: situacao=${l.situacao}`);
    continue;
  }

  const dataPag = PAGAMENTOS[l.id];
  if (!dataPag) {
    console.log(`  SKIP ${l.id}: sem dataPagamento mapeada`);
    continue;
  }

  l.situacao = 'Realizado';
  l.dataPagamento = dataPag;
  alterados++;
  somaRealizado += l.valor;
  console.log(`  OK ${l.id} venc=${l.dataVencimento} → pago=${dataPag} R$${l.valor.toFixed(2)}`);
}

writeFileSync(ARQUIVO, JSON.stringify(dados, null, 2));
console.log(`\nAlterados: ${alterados} títulos | R$${somaRealizado.toFixed(2)} realizados`);

console.log('\n--- VERIFICAÇÃO (depois) ---');
execSync('node scripts/verificar-massa-sintetica.mjs', { stdio: 'inherit' });
