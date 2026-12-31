import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../shared/app.ts'
import { askEngine, EngineProblem, type ImportChoices, type Preview } from '../shared/engine.ts'
import { cleanChoices, LARGE_FILE_BYTES, unitIdOf } from './helpers.ts'

export type FieldErrorKey = 'first_row' | 'range'
export type KeepMode = 'copy' | 'link' | null

export interface FileEntry {
  status: 'ready' | 'error'
  sheets: string[]
  error: string | null
  keep: KeepMode
}

export interface UnitEntry {
  id: string
  fileId: string
  sheet?: string
  included: boolean
  choices: ImportChoices
  lastGoodChoices: ImportChoices
  preview: Preview | null
  error: string | null
  needsPreview: boolean
  version: number
  pendingField: FieldErrorKey | null
  fieldErrors: Partial<Record<FieldErrorKey, string>>
}

function makeUnit(fileId: string, sheet?: string): UnitEntry {
  const initial: ImportChoices = sheet !== undefined ? { sheet } : {}
  return {
    id: unitIdOf(fileId, sheet),
    fileId,
    sheet,
    included: true,
    choices: initial,
    lastGoodChoices: initial,
    preview: null,
    error: null,
    needsPreview: true,
    version: 0,
    pendingField: null,
    fieldErrors: {},
  }
}

/** Manages files, Excel sheets, user choices, and sequential engine previews for the Import screen. */
export function useImports() {
  const { files, setFiles, say } = useApp()
  const [fileMap, setFileMap] = useState<Record<string, FileEntry>>({})
  const [unitMap, setUnitMap] = useState<Record<string, UnitEntry>>({})
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const nextFileToList = useMemo(() => files.find((file) => !fileMap[file.id]) ?? null, [files, fileMap])

  // Discover Excel sheets once for each newly added file.
  useEffect(() => {
    if (!nextFileToList) return
    const target = nextFileToList
    const controller = new AbortController()
    void askEngine('list_sheets', { file: target.id }, { signal: controller.signal }).then(
      (sheets) => {
        if (controller.signal.aborted) return
        setFileMap((now) => ({
          ...now,
          [target.id]: {
            status: 'ready',
            sheets,
            error: null,
            keep: target.size > LARGE_FILE_BYTES ? null : 'copy',
          },
        }))
        setUnitMap((now) => {
          const next = { ...now }
          if (sheets.length > 0) {
            for (const sheet of sheets) {
              const id = unitIdOf(target.id, sheet)
              if (!next[id]) next[id] = makeUnit(target.id, sheet)
            }
          } else if (!next[target.id]) {
            next[target.id] = makeUnit(target.id)
          }
          return next
        })
      },
      (error: unknown) => {
        if (controller.signal.aborted || (error instanceof EngineProblem && error.cancelled)) return
        const message = error instanceof Error ? error.message : String(error)
        setFileMap((now) => ({
          ...now,
          [target.id]: { status: 'error', sheets: [], error: message, keep: 'copy' },
        }))
      },
    )
    return () => controller.abort()
  }, [nextFileToList])

  const allUnitIds = useMemo(() => {
    const ids: string[] = []
    for (const file of files) {
      const info = fileMap[file.id]
      if (!info || info.status === 'error') continue
      if (info.sheets.length > 0) {
        for (const sheet of info.sheets) ids.push(unitIdOf(file.id, sheet))
      } else {
        ids.push(file.id)
      }
    }
    return ids
  }, [files, fileMap])

  const activeId = useMemo(() => {
    if (files.length === 0) return null
    if (selectedId) {
      const directUnit = unitMap[selectedId]
      if (directUnit && files.some((file) => file.id === directUnit.fileId)) return selectedId
      const directFile = files.find((file) => file.id === selectedId)
      if (directFile) {
        const info = fileMap[directFile.id]
        if (info?.status === 'ready' && info.sheets.length > 0) return unitIdOf(directFile.id, info.sheets[0])
        return directFile.id
      }
    }
    const first = files[0]
    const info = fileMap[first.id]
    if (info?.status === 'ready' && info.sheets.length > 0) return unitIdOf(first.id, info.sheets[0])
    return first.id
  }, [files, fileMap, unitMap, selectedId])

  const nextJob = useMemo(() => {
    if (nextFileToList) return null
    const ordered = activeId && allUnitIds.includes(activeId) ? [activeId, ...allUnitIds.filter((id) => id !== activeId)] : allUnitIds
    for (const id of ordered) {
      const unit = unitMap[id]
      if (unit && unit.needsPreview) return unit
    }
    return null
  }, [nextFileToList, activeId, allUnitIds, unitMap])

  const jobKey = nextJob ? `${nextJob.id}\0${nextJob.version}` : null
  const nextJobRef = useRef(nextJob)
  useEffect(() => {
    nextJobRef.current = nextJob
  })

  // Ask for previews one after the other; abort the older request whenever choices or priority change.
  useEffect(() => {
    const job = nextJobRef.current
    if (!job) return
    const controller = new AbortController()
    const choices = cleanChoices(job.choices)
    void askEngine('preview_import', { file: job.fileId, choices }, { signal: controller.signal }).then(
      (preview) => {
        if (controller.signal.aborted) return
        setUnitMap((now) => {
          const current = now[job.id]
          if (!current || current.version !== job.version) return now
          return {
            ...now,
            [job.id]: {
              ...current,
              preview,
              error: null,
              lastGoodChoices: current.choices,
              needsPreview: false,
              pendingField: null,
              fieldErrors: {},
            },
          }
        })
      },
      (error: unknown) => {
        if (controller.signal.aborted || (error instanceof EngineProblem && error.cancelled)) return
        const message = error instanceof Error ? error.message : String(error)
        setUnitMap((now) => {
          const current = now[job.id]
          if (!current || current.version !== job.version) return now
          if (!current.preview) {
            return { ...now, [job.id]: { ...current, error: message, needsPreview: false, pendingField: null } }
          }
          const fieldErrors = current.pendingField ? { [current.pendingField]: message } : {}
          if (!current.pendingField) say(message)
          return {
            ...now,
            [job.id]: {
              ...current,
              choices: current.lastGoodChoices,
              needsPreview: false,
              pendingField: null,
              fieldErrors,
            },
          }
        })
      },
    )
    return () => controller.abort()
  }, [jobKey, say])

  const updateChoices = useCallback(
    (unitId: string, updater: (current: ImportChoices) => ImportChoices, field?: FieldErrorKey) => {
      setUnitMap((now) => {
        const current = now[unitId]
        if (!current) return now
        const updated = cleanChoices(updater(current.choices))
        if (current.sheet !== undefined) updated.sheet = current.sheet
        return {
          ...now,
          [unitId]: {
            ...current,
            choices: updated,
            needsPreview: true,
            version: current.version + 1,
            pendingField: field ?? null,
            fieldErrors: {},
          },
        }
      })
    },
    [],
  )

  const setFieldError = useCallback((unitId: string, field: FieldErrorKey, message: string) => {
    setUnitMap((now) => {
      const current = now[unitId]
      if (!current) return now
      return { ...now, [unitId]: { ...current, fieldErrors: { ...current.fieldErrors, [field]: message } } }
    })
  }, [])

  const updateColumn = useCallback(
    (unitId: string, indices: number[], patch: Partial<NonNullable<ImportChoices['columns']>[string]>) => {
      updateChoices(unitId, (current) => {
        const columns = { ...(current.columns ?? {}) }
        for (const index of indices) {
          const key = String(index)
          columns[key] = { ...(columns[key] ?? {}), ...patch }
        }
        return { ...current, columns }
      })
    },
    [updateChoices],
  )

  const resetUnit = useCallback(
    (unitId: string) => {
      setUnitMap((now) => {
        const current = now[unitId]
        if (!current) return now
        const fresh: ImportChoices = current.sheet !== undefined ? { sheet: current.sheet } : {}
        return {
          ...now,
          [unitId]: {
            ...current,
            choices: fresh,
            needsPreview: true,
            version: current.version + 1,
            pendingField: null,
            fieldErrors: {},
          },
        }
      })
      say('The settings are back to what InkScope detected.')
    },
    [say],
  )

  const setKeep = useCallback((fileId: string, keep: 'copy' | 'link') => {
    setFileMap((now) => (now[fileId] ? { ...now, [fileId]: { ...now[fileId], keep } } : now))
  }, [])

  const toggleSheet = useCallback((unitId: string) => {
    setUnitMap((now) => (now[unitId] ? { ...now, [unitId]: { ...now[unitId], included: !now[unitId].included } } : now))
  }, [])

  const removeFile = useCallback(
    (fileId: string) => {
      setFiles(files.filter((file) => file.id !== fileId))
      say('Removed from this import. The file was not deleted.')
    },
    [files, setFiles, say],
  )

  const includedUnits = useMemo(
    () => allUnitIds.map((id) => unitMap[id]).filter((unit): unit is UnitEntry => Boolean(unit && unit.included && !unit.error)),
    [allUnitIds, unitMap],
  )

  const activeUnit = activeId ? (unitMap[activeId] ?? null) : null
  const activeFile = activeUnit
    ? (files.find((file) => file.id === activeUnit.fileId) ?? null)
    : activeId
      ? (files.find((file) => file.id === activeId) ?? null)
      : null
  const activeFileEntry = activeFile ? (fileMap[activeFile.id] ?? null) : null

  return {
    files,
    fileMap,
    unitMap,
    activeId,
    activeUnit,
    activeFile,
    activeFileEntry,
    includedUnits,
    /** False while a file or a preview is still being read */
    allRead: nextFileToList === null && nextJob === null,
    select: setSelectedId,
    updateChoices,
    setFieldError,
    updateColumn,
    resetUnit,
    setKeep,
    toggleSheet,
    removeFile,
  }
}
