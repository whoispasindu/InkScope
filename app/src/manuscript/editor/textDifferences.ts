export interface LineDifference {
  /** In the first text, from 1. For an added line, the line before it + 1. */
  line: number
  mine: string | null
  other: string | null
}

// Keep offsets instead of making a string for every line of a large file.
function lines(text: string) {
  const starts = new Uint32Array(text.length + 1)
  let count = 0
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) starts[++count] = i + 1
  }
  if (starts[count] < text.length) starts[++count] = text.length + 1
  function at(i: number) {
    const end = starts[i + 1] - 1
    return text.slice(starts[i], text.charCodeAt(end - 1) === 13 ? end - 1 : end)
  }
  return { count, at, starts }
}

type Lines = ReturnType<typeof lines>

/** Pairs of unchanged lines in the longest common subsequence. */
function* matches(a: Lines, b: Lines, start: number, endA: number, endB: number) {
  if (start === endA || start === endB || Math.max(endA, endB) - start > 2000) return

  // Compare long lines only once, even if they repeat throughout the paper.
  const ids = new Map<string, number>()
  const left = Array.from({ length: endA - start }, (_, i) => {
    const text = a.at(start + i)
    if (!ids.has(text)) ids.set(text, ids.size)
    return ids.get(text)!
  })
  const right = Array.from({ length: endB - start }, (_, i) => ids.get(b.at(start + i)))
  if (right.every((id) => id === undefined)) return

  const lengths = Array.from({ length: left.length + 1 }, () => new Uint16Array(right.length + 1))
  for (let i = left.length - 1; i >= 0; i--) {
    for (let j = right.length - 1; j >= 0; j--) {
      lengths[i][j] = left[i] === right[j] ? 1 + lengths[i + 1][j + 1] : Math.max(lengths[i + 1][j], lengths[i][j + 1])
    }
  }
  let i = 0
  let j = 0
  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) {
      yield [start + i, start + j]
      i++
      j++
    } else if (lengths[i + 1][j] >= lengths[i][j + 1]) i++
    else j++
  }
}

/** The lines that are different. Equal lines are left out. */
export function lineDifferences(mine: string, other: string, most = 200): { differences: LineDifference[]; more: number } {
  const differences: LineDifference[] = []
  let more = 0
  if (mine === other) return { differences, more }
  const a = lines(mine)
  const b = lines(other)
  function equal(i: number, j: number) {
    // Avoid slicing millions of different lines. Blank lines may start with CR or LF.
    const first = mine.charCodeAt(a.starts[i])
    if (first !== 13 && first !== 10 && first !== other.charCodeAt(b.starts[j])) return false
    return a.at(i) === b.at(j)
  }
  let start = 0
  let endA = a.count
  let endB = b.count
  while (start < endA && start < endB && equal(start, start)) start++
  while (endA > start && endB > start && equal(endA - 1, endB - 1)) {
    endA--
    endB--
  }

  // Pair removals with additions between the same two unchanged lines.
  let i = start
  let j = start
  function changes(untilA: number, untilB: number) {
    let x = i
    let y = j
    let skipped = 0
    while (x < untilA || y < untilB) {
      if (x >= untilA || y >= untilB || !equal(x, y)) {
        if (differences.length >= most) skipped++
        else differences.push({ line: x + 1, mine: x < untilA ? a.at(x) : null, other: y < untilB ? b.at(y) : null })
      }
      if (x < untilA) x++
      if (y < untilB) y++
    }
    more += skipped
    i = untilA + 1
    j = untilB + 1
  }

  for (const [x, y] of matches(a, b, start, endA, endB)) changes(x, y)
  changes(endA, endB)
  return { differences, more }
}
