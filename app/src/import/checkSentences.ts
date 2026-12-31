import type { Preview } from '../shared/engine.ts'
import { many, whole } from '../shared/text.ts'

export type CheckAction =
  | { type: 'decimal'; value: 'point' | 'comma' }
  | { type: 'reset' }
  | { type: 'missing'; text: string }
  | { type: 'makeText'; columns: number[] }

export interface CheckItem {
  text: string
  actions: { label: string; action: CheckAction }[]
}

export interface CheckReport {
  kind: 'good' | 'warn'
  summary: string
  items: CheckItem[]
}

/** True if this preview has something the user should inspect before importing. */
export function needsLook(preview: Preview, isExcel: boolean): boolean {
  if (preview.problem_count > 0 || preview.rows === 0) return true
  if (!preview.columns.some((col) => col.use)) return true
  if (!isExcel && preview.columns.length < 2) return true
  if (!isExcel && preview.settings.separator === 'comma' && preview.settings.decimal === 'comma') return true
  if (!isExcel && preview.columns.some((col) => col.other_decimal)) return true
  return false
}

/** Turns the engine's preview into the plain-English check summary and one-click fixes of the design. */
export function buildCheckReport(preview: Preview, isExcel: boolean): CheckReport {
  const { settings, columns, groups, group_count, problem_count, rows, whole_file } = preview
  const items: CheckItem[] = []

  if (!isExcel && settings.separator === 'comma' && settings.decimal === 'comma') {
    items.push({
      text: 'The separator and the decimal mark cannot both be a comma.',
      actions: [{ label: 'Use a decimal point', action: { type: 'decimal', value: 'point' } }],
    })
  }

  const swapCols = !isExcel ? columns.filter((col) => col.other_decimal) : []
  if (!isExcel && columns.length < 2) {
    items.push({
      text: 'Only one column was found. The separator is probably different.',
      actions: [{ label: 'Detect again', action: { type: 'reset' } }],
    })
  } else if (swapCols.length > 0) {
    const to: 'point' | 'comma' = settings.decimal === 'point' ? 'comma' : 'point'
    const names = swapCols
      .slice(0, 2)
      .map((col) => `“${col.name}”`)
      .join(' and ')
    items.push({
      text: `${names}${swapCols.length === 1 ? ' looks' : ' look'} like numbers written with a decimal ${to}.`,
      actions: [{ label: `Use decimal ${to}`, action: { type: 'decimal', value: to } }],
    })
  }

  for (const group of groups) {
    const colIndices = group.column
      .map((id) => columns.find((col) => col.id === id)?.index)
      .filter((index): index is number => index !== undefined)

    if (colIndices.length === 0) {
      items.push({
        text: `${group.reason}: ${many(group.count, 'row')}, first in row ${whole(group.file_row)} of the file.`,
        actions: [],
      })
      continue
    }

    const place = group.column.length > 1 ? `${whole(group.column.length)} columns` : `“${group.first_name}”`
    if (group.text.trim() === '') {
      items.push({
        text: `${group.reason}: ${many(group.count, 'cell')} in ${place}, first in row ${whole(group.file_row)} of the file.`,
        actions: [],
      })
      continue
    }

    items.push({
      text: `“${group.text}”: ${many(group.count, 'cell')} in ${place}, first in row ${whole(group.file_row)} of the file.`,
      actions: [
        { label: 'Treat as missing', action: { type: 'missing', text: group.text } },
        {
          label: colIndices.length > 1 ? 'Make them text' : 'Make the column text',
          action: { type: 'makeText', columns: colIndices },
        },
      ],
    })
  }

  if (group_count > groups.length) {
    items.push({
      text: `And ${many(group_count - groups.length, 'other value')}.`,
      actions: [],
    })
  }

  const usedCols = columns.filter((col) => col.use)
  const where = whole_file ? '' : ` in the first ${many(rows, 'row')}`
  const bareCols = usedCols.filter((col) => rows > 0 && col.missing === rows)
  const totalMissing = usedCols.reduce((sum, col) => sum + (col.missing === rows ? 0 : col.missing), 0)
  const offEmpty = columns.filter((col) => col.looks_empty && !col.use).length

  const tail =
    (totalMissing > 0 ? ` ${many(totalMissing, 'missing value')}${totalMissing === 1 ? ' stays' : ' stay'} empty${where}.` : '') +
    (offEmpty > 0 ? ` ${many(offEmpty, 'empty column')}${offEmpty === 1 ? ' is' : ' are'} left out.` : '') +
    (bareCols.length > 0
      ? ` ${bareCols
          .slice(0, 2)
          .map((col) => `“${col.name}”`)
          .join(' and ')}${bareCols.length === 1 ? ' has' : ' have'} no values${where}.`
      : '')

  if (items.length > 0) {
    const head = problem_count > 0 ? problemHeadline(problem_count, groups, where) : 'Please check these settings.'
    return { kind: 'warn', summary: head + tail, items }
  }

  if (usedCols.length === 0) {
    return { kind: 'warn', summary: 'Choose at least one column to import.', items: [] }
  }

  if (rows === 0) {
    return { kind: 'warn', summary: 'There are no rows with data below the first data row.', items: [] }
  }

  const head = whole_file
    ? `All ${many(rows, 'row')} can be read.`
    : `The first ${many(rows, 'row')} can be read. The rest is checked during the import.`
  return { kind: 'good', summary: head + tail, items: [] }
}

function problemHeadline(count: number, groups: Preview['groups'], where: string): string {
  const pronoun = count === 1 ? 'It' : 'They'
  const allNotNumber = groups.length > 0 && groups.every((group) => group.reason === 'Not a number')
  const allNotDate = groups.length > 0 && groups.every((group) => group.reason === 'Not a date')
  const reason = allNotNumber
    ? count === 1
      ? 'is not a number'
      : 'are not numbers'
    : allNotDate
      ? count === 1
        ? 'is not a date'
        : 'are not dates'
      : 'could not be read'
  return `${many(count, 'cell')} ${reason}${where}. ${pronoun} will be left empty and listed after the import.`
}
