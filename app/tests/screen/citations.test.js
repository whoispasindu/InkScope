import assert from 'node:assert/strict'
import { test } from 'node:test'
import { citationAt, citationsOf, readLatex } from '../../src/manuscript/editor/paperIndex.ts'
import { replacePart } from '../../src/manuscript/editor/editorCommands.ts'
import { aboutItem, countKeys, hasWords, isReferenceFile } from '../../src/shared/library/libraryView.ts'
import { open } from './textInEditor.js'

const TEXT = 'Gels \\cite{Sun2012}, and \\citep[see][p. 3]{Gong2010,\n  Sun2012 }.\n% \\cite{Old}\nEnd \\cite{}.'

test('every citation with its place, but not one in a comment', () => {
  const found = citationsOf([{ name: 'main.tex', text: TEXT }, { name: 'refs.bib', text: '\\cite{x}' }])
  assert.deepEqual(found.map(({ key, line }) => [key, line]), [['Sun2012', 1], ['Gong2010', 1], ['Sun2012', 1]])
  for (const { key, from, to } of found) assert.equal(TEXT.slice(from, to), key)
  assert.deepEqual([...countKeys(found)], [['Sun2012', 2], ['Gong2010', 1]])
})

test('the citation at the cursor', () => {
  const at = (words, more = 0) => citationAt(readLatex(TEXT), TEXT.indexOf(words) + more)?.key ?? null
  assert.equal(at('Gels', 4), null)
  assert.equal(at('\\cite{Sun', 1), 'Sun2012')
  assert.equal(at('Sun2012}', 8), 'Sun2012')
  assert.equal(at(', and', 1), null)
  assert.equal(at('see'), 'Gong2010')
  assert.equal(at('Gong2010', 3), 'Gong2010')
  assert.equal(at('  Sun2012 ', 5), 'Sun2012')
  assert.equal(at('% \\cite', 5), null)
  assert.equal(at('End', 8), null)
  assert.equal(citationAt(readLatex('\\textbf{a} b'), 11), null)
  const end = 'End \\cite{a}\n\nNext'
  assert.equal(citationAt(readLatex(end), 12)?.key, 'a') // At the end of a paragraph
  assert.equal(citationAt(readLatex(end), 14), null)
})

test('a change of the engine is one step for undo, with the cursor behind it', () => {
  const editor = open('Gels \\cite{Sun2012}| are tough.', 'code')
  editor.run(replacePart({ from: 18, to: 18, insert: ',Gong2010' }))
  assert.equal(editor.shown, 'Gels \\cite{Sun2012,Gong2010|} are tough.')
})

test('searching in the library', () => {
  const item = { title: 'Highly stretchable hydrogels', authors: ['Jeong-Yun Sun', 'Zhigang Suo'], by: 'Sun et al.', place: 'Nature', year: '2012', key: 'Sun2012', doi: '10.1038/x', note: 'Read again', tags: ['Gels'] }
  for (const words of ['', 'suo nature', '2012 STRETCH', 'again', 'gels']) assert.ok(hasWords(item, words), words)
  assert.ok(!hasWords(item, 'nature 2013'))
  assert.equal(aboutItem({ ...item, place: '' }), 'Sun et al., 2012')
  assert.ok(isReferenceFile('My Library.BIB') && !isReferenceFile('bib.csv'))
})
