\set ON_ERROR_STOP on
SET max_parallel_workers_per_gather = 0;
SET jit = off;
SET work_mem = '64kB';

CREATE UNLOGGED TABLE chamados AS
SELECT n AS id, CASE WHEN n % 40 = 0 THEN 'aberto' ELSE 'fechado' END AS status,
       DATE '2025-01-01' + (n % 365) AS criado_em
FROM generate_series(1, 100000) AS n;
ANALYZE chamados;
\o src/fixtures/chamados.json
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
SELECT id, criado_em FROM chamados WHERE status = 'aberto' AND criado_em >= DATE '2025-07-01';
\o
CREATE INDEX chamados_status_criacao_idx ON chamados (status, criado_em) INCLUDE (id);
VACUUM (ANALYZE) chamados;
\o src/fixtures/chamados-indice.json
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
SELECT id, criado_em FROM chamados WHERE status = 'aberto' AND criado_em >= DATE '2025-07-01';
\o

CREATE UNLOGGED TABLE pedidos AS
SELECT n AS id, 'fechado'::text AS status FROM generate_series(1,1000) AS n;
UPDATE pedidos SET status = 'pendente' WHERE id <= 3;
CREATE UNLOGGED TABLE itens_pedido AS
SELECT n AS id, (n-1)%1000+1 AS pedido_id FROM generate_series(1,4000) AS n;
CREATE INDEX itens_pedido_pedido_idx ON itens_pedido (pedido_id);
ANALYZE pedidos;
ANALYZE itens_pedido;
INSERT INTO itens_pedido SELECT 4000+n, (n-1)%3+1 FROM generate_series(1,1828) AS n;
\o src/fixtures/pedidos.json
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
SELECT i.id FROM pedidos p JOIN itens_pedido i ON i.pedido_id=p.id WHERE p.status='pendente';
\o

CREATE UNLOGGED TABLE eventos_auditoria AS
SELECT n AS id, TIMESTAMP '2025-01-01' + ((n*127)%100003)*INTERVAL '1 minute' AS ocorrido_em,
       repeat(md5(n::text), 3) AS evento FROM generate_series(1,48000) AS n;
ANALYZE eventos_auditoria;
\o src/fixtures/auditoria.json
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
SELECT id, ocorrido_em, evento FROM eventos_auditoria ORDER BY ocorrido_em DESC, id DESC;
\o
CREATE INDEX eventos_ordem_idx ON eventos_auditoria (ocorrido_em DESC, id DESC);
ANALYZE eventos_auditoria;
\o src/fixtures/auditoria-indice.json
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
SELECT id, ocorrido_em, evento FROM eventos_auditoria ORDER BY ocorrido_em DESC, id DESC;
\o

CREATE UNLOGGED TABLE documentos_normas AS
SELECT n AS id, n%50 AS categoria, repeat(md5(n::text), 4) AS titulo
FROM generate_series(1,80000) AS n;
CREATE UNLOGGED TABLE versoes_norma AS
SELECT n AS id, (n-1)%80000+1 AS documento_id FROM generate_series(1,120000) AS n;
CREATE INDEX documentos_categoria_idx ON documentos_normas (categoria);
ANALYZE documentos_normas;
ANALYZE versoes_norma;
SET enable_bitmapscan = off;
SET random_page_cost = 0.6;
\o src/fixtures/catalogo.json
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
SELECT d.titulo, v.id FROM documentos_normas d JOIN versoes_norma v ON v.documento_id=d.id
WHERE d.categoria=2 ORDER BY d.categoria;
\o
