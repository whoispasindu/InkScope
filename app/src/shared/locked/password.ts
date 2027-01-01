/** The same numbers are in `electron/lockedCopies.js`. */
export const FEWEST_LETTERS = 12
export const MOST_LETTERS = 200

/** No l, o, i, 0 and 1, because they look like others. */
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789'
const GROUPS = 4
const GROUP = 4

export const countLetters = (password: string) => [...password].length

/** A password such as “k7mw-p3xe-hq9d-v2ra”. Every letter has the same chance: about 79 bits in total. */
export function makePassword(fill: (bytes: Uint8Array<ArrayBuffer>) => void = (bytes) => void crypto.getRandomValues(bytes)): string {
  const fair = 256 - (256 % LETTERS.length)
  const bytes = new Uint8Array(64)
  let letters = ''
  while (letters.length < GROUPS * GROUP) {
    fill(bytes)
    for (const byte of bytes) if (byte < fair) letters += LETTERS[byte % LETTERS.length]
  }
  return Array.from({ length: GROUPS }, (_, group) => letters.slice(group * GROUP, (group + 1) * GROUP)).join('-')
}
