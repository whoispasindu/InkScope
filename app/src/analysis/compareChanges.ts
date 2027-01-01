import { columnsLike } from '../shared/firstComparison.ts'
import type { AnalysisChanges, AnalysisSettings, CompareSettings, GroupQuestion, GroupTest, Table } from '../shared/engine.ts'

/** The correction that is made for all pairs of this test */
const BEST_CORRECTION: Partial<Record<GroupTest, CompareSettings['correction']>> = { anova: 'tukey', welch_anova: 'games_howell' }

/** The user has chosen a test. Its own correction comes with it, unless the chosen one also fits. */
export function withTest({ test: before, correction }: CompareSettings, test: GroupTest): Partial<CompareSettings> {
  const fits = before && correction !== 'tukey' && correction !== 'games_howell'
  return { test, ...(fits ? {} : { correction: BEST_CORRECTION[test] ?? 'holm' }) }
}

const isWide = (question: GroupQuestion) => question === 'pairs' || question === 'again'

/** Another question needs another test, and often other columns. `groups` are the columns that can hold groups. */
export function withQuestion(settings: AnalysisSettings, question: GroupQuestion, table: Table, groups: readonly string[]): AnalysisChanges {
  const compare: Partial<CompareSettings> = { question, test: '', groups: [], side: 'two', pairs: 'all', control: '' }
  const columns = (() => {
    if (isWide(question)) {
      const first = table.columns.find((column) => column.id === settings.ys[0])
      const ys = first && (settings.group || settings.ys.length < 2) ? columnsLike(table, first) : settings.ys
      return { group: '', ys: question === 'pairs' ? ys.slice(0, 2) : ys }
    }
    if (question !== 'factors') return {}
    const group = settings.group || groups[0] || ''
    return { group, ys: settings.ys.slice(0, 1) }
  })()
  const second = question === 'factors' ? (settings.compare.second || groups.find((id) => id !== (columns.group ?? settings.group))) ?? '' : ''
  return { ...columns, compare: { ...compare, second } }
}

/** The groups after a click on one of them. Null if the question needs the ones that are there. */
export function withGroup(question: GroupQuestion, used: readonly string[], all: readonly string[], key: string): string[] | null {
  const on = used.includes(key)
  if (question === 'one') return on ? null : [key]
  if (question === 'two' || question === 'pairs') return on && used.length <= 2 ? null : all.filter((one) => one === key || one === used.at(-1))
  const next = all.filter((one) => (one === key ? !on : used.includes(one)))
  return next.length < 3 && on ? null : next
}
