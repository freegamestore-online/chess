const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
export const formatDate = (time: number) => dateFormat.format(time)

export function formatDuration(ms: number): string {
  const seconds = Math.round(ms / 1000)
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}

// Puzzle themes are stored as Lichess names them, e.g. "mateIn2".
export function themeLabel(theme: string): string {
  return theme.replace(/([a-z])([A-Z0-9])/g, '$1 $2').toLowerCase()
}
