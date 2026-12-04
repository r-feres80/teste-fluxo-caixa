# Notas de processo para builds de teste

## ⚠️ REGRA DE CURADORIA — Comparações com mês em andamento

**Origem (commit 473ed86 — nov/2026):** comparações percentuais (M/M, A/A, Acum.
YTD) calculadas sobre o mês corrente comparavam mês INCOMPLETO vs mês CHEIO
anterior — gerando distorções relevantes que induzem decisões erradas.

**Regras obrigatórias — aplicar em TODOS os cards e telas com comparativos:**

1. **Badge "em andamento":** sempre que o período selecionado = mês atual do
   sistema (`mesFiltro === mesAtualSistema && anoFiltro === anoAtualSistema`),
   exibir indicador visual ("em andamento") em TODOS os cards de comparação
   (M/M, A/A, Acum.) — nunca omitir silenciosamente.

2. **Acumulado YTD:** a comparação Acum. ano atual vs ano anterior DEVE usar
   o mesmo corte de período em ambos os lados — `Jan–MêsFiltro` do ano anterior,
   NUNCA o ano anterior completo (Jan–Dez). Usar filtro
   `dataPagamento.slice(5,7) <= mesFiltro + 1` no ano anterior.

3. **Gráfico anual:** nunca renderizar meses futuros no ano corrente —
   limitar `totalMeses = anoFiltro < anoAtualSistema ? 12 : mesAtualSistema + 1`.

4. **Linha Principal por cliente:** sempre calcular a conta dominante por
   maior R$ acumulado — NUNCA usar o primeiro lançamento encontrado (pode ser
   conta removida ou conta esporádica).

5. **Extensão obrigatória:** qualquer nova tela que implementar comparativos
   percentuais (DRE, Tesouraria, FP&A) herda essas mesmas regras desde o
   primeiro commit — não deixar para "ajustar depois".

**Variáveis de referência a manter no componente:**
```js
const anoAtualSistema = Number(hoje.slice(0, 4));
const mesAtualSistema = Number(hoje.slice(5, 7)) - 1; // 0-based
const mesEmAndamento  = mesFiltro === mesAtualSistema && anoFiltro === anoAtualSistema;
```

## Regra permanente — Prevenção de TDZ em componentes React

**Causa raiz (caso real — commit 2342e1d):** `const` declarada com `const`
dentro de um componente React e usada em `useMemo`/`useEffect`/`useCallback`
antes de ser declarada causam `ReferenceError: Cannot access 'X' before
initialization` em produção (minificador expõe o bug de Temporal Dead Zone
que o dev pode não ver em dev mode).

**Regra:** toda constante estática (arrays, objetos, strings, números fixos)
que for referenciada em qualquer hook (`useMemo`, `useEffect`, `useCallback`)
DEVE ser declarada em **escopo de módulo** (fora da função do componente),
nunca dentro do componente.

**Critério de revisão obrigatória antes do push:**
- Mudança que toca `useMemo`, `useEffect`, `useCallback` → acionar
  `revisor-qualidade` antes do commit.
- Mudança que reutiliza variável declarada dentro do componente em um hook
  → mover para escopo de módulo antes de prosseguir.
- Mudança só de estilo/layout sem lógica de hooks → commit direto é aceitável.

**Verificação automatizada disponível:** o script inline em `node -e "..."` em
CLAUDE.md (histórico de sessão) varre todos os `.jsx` em `src/pages/` e
reporta variáveis `UPPER_CASE` declaradas dentro do componente mas usadas em
hooks antes da declaração. Rodar antes de cada PR.

## Senha de acesso (PasswordGate) em builds de teste

O app é protegido por `src/components/PasswordGate.jsx`, gated pela env var
`VITE_APP_PASSWORD` (embutida no bundle em tempo de build — ver comentário no
próprio componente sobre a limitação de troca sem rebuild).

**Decisão do usuário (válida até ele informar o contrário):** todo build
gerado durante a fase de desenvolvimento/teste (dist.zip enviado pra ele
validar antes de produção) deve usar a senha de teste padrão:

```
VITE_APP_PASSWORD=cfo-teste-2026 npm run build
```

Não perguntar de novo a cada build — usar esse valor automaticamente sempre
que o pedido for "gera um build", "manda o zip pra eu ver/testar" etc.

Só parar de usar `cfo-teste-2026` quando o usuário informar explicitamente
uma senha definitiva de produção diferente — nesse caso, usar a senha nova
informada e considerar perguntar se o padrão de teste deve ser atualizado
também, ou se `cfo-teste-2026` continua valendo pros builds intermediários
até o próximo pedido de build "final"/produção.

## Regra permanente — Composição de Recebimento AR (Antecipado/Em
dia/Atrasado)

Toda vez que dado sintético de AR Realizado for gerado ou recalibrado
(preenchimento de gap em "Composição do Recebimento", regeneração de
massa sintética, ou qualquer script que crie/edite dataPagamento de
títulos de Entrada), seguir estas faixas — MODULADAS DIA A DIA, nunca
uma proporção fixa idêntica todo dia:

- Em dia: 65%-70% (maioria)
- Atrasado: 10%-15%
- Antecipado: o restante (~15%-25%)

Inadimplência (AR vencido ÷ AR em aberto): ~8,5% na massa demo
(decisão do Rodrigo em 04/12/2026, acima da meta de 4% de propósito,
poucos títulos, todos com até 45 dias de atraso, nada em +90 — aplicada
na carga por `calibrarAgingARDemo` em src/data/demoData.js). Antes era
3,0%-4,0%. Manter o perfil
consistente entre TODAS as empresas do dataset (não deixar uma empresa
com perfil de risco muito diferente da outra sem motivo de negócio
explícito).

Ao aplicar essa regra, sempre proteger de recalibração:
- Lançamentos do cenário de aperto de tesouraria (Impostos/Folha com
  vencimento marcado especificamente pra criar os vales de caixa já
  validados)
- Lançamentos marcados com observacao contendo "Gerado —" (rastro de
  preenchimento de gap já feito)

Antes de aplicar, rode scripts/verificar-massa-sintetica.mjs pra saber
o estado atual por empresa, e depois de aplicar, rode de novo e
reporte a comparação antes/depois — nunca presuma que a calibração
anterior ainda vale sem checar.

## Regra permanente — Hábito de verificação em scripts de calibração

Nasceu de um caso real (commit b40012d): um script de recalibração de
inadimplência mexeu em dataPagamento de forma mais ampla do que o
necessário e, como efeito colateral não previsto (não intencional,
não percebido antes do commit), derrubou um dia inteiro de
"Composição do Recebimento" e zerou parte do "Previsto p/ hoje" —
calibrações de rodadas anteriores que ninguém tinha pedido pra mexer.
Corrigido no comando seguinte (restaurar-e-prevenir), que também
criou a seção "Invariantes de calibração" em
scripts/verificar-massa-sintetica.mjs pra pegar esse tipo de coisa
ANTES do commit, não depois que o usuário reportar que algo sumiu.

Daqui pra frente, todo script de recalibração de dado
(`scripts/*.mjs` que edita `lancamentosImportados.json` ou
`demoData.js`) segue este hábito:

1. Roda `node scripts/verificar-massa-sintetica.mjs` ANTES de editar
   qualquer coisa — esse é o baseline, incluindo a seção de
   Invariantes de calibração.
2. Aplica a mudança.
3. Roda `node scripts/verificar-massa-sintetica.mjs` de novo DEPOIS —
   compara com o baseline.
4. Se aparecer "⚠️ REGRESSÃO DETECTADA" na seção de Invariantes que
   NÃO for a mudança pretendida daquele comando específico, o script
   PARA e reporta o achado antes de commitar — não commita "torcendo
   pra estar certo". Investiga a causa raiz (qual parte do script
   mexeu no que não devia) antes de decidir se corrige o script ou
   se pede confirmação ao usuário.
5. Todo script de calibração começa lendo o estado ATUAL do arquivo
   (nunca uma cópia local antiga, nunca regenera a massa do zero) e
   aplica a mudança em cima dele — documentar isso num comentário no
   topo do próprio script.

## Regra permanente — Sweep automático de caixa (Modelo B)

Comando sweep-automatico-b: o sweep de caixa (varrer saldo de conta
líquida acima do Caixa Mínimo Operacional pra Aplicação) dispara
sozinho 1x/dia, na virada de data real (nunca em runtime além disso —
nunca a cada reload/render dentro do mesmo dia), sempre logado em
`entidades.sweepLog` com trilha de auditoria completa (data/hora,
valor, contas de origem/destino, mínimo vigente). Gatilho em
`useAppData.js`; cálculo puro reaproveitado de
`financial-engine/sweepCaixa.js` (mesma lógica do script manual
`scripts/varredura-caixa-aplicacao.mjs`, que continua existindo à
parte pra execução avulsa).

sweepLog sobrevive a "Limpar Base" (é trilha de auditoria, não dado
transacional descartável) — só "Resetar Tudo" apaga. Isso inclui
sobreviver à regeneração automática de base demo "obsoleta" (quando
`origemBase === "demo"` e o dia mudou desde a última carga) — achado
real desta rodada: sem esse cuidado, cada virada de dia apagava o
sweepLog inteiro e recomeçava do zero, porque essa regeneração foi
pensada originalmente só pra manter texto/data relativa da demo
"fresca", sem saber que o sweep agora também vive nessa mesma base.

Alerta "Sweep executado: R$X → Aplicação (data)" aparece em Alertas
Executivos com severidade "Informativa" (não é risco) só no dia em
que o sweep de fato varreu algo — dias "sem excedente" ficam só no
log, sem alerta no Dashboard.

**"Limpar Base" preserva sweepLog x "Carregar Dados Demonstrativos"
limpa sweepLog — não confundir os dois (comando
fix-sweeplog-carregar-demo):**
- "Limpar Base" preserva sweepLog porque mantém a MESMA linha de
  dados (só reseta transacional) — o log continua descrevendo
  fielmente o que aconteceu com aquele cenário.
- "Carregar Dados Demonstrativos" **limpa** sweepLog (e os
  lançamentos `SWEEP-*` associados) porque SUBSTITUI o cenário
  inteiro por um novo baseline calibrado — um log referenciando saldo
  de um cenário que acabou de deixar de existir não é auditoria
  válida, é lixo. `demoFresco()` já devolve `sweepLog: []` nesse
  fluxo. "Resetar Tudo" também limpa (sempre limpou).
- Achado real desta rodada: limpar o log sozinho não bastava — o
  guard de "já rodei hoje" do sweep (`sweepChecadoParaRef`, uma trava
  só de double-invoke do React.StrictMode dentro do MESMO render) não
  se resetava quando o cenário mudava no meio da sessão, então o
  sweep ficava "travado" sem rodar de novo até um reload de página —
  saldo recém-recalibrado ficava visivelmente sem sweep por um tempo
  indeterminado. `carregarDemo`, `limparBase` e `resetarTudo` agora
  resetam esse ref também, pra o sweep poder reavaliar e disparar de
  novo na mesma sessão, sem exigir reload.

## Coordenação dos funcionários de IA

A sessão principal do Claude Code é o coordenador do projeto. Os subagentes são especialistas sob demanda, não executores autônomos.

### Fluxo obrigatório
1. **Requisitos financeiros:** consultar `esqueletofinanceiro.md` como referência principal do modelo de dados e `CLAUDE.md` para regras permanentes. Acionar `especialista-financeiro` quando houver dúvida ou impacto sobre regras de negócio.
2. **Planejamento:** avaliar arquivos afetados, dependências, riscos e critérios de aceitação antes de implementar mudanças relevantes. Acionar `cto` para planejamento técnico, decisões de arquitetura e revisão do plano quando necessário (o `cto` não implementa).
3. **Desenvolvimento:** executar somente o escopo autorizado, preferindo alterações pequenas e verificáveis. Quando delegado, a implementação e os testes autorizados ficam com o `desenvolvedor`, que não aprova sozinho a própria entrega.
4. **Validação:** executar os testes pertinentes e depois acionar `revisor-qualidade` para uma revisão independente, somente leitura.
5. **Conclusão:** apresentar o que mudou, verificações executadas, problemas encontrados e pendências antes de solicitar autorização para a próxima etapa.

O agente `arquiteto-desenvolvedor` está descontinuado (legado); não acioná-lo. Usar `cto` e `desenvolvedor` no lugar dele.

### Limites operacionais
- Usar no máximo um subagente por vez, considerando o notebook com 8 GB de RAM.
- Não iniciar agentes em paralelo, não delegar recursivamente e não usar swarm ou hive-mind.
- Não utilizar `agent_spawn` ou `agent_execute` do Ruflo neste fluxo inicial.
- Não instalar dependências, alterar variáveis secretas, fazer commit, push ou deploy sem autorização expressa.
- Não corrigir testes ou indicadores apenas para eliminar alertas; investigar a causa raiz.
- Não acessar arquivos fora de `D:\MiniERP` sem autorização.
- Não criar sistemas de memória adicionais. Usar a documentação do projeto como referência persistente.

### Prioridade atual
Restaurar o Mini ERP existente na Vercel por meio de uma implantação de pré-visualização validada, antes de promover a versão para produção. A regressão relacionada às datas fixas dos dados demonstrativos permanece como pendência a ser tratada posteriormente.

## Backlog — Engine de Geração Automática (P-ENGINE)

### P-ENGINE-1: Geração automática de Contas a Pagar (AP)
Gerar lançamentos de AP automaticamente a partir de:
- Contratos de fornecimento recorrentes (mensalidade, aluguel, serviços fixos)
- Regra: dia de vencimento + valor + fornecedor + conta gerencial
- Trigger: virada de mês ou on-demand
- Proteger lançamentos gerados com flag `geradoAutomaticamente: true` + rastro em `observacao`

### P-ENGINE-2: Geração automática de Contas a Receber (AR)
Gerar lançamentos de AR automaticamente a partir de:
- Contratos de clientes recorrentes (já modelados em FaturamentoPage como RECORRENCIAS_DEMO)
- Regra: dia de emissão + valor + cliente + conta gerencial
- Trigger: virada de mês ou on-demand

### P-ENGINE-3: Geração automática de Faturamento (NF/Cobrança)
Engine completa já prototipada em FaturamentoPage (seção "Faturamento Recorrente — Contratos Ativos"):
- Transformar RECORRENCIAS_DEMO em estrutura persistida no dataset
- Ao gerar: criar lançamento AR + marcar como "Aguardando pagamento"
- Integração futura: emissão de NF-e via API (escopo fora do MVP)

### Escopo conjunto (P-ENGINE-1/2/3)
- UI de cadastro de contratos recorrentes (AP e AR) com campos: descrição, valor, dia, fornecedor/cliente, conta gerencial, ativo/inativo
- Preview "próximas emissões" antes de confirmar geração
- Histórico de execuções com data/hora, qtd lançamentos criados, valor total
- Proteção: nunca regerar lançamento do mesmo contrato no mesmo mês/período

## Backlog — Faturamento (P-FAT)

### P-FAT-1: Card faturamento total acumulado (todos os meses)
- Card/painel em FaturamentoPage mostrando faturamento mês a mês do ano selecionado
- Total acumulado YTD em destaque

### P-FAT-2: Card comparativo Ano/Mês anterior
- Comparativo mês selecionado vs mesmo mês do ano anterior (R$ e %)
- Comparativo YTD atual vs YTD mesmo período ano anterior
- Indicador visual de crescimento/queda

## Backlog — DRE Gerencial (P-DRE)

### P-DRE-1: DRE Gerencial por período
- Estrutura: Receita Bruta → Deduções → Receita Líquida → CMV → Lucro Bruto → Despesas Operacionais → EBITDA → Resultado Líquido
- Dados já existentes no dataset cobrem ~80% do DRE (receita, impostos, folha, despesas fixas/variáveis)
- Comparativo: Realizado vs Orçado vs Mês anterior vs Mesmo mês ano anterior
- Visão por empresa e consolidada

### P-DRE-2: Linha CMV (dependência P-ESTOQUE-1)
- CMV = Estoque Inicial + Compras de MP − Estoque Final
- Sem CMV não há Lucro Bruto — bloqueia análise de margem por linha de produto
- Implementar após módulo de Estoque

## Backlog — Estoque e CMV (P-ESTOQUE)

### P-ESTOQUE-1: Módulo de Estoque
- Movimentação: Entrada (compra MP/produto acabado) · Saída (venda/baixa) · Saldo atual
- Campos mínimos: produto, linha, unidade (L, kg, un), quantidade, custo unitário, data
- Integração AP: compra de MP gera lançamento de saída no caixa automaticamente
- Integração Faturamento: venda gera baixa no estoque
- CMV calculado automaticamente por período → alimenta P-DRE-2

### P-ESTOQUE-2: Margem por linha de produto
- Com CMV disponível: Receita por linha − CMV por linha = Margem Bruta por linha
- Visão de rentabilidade: Tintas Industriais vs Imobiliárias vs Vernizes etc.
- Decisão estratégica: mix de produto por margem

**Decisão arquitetural (19/11/2026):** construir P-DRE-1 antes do módulo de estoque,
pois 80% do DRE já tem dados disponíveis. CMV entra na segunda fase com P-ESTOQUE-1.
