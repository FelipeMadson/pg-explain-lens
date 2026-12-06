import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { App } from './App'

afterEach(cleanup)

describe('acessibilidade automatizada', () => {
  it('a tela inicial não tem violações detectáveis pelo axe', async () => {
    const { container } = render(<App />)
    // O jsdom não calcula cores nem layout, então o contraste não é verificado aqui.
    const results = await axe(container, { rules: { 'color-contrast': { enabled: false } } })
    expect(results.violations.map(violation => violation.id + ': ' + violation.help)).toEqual([])
  })
})
