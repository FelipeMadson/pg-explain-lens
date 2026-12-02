import chamados from '../fixtures/chamados.json'
import chamadosIndice from '../fixtures/chamados-indice.json'
import pedidos from '../fixtures/pedidos.json'
import auditoria from '../fixtures/auditoria.json'
import auditoriaIndice from '../fixtures/auditoria-indice.json'
import catalogo from '../fixtures/catalogo.json'
import { parsePlan, type QueryPlan } from './planParser'

export type Example = { title: string; operation: string; plan: QueryPlan }

function example(title: string, operation: string, raw: unknown): Example {
  return { title, operation, plan: parsePlan(JSON.stringify(raw)) }
}

export const examples = [
  example('Chamados em aberto', 'Seq Scan', chamados),
  example('Itens de pedidos', 'Nested Loop', pedidos),
  example('Eventos de auditoria', 'Sort em disco', auditoria),
  example('Catálogo de normas', 'Hash Join', catalogo),
  example('Chamados com índice', 'Index Only Scan', chamadosIndice),
]
const auditIndex = example('Auditoria com índice', 'Index Scan', auditoriaIndice)

export const pairs = [
  {
    title: 'Chamados em aberto',
    before: examples[0],
    after: examples[4],
    sql: "SELECT id, criado_em\nFROM chamados\nWHERE status = 'aberto'\n  AND criado_em >= DATE '2025-07-01';",
    index: 'CREATE INDEX chamados_status_criacao_idx\nON chamados (status, criado_em) INCLUDE (id);',
  },
  {
    title: 'Eventos de auditoria',
    before: examples[2],
    after: auditIndex,
    sql: 'SELECT id, ocorrido_em, evento\nFROM eventos_auditoria\nORDER BY ocorrido_em DESC, id DESC;',
    index: 'CREATE INDEX eventos_ordem_idx\nON eventos_auditoria (ocorrido_em DESC, id DESC);',
  },
]
