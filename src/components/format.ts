export function format(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined) return '—'
  if (!Number.isFinite(value)) return '∞'
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: digits }).format(value)
}
