import type { Span } from './latexReader.ts'

/** The part that is different in two texts. So the cursor and the scroll position stay where they are. */
export function smallestChange(before: string, after: string): Span & { insert: string } {
  const most = Math.min(before.length, after.length)
  let start = 0
  while (start < most && before[start] === after[start]) start++
  let end = 0
  while (end < most - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++
  return { from: start, to: before.length - end, insert: after.slice(start, after.length - end) }
}
