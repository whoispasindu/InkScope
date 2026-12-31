import { useState } from 'react'
import type { FolderNumber, Project } from '../shared/engine.ts'
import { defaultFileName } from './fileNames.ts'
import { exportItems, type DpiChoice, type FileTypeFlags, type ImageFileKind } from './filesToMake.ts'

interface ExportFolder {
  id: FolderNumber
  text: string
}

interface Choices {
  openId: string
  ticked: Record<string, boolean>
  types: FileTypeFlags
  dpi: DpiChoice
  transparent: boolean
  svgText: boolean
  csv: boolean
  widths: Record<string, number>
  names: Record<string, string>
  folder: ExportFolder
}

const ONLY_PDF: FileTypeFlags = { pdf: true, svg: false, png: false, tiff: false }

/** Everything that the user chooses on the Export screen. `exporting` is the figure that was open before. */
export function useExportChoices(project: Project, exporting: string | null) {
  const items = exportItems(project)
  const inProject: ExportFolder = { id: 0, text: `${project.name} › figures` }
  const [choices, setChoices] = useState<Choices>(() => {
    const openId = items.find((item) => item.id === exporting)?.id ?? items[0]?.id ?? ''
    return {
      openId, ticked: { [openId]: true }, types: ONLY_PDF, dpi: 600, transparent: false, svgText: true, csv: false, widths: {}, names: {}, folder: inProject,
    }
  })
  const set = (changes: Partial<Choices>) => setChoices((now) => ({ ...now, ...changes }))
  const openItem = items.find((item) => item.id === choices.openId) ?? items[0] ?? null

  return {
    ...choices,
    items,
    openItem,
    openId: openItem?.id ?? '',
    set,
    toggleTicked: (id: string) => setChoices((now) => ({ ...now, openId: id, ticked: { ...now.ticked, [id]: !now.ticked[id] } })),
    toggleType: (kind: ImageFileKind) => setChoices((now) => ({ ...now, types: { ...now.types, [kind]: !now.types[kind] } })),
    usePdfOnly: () => set({ types: ONLY_PDF }),
    setWidth: (id: string, width: number) => setChoices((now) => ({ ...now, widths: { ...now.widths, [id]: width } })),
    setName: (id: string, name: string) => setChoices((now) => ({ ...now, names: { ...now.names, [id]: name } })),
    saveInProject: () => set({ folder: inProject }),
    /** 0 keeps the width of the figure itself. */
    widthOf: (id: string) => choices.widths[id] ?? 0,
    nameOf: (id: string) => choices.names[id] ?? defaultFileName(items.find((item) => item.id === id)?.name ?? ''),
  }
}

export type ExportChoices = ReturnType<typeof useExportChoices>
