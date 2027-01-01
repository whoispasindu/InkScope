import assert from 'node:assert/strict'
import { test } from 'node:test'
import { countLetters, FEWEST_LETTERS, makePassword } from '../../src/shared/locked/password.ts'

test('a made password is long enough, easy to read and always another one', () => {
  const made = Array.from({ length: 200 }, () => makePassword())
  for (const password of made) assert.match(password, /^([abcdefghjkmnp-z2-9]{4}-){3}[abcdefghjkmnp-z2-9]{4}$/)
  assert.equal(new Set(made).size, made.length)
  assert.ok(countLetters(made[0]) >= FEWEST_LETTERS)
})

test('every letter has the same chance, because numbers that do not fit are thrown away', () => {
  const counts = {}
  for (let byte = 0; byte < 256; byte++) {
    let asked = 0
    const [letter] = makePassword((bytes) => bytes.fill(asked++ ? 0 : byte))
    if (asked === 1) counts[letter] = (counts[letter] ?? 0) + 1
  }
  assert.equal(Object.keys(counts).length, 31)
  assert.deepEqual(new Set(Object.values(counts)), new Set([8]))
})
