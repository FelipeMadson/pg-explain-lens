# PG Explain Lens

Explorador visual de planos PostgreSQL. Cole a saída JSON de `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` para navegar pelas operações, inspecionar cardinalidade e buffers e comparar duas execuções. A análise roda inteiramente no navegador.

![Exploração desktop](docs/screenshots/01-explorar-desktop.png)

## Use na sua máquina

```sh
npm ci
npm run dev
```

Abra o endereço indicado pelo Vite. O projeto inclui cinco cenários registrados em PostgreSQL 16.14 com dados sintéticos. Os pares de chamados e auditoria permitem conferir a consulta e o índice usados nas medições.

![Comparação desktop](docs/screenshots/02-comparacao-desktop.png)

- As setas percorrem e expandem a árvore. Use `/` para filtrar, `f` para saltar ao gargalo, `c` para comparar e `?` para abrir a ajuda.
- O tempo inclusivo usa a média do PostgreSQL multiplicada pelas iterações. O exclusivo desconta os filhos diretos e tem limite inferior zero. Execução paralela e arredondamento tornam a divisão aproximada.
- A comparação de I/O usa leituras compartilhadas mais escritas temporárias no nó raiz. Buffers são inclusivos. A rodada local pode ter cache aquecido, portanto uma redução de tempo pode ocorrer com delta zero nessa métrica.
- Contagens por operação usam as médias arredondadas do PostgreSQL multiplicadas por iterações. Resultados sem `ANALYZE` preservam custos e estimativas disponíveis.

## Reprodução e verificação

O script [scripts/cenarios.sql](scripts/cenarios.sql) cria tabelas descartáveis. Rode a partir da raiz com `psql -X -qAt -d banco_descartavel -f scripts/cenarios.sql`. As medições vão variar conforme ambiente e cache. O cenário de catálogo usa parâmetros locais de planejamento para observar a combinação de hash em lotes e busca por índice.

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

O workflow de GitHub Pages compila com a base `/pg-explain-lens/`.

![Exploração a 390 px](docs/screenshots/03-mobile.png)
