import { useCallback, useEffect, useMemo, useState } from 'react'
import { useApp } from '../shared/app.ts'
import { askApp, type ChosenFile, type Project } from '../shared/engine.ts'
import { Icon } from '../shared/Icon.tsx'
import type { CitedPlace, LibraryCollection, LibraryItem } from '../shared/library/libraryEngine.ts'
import { countKeys, type LibraryColumn, type LibraryGroup, type LibraryStart, type LibraryView } from '../shared/library/libraryView.ts'
import '../shared/library/reference.css'
import { ProjectFrame } from '../shared/project/ProjectFrame.tsx'
import { useOpenSheet } from '../shared/sheet/useOpenSheet.ts'
import { isCommand, keys, many, whole } from '../shared/text.ts'
import { ItemList } from './ItemList.tsx'
import { ItemPanel } from './ItemPanel.tsx'
import './library.css'
import { LibraryBar } from './LibraryBar.tsx'
import { LibraryContext, type LibraryDialog, type LibraryState } from './libraryContext.ts'
import { allTags, effectiveGroup, groupCounts, pickedInList, placesByKey, visibleItems } from './libraryList.ts'
import { LibraryDialogs } from './LibraryDialogs.tsx'
import { LibraryToolbar } from './LibraryToolbar.tsx'
import { RepairView } from './repair/RepairView.tsx'
import { ImportReview } from './review/ImportReview.tsx'

const EMPTY_ITEMS: readonly LibraryItem[] = []
const EMPTY_PLACES: readonly CitedPlace[] = []
const EMPTY_COLLECTIONS: readonly LibraryCollection[] = []

/** The references of the project: collections on the left, the list in the middle, the chosen item on the right. */
export function LibraryScreen({ project }: { project: Project }) {
  const {
    library, libraryProblem, changeLibrary, libraryView, setLibraryView,
    libraryStart, libraryStarted, say, attempt,
  } = useApp()
  const openSheet = useOpenSheet()
  const [dialog, setDialog] = useState<LibraryDialog | null>(null)
  const [reviewFile, setReviewFile] = useState<ChosenFile | null>(null)

  const items = library?.items ?? EMPTY_ITEMS
  const places = library?.places ?? EMPTY_PLACES
  const collections = library?.collections ?? EMPTY_COLLECTIONS

  const placesMap = useMemo(() => placesByKey(places), [places])
  const placeCounts = useMemo(() => countKeys(places), [places])
  const counts = useMemo(() => groupCounts(items, placeCounts), [items, placeCounts])
  const tags = useMemo(() => allTags(items), [items])
  const group = useMemo(() => effectiveGroup(libraryView.group, collections), [libraryView.group, collections])

  const rows = useMemo(
    () => visibleItems(items, { group, tag: libraryView.tag, words: libraryView.words, sort: libraryView.sort }, placeCounts),
    [items, group, libraryView.tag, libraryView.words, libraryView.sort, placeCounts],
  )
  const pickedIds = useMemo(() => pickedInList(libraryView.picked, rows), [libraryView.picked, rows])
  const pickedItems = useMemo(() => {
    if (!pickedIds.length) return []
    const byId = new Map<string, LibraryItem>()
    for (const row of rows) byId.set(row.id, row)
    const chosen: LibraryItem[] = []
    for (const id of pickedIds) {
      const item = byId.get(id)
      if (item) chosen.push(item)
    }
    return chosen
  }, [pickedIds, rows])

  const [started, setStarted] = useState<LibraryStart | null>(null)
  if (started !== libraryStart) {
    setStarted(libraryStart)
    if (libraryStart && 'file' in libraryStart) setReviewFile(libraryStart.file)
    else if (libraryStart) setDialog({ kind: 'form', editItem: null, initialForm: libraryStart.form })
  }
  useEffect(() => {
    if (libraryStart) libraryStarted()
  }, [libraryStart, libraryStarted])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !library || dialog || reviewFile) return
      if (!isCommand(event) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'n') return
      if (document.querySelector('.veil')) return
      const target = event.target as HTMLElement | null
      const inSearch = target?.matches('[data-library-search]') ?? false
      const inField = target?.closest('input, textarea, select') !== null
      if (inField && !inSearch) return
      event.preventDefault()
      setDialog({ kind: 'form', editItem: null })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [library, dialog, reviewFile])

  const goGroup = useCallback(
    (next: LibraryGroup) => setLibraryView((now) => ({ ...now, group: next, words: '', tag: '' })),
    [setLibraryView],
  )

  const toggleTag = useCallback(
    (tag: string) =>
      setLibraryView((now) => ({
        ...now,
        tag: now.tag === tag ? '' : tag,
        group: now.group === 'repair' ? 'all' : now.group,
      })),
    [setLibraryView],
  )

  const setWords = useCallback(
    (words: string) =>
      setLibraryView((now) => ({
        ...now,
        words,
        group: now.group === 'repair' ? 'all' : now.group,
      })),
    [setLibraryView],
  )

  const setSort = useCallback(
    (sort: LibraryView['sort']) => setLibraryView((now) => ({ ...now, sort })),
    [setLibraryView],
  )

  const toggleColumn = useCallback(
    (column: LibraryColumn) => {
      if (column === 'title') return
      setLibraryView((now) => ({
        ...now,
        columns: now.columns.includes(column) ? now.columns.filter((col) => col !== column) : [...now.columns, column],
      }))
    },
    [setLibraryView],
  )

  const setPicked = useCallback(
    (picked: string[]) => setLibraryView((now) => ({ ...now, picked })),
    [setLibraryView],
  )

  const clearFilters = useCallback(
    () => setLibraryView((now) => ({ ...now, group: 'all', words: '', tag: '' })),
    [setLibraryView],
  )

  const openImportFile = useCallback(async () => {
    const chosen = await attempt(() => askApp('chooseReferences'))
    if (chosen) setReviewFile(chosen)
  }, [attempt])

  const openImportAgain = useCallback(async () => {
    const last = library?.imports[0]
    if (!last) {
      await openImportFile()
      return
    }
    const chosen = await attempt(() => askApp('lastReferences', last.name))
    if (chosen) {
      setReviewFile(chosen)
      return
    }
    if (chosen === null) {
      say(`“${last.name}” is not there any more.`)
      await openImportFile()
    }
  }, [attempt, library, openImportFile, say])

  const moveToTrash = useCallback(
    (targets: LibraryItem[]) => {
      if (!targets.length) return
      const held = targets.filter((item) => (placeCounts.get(item.key) ?? 0) > 0)
      if (held.length > 0) {
        setDialog({ kind: 'cited', items: held })
        return
      }
      const ids = targets.map((item) => item.id)
      void changeLibrary('change_items', { items: ids, what: 'trash', value: '' }).then((answer) => {
        if (!answer) return
        if (targets.length === 1) say(`${targets[0].key} is in the Trash. Undo brings it back.`)
        else say(`${many(targets.length, 'item')} are in the Trash. Undo brings them back.`)
      })
    },
    [changeLibrary, placeCounts, say],
  )

  const restoreItems = useCallback(
    (targets: LibraryItem[]) => {
      if (!targets.length) return
      const ids = targets.map((item) => item.id)
      void changeLibrary('change_items', { items: ids, what: 'restore', value: '' }).then((answer) => {
        if (!answer) return
        if (targets.length === 1) say(`${targets[0].key} is back in your library.`)
        else say(`${many(targets.length, 'item')} are back in your library.`)
      })
    },
    [changeLibrary, say],
  )

  const saveBibFile = useCallback(async () => {
    const targets = pickedItems.length > 1 ? pickedItems : rows
    if (!targets.length) return
    const saved = await attempt(() => askApp('saveReferences', { items: targets.map((item) => item.id) }))
    if (saved) say(`${many(saved.items, 'item')} ${saved.items === 1 ? 'is' : 'are'} saved in ${saved.file}.`)
  }, [attempt, pickedItems, rows, say])

  const contextValue = useMemo<LibraryState | null>(() => {
    if (!library) return null
    return {
      library,
      view: libraryView,
      group,
      rows,
      pickedIds,
      pickedItems,
      counts,
      placesMap,
      placeCounts,
      tags,
      goGroup,
      toggleTag,
      setWords,
      setSort,
      toggleColumn,
      setPicked,
      clearFilters,
      openNewItem: (start) => setDialog({ kind: 'form', editItem: null, initialForm: start }),
      openEditItem: (item, form) => setDialog({ kind: 'form', editItem: item, initialForm: form }),
      openCite: (targets) => setDialog({ kind: 'cite', items: targets }),
      openRemovePlace: (place) => setDialog({ kind: 'removePlace', place }),
      openEntry: (item) => setDialog({ kind: 'entry', item }),
      openNewCollection: () => setDialog({ kind: 'newCollection' }),
      openRenameCollection: (collection) => setDialog({ kind: 'renameCollection', collection }),
      openDeleteCollection: (collection) => setDialog({ kind: 'deleteCollection', collection }),
      openImportFile: () => void openImportFile(),
      openImportAgain: () => void openImportAgain(),
      openHowToExport: () => setDialog({ kind: 'how' }),
      moveToTrash,
      restoreItems,
      deleteForGood: (targets) => setDialog({ kind: 'deleteForever', items: targets }),
    }
  }, [
    library, libraryView, group, rows, pickedIds, pickedItems, counts, placesMap, placeCounts, tags,
    goGroup, toggleTag, setWords, setSort, toggleColumn, setPicked, clearFilters,
    openImportFile, openImportAgain, moveToTrash, restoreItems,
  ])

  const isRepair = group === 'repair'
  const onePicked = pickedItems.length === 1 ? pickedItems[0] : null
  const repairCount = library?.repairs.length ?? 0

  const frame = (
    <ProjectFrame
      project={project}
      onSheet={(id) => openSheet(project.tables.find((table) => table.id === id)!)}
      file={[
        { text: 'Import references…', off: !library, run: () => void openImportFile() },
        { text: 'Save a .bib file…', off: !library || rows.length === 0, run: () => void saveBibFile() },
      ]}
      edit={[
        {
          text: 'Edit this item…',
          keys: keys('Enter'),
          off: !onePicked || isRepair,
          run: () => onePicked && setDialog({ kind: 'form', editItem: onePicked }),
        },
      ]}
      menus={[
        {
          name: 'Library',
          items: [
            { text: 'New item…', keys: keys('Ctrl+N'), off: !library, run: () => setDialog({ kind: 'form', editItem: null }) },
            { text: 'New collection…', off: !library, run: () => setDialog({ kind: 'newCollection' }) },
            {
              text: 'Cite in the paper…',
              off: !library || pickedItems.length === 0 || isRepair || group === 'trash',
              run: () => setDialog({ kind: 'cite', items: pickedItems }),
            },
            {
              text: 'Look for citations to repair',
              off: !library,
              run: () => (repairCount > 0 ? goGroup('repair') : say('All citations of your paper are in order.')),
            },
          ],
        },
      ]}
      left={{
        name: 'collections',
        bar: ({ hide, done }) =>
          library ? (
            <LibraryBar onHide={hide} onDone={done} />
          ) : (
            <nav className="sidebar" aria-label="Library">
              <div className="sidebar-head">
                <h2>Collections</h2>
                <button className="tool" title="Hide collections" aria-label="Hide collections" onClick={hide}>
                  <Icon name="leftPanel" />
                </button>
              </div>
            </nav>
          ),
      }}
      panelName="details"
      panel={library && !isRepair ? <ItemPanel /> : null}
      status={
        library ? (
          <>
            <span>
              {many(counts.all, 'item')} in the library, {whole(counts.cited)} cited
            </span>
            <span className="project-space" />
          </>
        ) : null
      }
    >
      {!library ? (
        <p className="library-loading" role="status">
          {libraryProblem || 'Reading your library…'}
        </p>
      ) : (
        <>
          <LibraryToolbar />
          {library.problem && (
            <div className="library-problem-bar" role="status">
              <Icon name="warn" size={16} />
              <span>{library.problem}</span>
            </div>
          )}
          {repairCount > 0 && !isRepair && (
            <div className="library-repair-bar" role="status">
              <Icon name="warn" size={17} />
              <span>
                {many(repairCount, 'citation')} of your paper need{repairCount === 1 ? 's' : ''} a repair.
              </span>
              <button className="box" onClick={() => goGroup('repair')}>
                Show them
              </button>
            </div>
          )}
          {isRepair ? (
            <RepairView
              onForm={(form) => setDialog({ kind: 'form', editItem: null, initialForm: form })}
              onImport={() => void openImportFile()}
            />
          ) : (
            <ItemList />
          )}
        </>
      )}
    </ProjectFrame>
  )

  return (
    <>
      {contextValue ? <LibraryContext value={contextValue}>{frame}</LibraryContext> : frame}

      {reviewFile && <ImportReview file={reviewFile} onClose={() => setReviewFile(null)} />}
      {dialog && library && <LibraryDialogs dialog={dialog} library={library} group={group} onGroup={goGroup} onClose={() => setDialog(null)} />}
    </>
  )
}
