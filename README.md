# PG Explain Lens

[![GitHub Pages](https://github.com/FelipeMadson/pg-explain-lens/actions/workflows/pages.yml/badge.svg)](https://github.com/FelipeMadson/pg-explain-lens/actions/workflows/pages.yml)

Explorador visual de planos do PostgreSQL. Cole a saída de `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` e navegue pela árvore de operações em vez de ler o JSON aninhado na mão: tempo exclusivo e total por nó, buffers, erro de cardinalidade e um detector de gargalos determinístico. A análise roda inteiramente no navegador.

Demo: https://felipemadson.github.io/pg-explain-lens/

![Exploração desktop](docs/screenshots/01-explorar-desktop.png)

## O problema

`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` é a fonte de verdade sobre o que o planejador decidiu e o que de fato aconteceu em execução, mas o JSON é profundamente aninhado e cada nó mistura tempo acumulado dos filhos, estimativas de linhas e contadores de buffer em um único objeto plano. Ler isso em texto significa somar filhos manualmente para achar o tempo exclusivo de um nó, ou perder o nó que realmente concentra o custo da consulta.

## Funcionalidades

- **Árvore com tempo exclusivo vs. total.** Cada nó mostra quanto tempo foi gasto nele mesmo, descontando os filhos diretos (limite inferior zero), e quanto tempo o nó e sua subárvore consumiram no total.
- **Detector de gargalos determinístico.** Um conjunto fixo de regras (`src/lib/diagnostics.ts`) sinaliza padrões conhecidos sem inventar sugestões de índice para qualquer JSON arbitrário: varredura sequencial com alto descarte de linhas e peso relevante no tempo total; erro de cardinalidade estimada ≥ 10x; ordenação que foi para disco; hash join em múltiplos lotes; nested loop com laço interno repetido 100+ vezes e peso relevante no tempo.
- **Comparação Antes/Depois.** Dois planos lado a lado com os deltas de tempo e de buffers (leituras compartilhadas + escritas temporárias) entre as duas execuções.
- **Atalhos de teclado** para navegar a árvore, filtrar, saltar ao gargalo e alternar o modo de comparação sem tirar as mãos do teclado.
- **Proteção contra payloads extremos.** O parser rejeita entradas com mais de 2.097.152 caracteres, árvores com mais de 64 níveis de profundidade ou mais de 2.000 nós, antes de tentar renderizar qualquer coisa.

![Comparação desktop](docs/screenshots/02-comparacao-desktop.png)

No exemplo acima, adicionar `eventos_ordem_idx` troca uma ordenação em disco (`Sort`, 38,206 ms) por um `Index Scan` (10,47 ms): o tempo de execução cai de 53,892 ms para 11,791 ms e os blocos lidos mais os temporários escritos caem de 2.340 para 185.

![Exploração a 390 px](docs/screenshots/03-mobile.png)

## Atalhos de teclado

| Tecla | Ação |
| --- | --- |
| `↑` / `↓` | Percorrer os nós visíveis |
| `←` / `→` | Recolher, expandir ou visitar ramos |
| `/` | Filtrar operações |
| `f` | Ir ao gargalo de maior tempo exclusivo |
| `c` | Alternar comparação Antes/Depois |
| `?` | Abrir ou fechar a janela de atalhos |
| `Esc` | Fechar a janela aberta |

Os atalhos de tecla única (`/`, `f`, `c` e `?`) podem ser desativados na janela de atalhos; a preferência fica salva no navegador (`localStorage`).

## Limitações

- Aceita apenas `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)`. A saída em texto não é interpretada.
- O parser rejeita entradas com mais de 2.097.152 caracteres, 64 níveis de profundidade ou 2.000 nós.
- Os tempos exclusivos são aproximados, especialmente em planos paralelos.
- O detector de gargalos usa um conjunto fixo de regras; ele aponta onde investigar, não prescreve índices.

## Acessibilidade

- A árvore segue o padrão `tree`/`treeitem` do WAI-ARIA, com navegação por setas, `Home` e `End`.
- Cada nó é descrito por tempo exclusivo/total e linhas reais/estimadas, e a severidade de um alerta é indicada por texto e símbolo (`!` média, `!!` alta), não só por cor.
- O carregamento de um plano é anunciado em uma região de status.
- Os atalhos de tecla única podem ser desativados (WCAG 2.1.4) e não disparam quando o foco está em um campo de texto.
- Ainda não há auditoria com leitores de tela nem verificação automatizada de contraste; relatos são bem-vindos.

## Licença

[MIT](LICENSE).

## Arquitetura

A lógica de domínio vive em `src/lib` (`planParser.ts`, `planAnalyzer.ts`, `diagnostics.ts`, `examples.ts`): funções puras, sem dependência de UI, cobertas pelos testes em `src/lib/plans.test.ts`. A camada de interface (`src/App.tsx` e `src/components`) é React e consome apenas o resultado dessas funções — nenhuma regra de diagnóstico ou de parsing vive nos componentes.

## Como rodar localmente

```sh
npm ci
npm run dev
```

Abra o endereço indicado pelo Vite. O projeto inclui cinco cenários com dados sintéticos registrados em PostgreSQL 16.14 (ver `src/lib/examples.ts` e os fixtures em `src/fixtures`); os pares de chamados e auditoria permitem conferir a consulta e o índice usados em cada medição.

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

O build para GitHub Pages usa a base `/pg-explain-lens/` (`GITHUB_PAGES=true npm run build`).

## Como os cenários foram medidos

Os planos em `src/fixtures` vêm do script [`scripts/cenarios.sql`](scripts/cenarios.sql), executado em um banco descartável:

```sh
psql -X -qAt -d banco_descartavel -f scripts/cenarios.sql
```

O script cria tabelas `UNLOGGED` com dados gerados por `generate_series`, desliga paralelismo e JIT e fixa `work_mem` em 64 kB para manter as medições reproduzíveis, e grava cada `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` direto em um arquivo com `\o`. O cenário de chamados e o de auditoria rodam a mesma consulta antes e depois de criar um índice, para alimentar o modo de comparação; o cenário de catálogo força parâmetros locais de planejamento (`enable_bitmapscan`, `random_page_cost`) para observar a combinação de hash em lotes com busca por índice. As medições variam conforme ambiente e estado do cache do sistema operacional e do PostgreSQL.
