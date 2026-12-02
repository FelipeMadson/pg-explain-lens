import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from './App'

afterEach(cleanup)

describe('explorador', () => {
  it('abre o primeiro cenário e navega pela árvore com as setas', async () => {
    const user = userEvent.setup()
    render(<App />)
    expect(screen.getByText('Varredura com alto descarte')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /Itens de pedidos/ }))
    const tree = screen.getByRole('tree')
    const root = within(tree).getByRole('treeitem', { name: 'Nested Loop' })
    await user.click(within(root).getByText('Nested Loop', { exact: true }))
    await user.keyboard('{ArrowDown}')
    expect(within(tree).getByRole('treeitem', { selected: true }).textContent).toContain('pedidos')
    await user.keyboard('{ArrowLeft}{ArrowLeft}')
    expect(root.getAttribute('aria-expanded')).toBe('false')
    await user.keyboard('{ArrowRight}')
    expect(root.getAttribute('aria-expanded')).toBe('true')
    await user.keyboard('/')
    await user.type(screen.getByRole('searchbox'), 'sem correspondência')
    expect(screen.getByRole('status').textContent).toContain('Nenhum nó')
  })

  it('compara pares e aceita substituir um lado sem conservar o SQL curado', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.keyboard('c')
    expect(screen.getByRole('heading', { name: 'O que mudou no plano.' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Eventos de auditoria' }))
    expect(screen.getByText(/CREATE INDEX eventos_ordem_idx/)).toBeTruthy()
    await user.selectOptions(screen.getByLabelText('Plano de destino'), '1')
    expect(screen.queryByText(/CREATE INDEX eventos_ordem_idx/)).toBeNull()
    expect(screen.getByText('Nested Loop')).toBeTruthy()
  })
})
