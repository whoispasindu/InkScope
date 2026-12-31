const isMac = () => window.inkscope.system === 'darwin'

/** “Ctrl+Z”, or “⌘Z” on a Mac. */
export function keys(shortcut: string): string {
  return isMac() ? shortcut.replace('Ctrl+', '⌘').replace('Shift+', '⇧') : shortcut
}

export const isCommand = (event: { ctrlKey: boolean; metaKey: boolean }) => (isMac() ? event.metaKey : event.ctrlKey)

export const whole = (value: number) => value.toLocaleString('en-US')

/** “1 row”, “2,300 rows” */
export const many = (count: number, word: string) => `${whole(count)} ${word}${count === 1 ? '' : 's'}`

/** “a”, “a and b”, “a, b and c” */
export const joinWords = (words: readonly string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`)

export function fileSize(bytes: number): string {
  if (bytes < 1000) return many(bytes, 'byte')
  const [size, unit] = bytes < 1e6 ? [bytes / 1e3, 'KB'] : bytes < 1e9 ? [bytes / 1e6, 'MB'] : [bytes / 1e9, 'GB']
  return `${size < 10 ? size.toFixed(size < 9.95 && unit !== 'KB' ? 2 : 0) : size.toFixed(0)} ${unit}`
}

/** “Today”, “Yesterday” or “28 December 2026” */
export function day(iso: string): string {
  const date = new Date(iso)
  const midnight = new Date().setHours(0, 0, 0, 0)
  if (date.getTime() >= midnight) return 'Today'
  if (date.getTime() >= midnight - 86_400_000) return 'Yesterday'
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}
