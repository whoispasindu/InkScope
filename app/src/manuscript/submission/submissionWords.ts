import type { FilePlace } from '../../shared/manuscript/paperEngine.ts'
import { day, fileSize, joinWords, many, whole } from '../../shared/text.ts'
import { clock, numbersAndFigures } from '../paperWords.ts'
import type { CheckName, EarlierCheck, Finding, NamePlace, ReadyZip, SubmissionAbout, SubmissionAnswers } from './submissionEngine.ts'

/** The title of each check, what it looks for, and what is true after it */
export const CHECK_WORDS: Record<CheckName, { title: string; looks: string; fine: string }> = {
  files: { title: 'Files and names', looks: 'Missing files, files outside the folder, names that only work on one system.', fine: 'Every file is there, and the names work on Windows, Mac and Linux.' },
  numbers: { title: 'Numbers and graphs', looks: 'Linked numbers and graphs that are older than your data.', fine: 'All linked numbers and graphs are the same as in your data.' },
  cite: { title: 'Citations', looks: 'Citations without a reference, and keys that are there twice.', fine: 'Every work that the paper cites is in its references.' },
  private: { title: 'Private things', looks: 'Private notes, and names of folders on your computer.', fine: 'No private notes, and no folders of your computer.' },
  words: { title: 'Comments and drafts', looks: 'Comments that the journal can read, and words like TODO.', fine: 'No comments, and no “TODO” in the text.' },
  build: { title: 'The ZIP makes a PDF by itself', looks: 'InkScope unpacks the ZIP in an empty folder and compiles it there, without internet.', fine: 'Compiled from the ZIP in an empty folder, without internet.' },
}

/** What a button of a finding does */
export type Repair =
  | { do: 'open'; place: FilePlace }
  | { do: 'copy' | 'choose' | 'correct'; place: NamePlace }
  | { do: 'review' | 'links' | 'write' | 'compare' | 'library' | 'log' }
  | { do: 'answer'; answers: Partial<SubmissionAnswers> }
  | { do: 'keep'; stamp: string }
  | { do: 'download'; name: string }

/** One line of the text, with the part that matters. `bad` is red, and the others are yellow. */
export interface ShownLine {
  place?: FilePlace
  before: string
  part: string
  after: string
  bad: boolean
}

export interface ShownFinding {
  title: string
  /** Where it is. The button opens this place. */
  at: string
  place: FilePlace | null
  lines: ShownLine[]
  pairs: { name: string; old: string; now: string }[]
  text: string
  buttons: { text: string; repair: Repair }[]
}

const MOST_LINES = 6
const placeWords = ({ file, line }: FilePlace) => `${file}, line ${line}`
const is = (count: number) => (count === 1 ? 'is' : 'are')
const withUnit = (text: string, unit: string) => [text || '–', unit].filter(Boolean).join(' ')

function lineWords(file: string, lines: readonly number[]): string {
  if (lines.length === 1) return placeWords({ file, line: lines[0] })
  return lines.length > 4 ? `${file}, ${many(lines.length, 'line')}` : `${file}, lines ${joinWords([...lines].sort((a, b) => a - b).map(String))}`
}

/** Says what was found and what helps. The engine gives only the facts. */
export function findingWords(finding: Finding): ShownFinding {
  const empty: ShownFinding = { title: '', at: '', place: null, lines: [], pairs: [], text: '', buttons: [] }
  const open = (place: FilePlace, text = 'Show it in the text') => ({ text, repair: { do: 'open', place } as const })
  const at = (place: FilePlace) => ({ at: placeWords(place), place })
  const inLine = ({ before, after }: { before: string; after: string }, part: string, bad: boolean) => [{ before, part, after, bad }]
  switch (finding.kind) {
    case 'name':
      return { ...empty, title: `The name “${finding.name}” does not work on every computer`, text: 'Give the file another name, without signs such as : * ? and not the same name as another file in small and large letters. Write the new name in your text too.' }
    case 'case':
      return {
        ...empty, ...at(finding), title: 'Small and large letters are different in a file name', lines: inLine(finding, finding.name, true),
        text: `The file is ${finding.real}. Windows and Mac find it, but Linux does not, and many journals use Linux.`, buttons: [{ text: 'Correct the name', repair: { do: 'correct', place: placeOf(finding) } }],
      }
    case 'outside':
      return {
        ...empty, ...at(finding), title: `A ${finding.picture ? 'picture' : 'file'} is outside the folder of the paper`, lines: inLine(finding, finding.name, true),
        text: finding.picture ? 'The journal does not have your computer. InkScope copies the picture into the folder figures and changes this line.' : 'The journal does not have your computer. Put this file into the folder of your paper, and change this line.',
        buttons: finding.picture ? [{ text: 'Copy it into the paper', repair: { do: 'copy', place: placeOf(finding) } }, { text: 'Choose another picture…', repair: { do: 'choose', place: placeOf(finding) } }] : [open(finding)],
      }
    case 'missing':
      return {
        ...empty, ...at(finding), title: `A ${finding.picture ? 'picture' : 'file'} is not there`, lines: inLine(finding, finding.name, true),
        text: finding.picture ? 'InkScope copies the picture that you choose into the folder figures and changes this line.' : 'Put the file into the folder of your paper, or change this line.',
        buttons: [...(finding.picture ? [{ text: 'Choose a picture…', repair: { do: 'choose', place: placeOf(finding) } as const }] : []), open(finding)],
      }
    case 'edited':
      return { ...empty, title: `${joinWords(finding.files)} ${finding.files.length === 1 ? 'was' : 'were'} changed outside InkScope`, text: 'The numbers in it can be different from your data.', buttons: [{ text: 'Compare and decide', repair: { do: 'compare' } }] }
    case 'unwritten':
      return { ...empty, title: `${joinWords(finding.files)} ${is(finding.files.length)} missing or older than the last approval`, text: 'InkScope can write the files of this version again.', buttons: [{ text: 'Write them again', repair: { do: 'write' } }] }
    case 'gone':
      return { ...empty, ...at(finding), title: `\\${finding.name} is in your text, but it is not linked any more`, text: 'Take it out of the text, or link a number with this name.', buttons: [open(finding)] }
    case 'older': {
      const { numbers, figures, version } = finding
      const count = numbers.length + figures.length
      return {
        ...empty, ...(finding.file ? at(finding) : {}), title: `${numbersAndFigures(numbers.length, figures.length)} ${is(count)} older than your data`,
        pairs: [...numbers.map((number) => ({ name: number.what, old: withUnit(number.old, number.unit), now: withUnit(number.new, number.unit) })), ...figures.map((name) => ({ name: `${name}.pdf`, old: version ? `Graph of version ${version}` : 'Older graph', now: 'Newer graph' }))],
        text: 'Your data changed after the last approval. Look at the changes and approve them first.', buttons: [{ text: 'Review changes', repair: { do: 'review' } }],
      }
    }
    case 'broken':
      return { ...empty, title: `${finding.name} has no value now`, text: `${finding.why} The paper keeps the last one.`, buttons: [{ text: 'Show the linked numbers', repair: { do: 'links' } }] }
    case 'absent':
    case 'typo':
    case 'lost':
      return {
        ...empty, ...at(finding), title: `${finding.key} is not in ${finding.references || 'the references of the paper'}`, lines: inLine(finding, finding.key, false),
        text: [
          finding.places > 1 ? `The PDF shows a question mark in ${many(finding.places, 'place')}.` : 'The PDF shows a question mark here.',
          ...(finding.kind === 'absent' ? ['It is in your library.'] : finding.meant ? [`Perhaps you mean ${finding.meant}.`] : []),
        ].join(' '),
        buttons: [{ text: 'Repair it in the Library', repair: { do: 'library' } }],
      }
    case 'twice':
      return { ...empty, ...at(finding), title: `${finding.key} is in the references twice`, text: `The first one is in line ${finding.first}. BibTeX does not know which one is right.`, buttons: [{ text: 'Repair it in the Library', repair: { do: 'library' } }] }
    case 'fields': {
      const { file, lines, count } = finding
      const notes = lines.filter((line) => !line.has_folder && line.field !== 'keywords').length
      const folders = lines.filter((line) => line.has_folder).length
      const what = [...(notes ? [notes === 1 ? 'a private note' : 'private notes'] : []), ...(folders ? [folders === 1 ? 'a folder of your computer' : 'folders of your computer'] : []), ...(lines.some((line) => line.field === 'keywords') ? ['keywords'] : [])]
      return {
        ...empty, title: `${file} shows ${joinWords(what)}`, at: count > lines.length ? `${file}, ${many(count, 'line')}` : lineWords(file, lines.map((line) => line.line)), place: { file, line: lines[0].line },
        lines: lines.slice(0, MOST_LINES).map(({ line, field, value }) => ({ place: { file, line }, before: `${field} = {`, part: value, after: '}', bad: true })),
        text: `${moreWords(count)}A program such as Zotero often writes such lines, and a journal does not need them. Only the ZIP changes. Your own file stays as it is.`,
        buttons: [{ text: 'Leave them out of the ZIP', repair: { do: 'answer', answers: { private_out: true } } }],
      }
    }
    case 'folder':
      return {
        ...empty, ...at(finding), title: 'A folder of your computer is in the text', lines: [{ before: '', part: finding.words, after: '', bad: true }],
        text: `${finding.count > 1 ? `It is there in ${many(finding.count, 'place')}. ` : ''}The journal can read it, and it can have your name in it. Change it in your text.`, buttons: [open(finding)],
      }
    case 'comments':
    case 'drafts': {
      const { count, places, stamp } = finding
      const isComment = finding.kind === 'comments'
      const keep = { text: 'Keep them', repair: { do: 'keep', stamp } as const }
      return {
        ...empty, title: isComment ? `The journal can read ${many(count, 'comment')} in your text` : `The text still has ${many(count, 'word')} like TODO`, at: count === 1 ? placeWords(places[0]) : many(count, 'place'), place: places[0],
        lines: places.slice(0, MOST_LINES).map((place) => ({ place, before: '', part: place.words, after: '', bad: false })),
        text: moreWords(count) + (isComment ? 'Comments are not in the PDF, but they are in the files that you send.' : 'Perhaps something in the paper is not finished.'),
        buttons: isComment ? [{ text: 'Leave them out of the ZIP', repair: { do: 'answer', answers: { comments_out: true } } }, keep] : [open(places[0]), keep],
      }
    }
    case 'unknown':
      return {
        ...empty, title: `The PDF shows a question mark for ${many(finding.count, 'name')}`, lines: finding.names.slice(0, MOST_LINES).map((name) => ({ before: '', part: name, after: '', bad: false })),
        text: `${moreWords(finding.count)}The text points to ${finding.count === 1 ? 'a label or a work that is' : 'labels or works that are'} not there. Correct the text, or keep it if this is right.`, buttons: [{ text: 'Keep them', repair: { do: 'keep', stamp: finding.stamp } }],
      }
    case 'mistake':
      return finding.package
        ? {
            ...empty, ...(finding.place ? at(finding.place) : {}), title: `The package ${finding.package} is missing`,
            text: 'InkScope can download it. It asks before it uses the internet and sends nothing from your paper.', buttons: [{ text: 'Download the package…', repair: { do: 'download', name: finding.package } }],
          }
        : {
            ...empty, ...(finding.place ? at(finding.place) : {}), title: finding.title, lines: finding.raw ? [{ before: finding.raw, part: '', after: '', bad: false }] : [], text: finding.help,
            buttons: [...(finding.place ? [open(finding.place)] : []), { text: 'Show the LaTeX log', repair: { do: 'log' } }],
          }
  }
}

const moreWords = (count: number) => (count > MOST_LINES ? `And ${whole(count - MOST_LINES)} more. ` : '')

/** Only what the app expects: a place has no other words. */
const placeOf = ({ file, line, name }: NamePlace): NamePlace => ({ file, line, name })

/** What the author decided about a check, and the answers that take it back */
export function decisionOf(check: CheckName, { private_out, comments_out, kept }: SubmissionAnswers): { text: string; back: Partial<SubmissionAnswers> } | null {
  if (check === 'private' && private_out) return { text: 'Private lines in the references stay out of the ZIP. Your own file keeps them.', back: { private_out: false } }
  if (check !== 'words' || (!comments_out && !kept.length)) return null
  return { text: comments_out ? 'Comments stay out of the ZIP. Your own files keep them.' : 'You decided to keep what was found here.', back: { comments_out: false, kept: [] } }
}

/** “at 14:32”, “yesterday at 14:32” or “on 2 January 2027 at 14:32” */
export function whenWords(iso: string): string {
  const date = day(iso)
  const time = `at ${clock(new Date(iso))}`
  return date === 'Today' ? time : date === 'Yesterday' ? `yesterday ${time}` : `on ${date} ${time}`
}

/** What is different after the check */
export function changeWords({ file, at }: NonNullable<ReadyZip['changed']>, { inside }: SubmissionAbout): string {
  if (!file) return 'Linked numbers or graphs changed in your data.'
  if (at) return `${file} changed ${whenWords(at)}.`
  return inside.some((one) => one.name === file) ? `${file} is new in the paper.` : `${file} does not go into the ZIP any more.`
}

const REFERENCES = { '': 'None', bibtex: 'BibTeX', biblatex: 'biblatex', text: 'Written in the text' }
const ofDay = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

/** The same fingerprint in groups of four, so two people can compare it */
export const grouped = (fingerprint: string) => fingerprint.replace(/(.{4})(?=.)/g, '$1 ')

export function zipFacts(zip: ReadyZip): { name: string; value: string; mono?: boolean }[] {
  return [
    { name: 'Name', value: zip.name },
    { name: 'Made', value: `${ofDay(zip.at)}, ${clock(new Date(zip.at))}` },
    { name: 'Size', value: `${fileSize(zip.size)}, ${many(zip.files, 'file')}` },
    { name: 'LaTeX', value: 'The LaTeX of InkScope, Tectonic 0.17.0' },
    { name: 'References', value: REFERENCES[zip.references] },
    ...(zip.version ? [{ name: 'Numbers', value: `Version ${zip.version}, approved ${ofDay(zip.version_at)}` }] : []),
    { name: 'Fingerprint', value: grouped(zip.fingerprint), mono: true },
  ]
}

export const problemsAndQuestions = (problems: number, questions: number) => [...(problems ? [many(problems, 'problem')] : []), ...(questions ? [many(questions, 'question')] : [])].join(' and ')

export function earlierWords({ at, result, problems, questions, saved }: EarlierCheck): { title: string; about: string } {
  return {
    title: result === 'ready' ? 'Ready' : result === 'raw' ? 'Not compiled' : `Not ready, ${problemsAndQuestions(problems, questions)}`,
    about: `${ofDay(at)}, ${clock(new Date(at))}${saved ? `, saved as “${saved}”` : ''}`,
  }
}

/** The name of a ZIP that made no PDF says it. */
export const rawName = (name: string) => name.replace(/\.zip$/i, ', not compiled.zip')
