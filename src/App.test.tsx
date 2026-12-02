import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from './App'

afterEach(cleanup)

describe('explorador', () => {
  it('abre o primeiro cenário e navega pela árvore com as setas', async () => {
    const user = userEvent.setup()
    render(<App />)
    expect(screen.getByText('Erro severo de cardinalidade')).toBeTruthy()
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
    expect(screen.getByRole('heading', { name: 'Operação mais cara' })).toBeTruthy()
    expect(screen.getByText('Sort → Index Scan')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Colar JSON' })).toHaveLength(2)
    await user.selectOptions(screen.getByLabelText('Plano de destino'), '0')
    expect(screen.queryByText(/CREATE INDEX eventos_ordem_idx/)).toBeNull()
    expect(screen.getByText('Nested Loop')).toBeTruthy()
  })

  it('exibe erro no modal e importa um plano válido em seguida', async () => {
    const user = userEvent.setup()
    render(<App />)
    const nativeDialog = document.querySelector('dialog')!
    nativeDialog.showModal = () => { nativeDialog.open = true }
    nativeDialog.close = () => { nativeDialog.open = false }
    await user.click(screen.getByRole('button', { name: 'Colar JSON' }))
    const dialog = screen.getByRole('dialog', { name: 'Colar plano de execução' })
    const json = within(dialog).getByRole('textbox')
    await user.click(json)
    await user.paste('{')
    expect((json as HTMLTextAreaElement).value).toBe('{')
    await user.click(within(dialog).getByRole('button', { name: 'Analisar plano' }))
    expect(within(dialog).getByRole('alert').textContent).toContain('JSON inválido')
    await user.clear(json)
    await user.paste('{"Node Type":"Result"}')
    await user.click(within(dialog).getByRole('button', { name: 'Analisar plano' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('treeitem', { name: 'Result' })).toBeTruthy()
  })
})
