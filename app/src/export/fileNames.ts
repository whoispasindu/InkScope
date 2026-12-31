/** Windows allows the fewest names, so every file gets a name that Windows allows too. */
const FORBIDDEN = /[<>:"/\\|?*]/
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i
const LONGEST = 100

/** The first name of a file: the name of the figure, without the letters that a file name cannot have. */
export function defaultFileName(title: string): string {
  const allowed = [...title].map((letter) => (FORBIDDEN.test(letter) || /\p{Cc}/u.test(letter) ? '_' : letter)).join('')
  const name = allowed.trim().slice(0, 80).replace(/[. ]+$/, '')
  if (!name) return 'Figure'
  return RESERVED.test(name) ? `_${name}` : name
}

/** What is wrong with a file name. Empty if it is good. `others` are the names of the other figures to export. */
export function fileNameError(typed: string, others: readonly string[]): string {
  const name = typed.trim()
  if (!name) return 'Type a file name.'
  const letter = name.match(FORBIDDEN)?.[0]
  if (letter) return `File names cannot contain ${letter}`
  if (/\p{Cc}/u.test(name)) return 'This name has a hidden letter. Type it again.'
  if (name.endsWith('.')) return 'File names cannot end with a full stop.'
  if (name.length > LONGEST) return `File names cannot be longer than ${LONGEST} letters.`
  if (RESERVED.test(name)) return 'Windows does not allow this name.'
  if (others.some((other) => other.trim().toLowerCase() === name.toLowerCase())) return 'Another figure already uses this name.'
  return ''
}
