import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PlanTree } from './PlanTree'
import { analyzePlan } from '../lib/planAnalyzer'
import { parsePlan } from '../lib/planParser'

afterEach(cleanup)

// Raiz -> A (-> A1, A2) e B. A1 tem erro de cardinalidade (alta); B tem hash em lotes (média).
const plan = parsePlan(JSON.stringify({ Plan: {
  'Node Type': 'Nested Loop', 'Actual Total Time': 20, 'Actual Rows': 5, 'Plan Rows': 5, 'Actual Loops': 1,
  Plans: [
    { 'Node Type': 'Sort', 'Actual Total Time': 10, 'Actual Rows': 5, 'Plan Rows': 5, 'Actual Loops': 1,
      Plans: [
        { 'Node Type': 'Seq Scan', 'Relation Name': 'pedidos', 'Actual Total Time': 4, 'Actual Rows': 1000, 'Plan Rows': 10, 'Actual Loops': 1 },
        { 'Node Type': 'Index Scan', 'Index Name': 'itens_idx', 'Actual Total Time': 2, 'Actual Rows': 5, 'Plan Rows': 5, 'Actual Loops': 1 },
      ] },
    { 'Node Type': 'Hash', 'Actual Total Time': 3, 'Actual Rows': 7, 'Plan Rows': 7, 'Actual Loops': 1, 'Hash Batches': 4 },
  ],
} }))
const analysis = analyzePlan(plan)

function Harness() {
  const [selected, setSelected] = useState('1')
  return <PlanTree analysis={analysis} selected={selected} onSelect={setSelected} jumpRequest={null} />
}

const item = (name: string | RegExp) => screen.getByRole('treeitem', { name })

describe('PlanTree', () => {
  it('percorre os nós visíveis com setas, Home e End', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    item('Nested Loop').focus()
    await user.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(item('Sort'))
    await user.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(item(/Seq Scan/))
    await user.keyboard('{ArrowUp}')
    expect(document.activeElement).toBe(item('Sort'))
    await user.keyboard('{End}')
    expect(document.activeElement).toBe(item('Hash'))
    await user.keyboard('{Home}')
    expect(document.activeElement).toBe(item('Nested Loop'))
    expect(item('Nested Loop').getAttribute('aria-selected')).toBe('true')
  })

  it('recolhe e expande com ArrowLeft/ArrowRight e volta ao pai', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const sort = item('Sort')
    sort.focus()
    expect(sort.getAttribute('aria-expanded')).toBe('true')
    await user.keyboard('{ArrowLeft}')
    expect(sort.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('treeitem', { name: /Seq Scan/ })).toBeNull()
    await user.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(item('Hash'))
    await user.keyboard('{ArrowLeft}')
    expect(document.activeElement).toBe(item('Nested Loop'))
    sort.focus()
    await user.keyboard('{ArrowRight}')
    expect(sort.getAttribute('aria-expanded')).toBe('true')
    await user.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(item(/Seq Scan/))
    await user.keyboard('{ArrowLeft}')
    expect(document.activeElement).toBe(sort)
  })

  it('recolhe e expande pelo botão do nó', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const sort = item('Sort')
    await user.click(within(sort).getAllByRole('button', { name: 'Recolher nó', hidden: true })[0])
    expect(sort.getAttribute('aria-expanded')).toBe('false')
    await user.click(within(sort).getByRole('button', { name: 'Expandir nó', hidden: true }))
    expect(sort.getAttribute('aria-expanded')).toBe('true')
  })

  it('descreve tempos e linhas no nó acessível', () => {
    render(<Harness />)
    expect(item('Sort').getAttribute('aria-describedby')).toContain('metrics-1.1')
    expect(document.getElementById('metrics-1.1')?.textContent)
      .toMatch(/Tempo exclusivo 4 ms, total 10 ms\. Linhas reais 5, estimadas 5\./)
    expect(document.getElementById('metrics-1.1.1')?.textContent)
      .toMatch(/total 4 ms\. Linhas reais 1\.000, estimadas 10\./)
  })

  it('diferencia severidade por texto e símbolo, não só por cor', () => {
    render(<Harness />)
    const alta = item(/Seq Scan/)
    const media = item('Hash')
    expect(alta.querySelector('.node-flag')?.textContent).toBe('!!')
    expect(media.querySelector('.node-flag')?.textContent).toBe('!')
    expect(document.getElementById('flag-1.1.1')?.textContent).toMatch(/Atenção alta: Erro severo de cardinalidade/)
    expect(document.getElementById('flag-1.2')?.textContent).toMatch(/Atenção média: Hash em múltiplos lotes/)
    expect(alta.getAttribute('aria-describedby')).toBe('metrics-1.1.1 flag-1.1.1')
    expect(item(/Index Scan/).getAttribute('aria-describedby')).toBe('metrics-1.1.2')
  })
})
