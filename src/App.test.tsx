import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from './App'

beforeEach(() => {
  window.localStorage.clear()
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
})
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
    expect(screen.getByText(/Nenhum nó corresponde/)).toBeTruthy()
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
    expect(screen.getByRole('status').textContent).toBe('Plano carregado, 1 nó')
  })
})

describe('atalhos globais', () => {
  const modeHeading = (name: string) => screen.queryByRole('heading', { name })

  it('alternam a comparação e abrem a ajuda quando ativos', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.keyboard('c')
    expect(modeHeading('O que mudou no plano.')).toBeTruthy()
    await user.keyboard('c')
    expect(modeHeading('Onde a consulta gasta tempo.')).toBeTruthy()
    await user.keyboard('?')
    expect(screen.getByRole('dialog', { name: 'Atalhos do teclado' })).toBeTruthy()
  })

  it('não disparam quando o foco está em campo de texto', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('searchbox'))
    await user.keyboard('cf?/')
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('cf?/')
    expect(modeHeading('Onde a consulta gasta tempo.')).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Atalhos do teclado' })).toBeNull()
  })

  it('podem ser desativados na ajuda, e a preferência é persistida', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await user.keyboard('?')
    const toggle = screen.getByRole('checkbox', { name: 'Atalhos de tecla única' }) as HTMLInputElement
    expect(toggle.checked).toBe(true)
    await user.click(toggle)
    expect(toggle.checked).toBe(false)
    expect(window.localStorage.getItem('pg-explain-lens:atalhos')).toBe('off')
    await user.click(screen.getByRole('button', { name: 'Fechar atalhos' }))
    await user.keyboard('c')
    expect(modeHeading('Onde a consulta gasta tempo.')).toBeTruthy()
    await user.keyboard('?')
    expect(screen.queryByRole('dialog', { name: 'Atalhos do teclado' })).toBeNull()

    unmount()
    render(<App />)
    await user.keyboard('c')
    expect(modeHeading('Onde a consulta gasta tempo.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Atalhos do teclado' }))
    const again = screen.getByRole('checkbox', { name: 'Atalhos de tecla única' }) as HTMLInputElement
    expect(again.checked).toBe(false)
    await user.click(again)
    await user.click(screen.getByRole('button', { name: 'Fechar atalhos' }))
    await user.keyboard('c')
    expect(modeHeading('O que mudou no plano.')).toBeTruthy()
  })
})
