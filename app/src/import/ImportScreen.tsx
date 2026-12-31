import { useCallback, useEffect, useMemo, useState } from 'react'
import { useApp } from '../shared/app.ts'
import { Segments } from '../shared/controls.tsx'
import { askApp } from '../shared/engine.ts'
import { Icon } from '../shared/Icon.tsx'
import { fileSize, isCommand, keys, many } from '../shared/text.ts'
import { TitleBar, type Menu } from '../shared/TitleBar.tsx'
import { useSidePanels } from '../shared/useSidePanels.ts'
import { CheckResult } from './CheckResult.tsx'
import { buildCheckReport, type CheckAction } from './checkSentences.ts'
import { ColumnSettings } from './ColumnSettings.tsx'
import { FileList, type ImportTarget } from './FileList.tsx'
import { FileSettings } from './FileSettings.tsx'
import { fileStem, LARGE_FILE_BYTES, unitIdOf } from './helpers.ts'
import { ImportDialog } from './ImportDialog.tsx'
import './import.css'
import { OriginalText } from './OriginalText.tsx'
import { PreviewTable } from './PreviewTable.tsx'
import { buildImportPlan } from './runImport.ts'
import { useImportJob } from './useImportJob.ts'
import { useImports } from './useImports.ts'

const PREVIEW_VIEWS = [
  ['table', 'Table'],
  ['raw', 'Original text'],
] as const

const SETTINGS_TABS = [
  ['file', 'File'],
  ['column', 'Column'],
] as const

/** Screen for choosing files, adjusting import settings, and importing tables into a project. */
export function ImportScreen() {
  const { project, show, setFiles, chooseFiles, say, attempt } = useApp()
  const {
    files,
    fileMap,
    unitMap,
    activeId,
    activeUnit,
    activeFile,
    activeFileEntry,
    includedUnits,
    allRead,
    select,
    updateChoices,
    setFieldError,
    updateColumn,
    resetUnit,
    setKeep,
    toggleSheet,
    removeFile,
  } = useImports()

  const [view, setView] = useState<'table' | 'raw'>('table')
  const [pane, setPane] = useState<'file' | 'column'>('file')
  const [selectedCol, setSelectedCol] = useState(0)
  const { showLeft, showRight, leftCovers, setLeft, toggleLeft, toggleRight } = useSidePanels()
  const [into, setInto] = useState<ImportTarget>(() => (project ? 'current' : 'new'))
  const [projectName, setProjectName] = useState('')
  const [userEditedName, setUserEditedName] = useState(false)
  const { job, busy, start, cancel, close } = useImportJob()

  const effectiveInto: ImportTarget = project ? into : 'new'
  const firstFileStem = files.length > 0 ? fileStem(files[0].name) : ''

  useEffect(() => {
    if (effectiveInto !== 'new' || !firstFileStem || userEditedName) return
    let cancelled = false
    void attempt(() => askApp('freeProjectName', firstFileStem)).then((freeName) => {
      if (!cancelled && freeName !== undefined) setProjectName(freeName)
    })
    return () => {
      cancelled = true
    }
  }, [effectiveInto, firstFileStem, userEditedName, attempt])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (busy) return
      if (isCommand(event) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'i') {
        event.preventDefault()
        void chooseFiles()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [chooseFiles, busy])

  const handleSelectItem = useCallback(
    (id: string) => {
      select(id)
      setSelectedCol(0)
      if (id.includes('\0')) setView('table')
      if (leftCovers) setLeft(false)
    },
    [select, leftCovers, setLeft],
  )

  const handleCancelScreen = useCallback(() => {
    setFiles([])
    show(project && project.tables.length > 0 ? 'worksheet' : 'start')
  }, [project, setFiles, show])

  const menus = useMemo<Menu[]>(
    () => [
      {
        name: 'File',
        items: [
          { text: 'Add files', keys: keys('Ctrl+I'), run: () => void chooseFiles() },
          {
            text: 'Back to the start page',
            run: () => {
              setFiles([])
              show('start')
            },
          },
        ],
      },
      {
        name: 'View',
        items: [
          { text: `${showLeft ? 'Hide' : 'Show'} file list`, run: toggleLeft },
          { text: `${showRight ? 'Hide' : 'Show'} settings`, run: toggleRight },
        ],
      },
    ],
    [chooseFiles, setFiles, show, showLeft, showRight, toggleLeft, toggleRight],
  )

  const isExcel = activeUnit?.sheet !== undefined
  const activeView = isExcel ? 'table' : view
  const badMessage = activeFileEntry?.status === 'error' ? activeFileEntry.error : (activeUnit?.error ?? null)
  const isBad = files.length > 0 && Boolean(badMessage) && !activeUnit?.preview
  const isFile = files.length > 0 && !isBad && Boolean(activeFile)
  const preview = activeUnit?.preview ?? null
  const checkReport = useMemo(() => (preview ? buildCheckReport(preview, isExcel) : null), [preview, isExcel])

  const handleCheckAction = useCallback(
    (action: CheckAction) => {
      if (!activeUnit || !preview) return
      if (action.type === 'decimal') {
        updateChoices(activeUnit.id, (current) => ({ ...current, decimal: action.value }))
      } else if (action.type === 'reset') {
        resetUnit(activeUnit.id)
        setSelectedCol(0)
      } else if (action.type === 'missing') {
        const existing = preview.settings.missing
        const next = existing.includes(action.text) ? existing : [...existing, action.text].slice(0, 100)
        updateChoices(activeUnit.id, (current) => ({ ...current, missing: next }))
      } else if (action.type === 'makeText') {
        updateColumn(activeUnit.id, action.columns, { kind: 'text', role: undefined })
      }
    },
    [activeUnit, preview, resetUnit, updateChoices, updateColumn],
  )

  const handleStartImport = async () => {
    const plan = buildImportPlan(files, fileMap, unitMap)
    if (plan.missingKeepFile) {
      const entry = fileMap[plan.missingKeepFile.id]
      handleSelectItem(entry?.sheets.length ? unitIdOf(plan.missingKeepFile.id, entry.sheets[0]) : plan.missingKeepFile.id)
      say(`First choose: copy ${plan.missingKeepFile.name} into the project, or link to it.`)
      return
    }
    // The new project is open now, so a second try goes into it too.
    if (await start(plan, effectiveInto === 'new' ? projectName.trim() : null)) setInto('current')
  }

  const handleOpenWorksheet = () => {
    setFiles([])
    show('worksheet')
  }

  const previewTitle = activeUnit?.sheet ?? activeFile?.name ?? ''
  const usedColumns = preview ? preview.columns.filter((col) => col.use).length : 0
  const previewAbout = preview
    ? preview.whole_file
      ? `${many(preview.rows, 'row')}, ${many(usedColumns, 'column')}`
      : many(usedColumns, 'column')
    : 'Reading preview…'
  const askKeep = Boolean(
    isFile && activeFile && activeFile.size > LARGE_FILE_BYTES && activeFileEntry?.status === 'ready' && activeFileEntry.keep === null,
  )
  const goText = includedUnits.length > 0 ? `Import ${many(includedUnits.length, 'table')}` : 'Import'

  return (
    <div className="screen">
      <TitleBar menus={menus} />

      <div className="body">
        {showLeft && (
          <FileList
            files={files}
            fileMap={fileMap}
            unitMap={unitMap}
            activeId={activeId}
            project={project}
            into={effectiveInto}
            projectName={projectName}
            onSelect={handleSelectItem}
            onToggleSheet={toggleSheet}
            onRemoveFile={removeFile}
            onChooseFiles={() => void chooseFiles()}
            onHide={toggleLeft}
            onIntoChange={setInto}
            onProjectNameChange={(value) => {
              setProjectName(value)
              setUserEditedName(true)
            }}
          />
        )}

        <div className="import-workspace">
          <div className="action-bar">
            {!showLeft && (
              <button className="tool" onClick={toggleLeft} title="Show the file list" aria-label="Show the file list">
                <Icon name="leftPanel" />
              </button>
            )}
            <h1 className="import-title">Import data</h1>
            <span className="import-spacer" />
            <button className="box big" onClick={handleCancelScreen}>
              Cancel
            </button>
            <button className="main big" onClick={() => void handleStartImport()} disabled={includedUnits.length === 0 || !allRead || busy}>
              <Icon name="import" />
              {goText}
            </button>
            <button
              className="tool"
              onClick={toggleRight}
              title="Show or hide the settings"
              aria-label="Show or hide the settings"
              aria-pressed={showRight}
            >
              <Icon name="rightPanel" />
            </button>
          </div>

          <div className="import-stage">
            <main className="import-main">
              {isFile && activeFile && (
                <>
                  <div className="import-preview-head">
                    <strong className="cut" title={previewTitle}>
                      {previewTitle}
                    </strong>
                    <span className="import-preview-about cut">{previewAbout}</span>
                    {!isExcel && (
                      <div className="import-view-switch">
                        <Segments value={activeView} options={PREVIEW_VIEWS} label="Preview" onChange={setView} />
                      </div>
                    )}
                  </div>

                  {askKeep && (
                    <div className="import-ask-keep">
                      <span>
                        <strong>This file is {fileSize(activeFile.size)}.</strong> Copy it into the project, or only link to it? A link saves
                        space, but the project then needs this file to stay where it is.
                      </span>
                      <button className="box" onClick={() => setKeep(activeFile.id, 'copy')}>
                        Copy it
                      </button>
                      <button className="box" onClick={() => setKeep(activeFile.id, 'link')}>
                        Link to it
                      </button>
                    </div>
                  )}

                  {preview ? (
                    activeView === 'table' ? (
                      <PreviewTable
                        preview={preview}
                        isExcel={isExcel}
                        selectedCol={selectedCol}
                        onSelectColumn={(index) => {
                          setSelectedCol(index)
                          setPane('column')
                        }}
                      />
                    ) : (
                      <OriginalText fileId={activeFile.id} settings={preview.settings} />
                    )
                  ) : (
                    <p className="import-loading">Reading preview…</p>
                  )}

                  {checkReport && <CheckResult report={checkReport} onAction={handleCheckAction} />}
                </>
              )}

              {isBad && activeFile && (
                <div className="import-bad">
                  <Icon name="warn" size={34} color="var(--text-warn)" />
                  <h2>InkScope cannot read this file</h2>
                  <p>{badMessage}</p>
                  <button className="box" onClick={() => removeFile(activeFile.id)}>
                    Remove from the list
                  </button>
                </div>
              )}

              {files.length === 0 && (
                <div className="import-drop-wrap">
                  <div className="import-drop">
                    <Icon name="import" size={36} color="var(--link)" />
                    <h2>Drop your data files here</h2>
                    <p>CSV, text or Excel. You can add several at once.</p>
                    <button className="main big" onClick={() => void chooseFiles()}>
                      Choose files
                    </button>
                  </div>
                </div>
              )}
            </main>

            {showRight && isFile && preview && activeFile && activeUnit && activeFileEntry && (
              <aside className="panel" aria-label="Import settings">
                <h2>Import Settings</h2>
                <div className="import-panel-tabs">
                  <Segments value={pane} options={SETTINGS_TABS} label="Settings tab" onChange={setPane} />
                </div>
                <div className="import-panel-scroll">
                  {pane === 'file' ? (
                    <FileSettings
                      key={activeUnit.id}
                      file={activeFile}
                      sheetName={activeUnit.sheet}
                      preview={preview}
                      keep={activeFileEntry.keep}
                      fieldErrors={activeUnit.fieldErrors}
                      onUpdateChoices={(updater, field) => updateChoices(activeUnit.id, updater, field)}
                      onFieldError={(field, message) => setFieldError(activeUnit.id, field, message)}
                      onResetColumn={() => setSelectedCol(0)}
                      onKeepChange={(keep) => setKeep(activeFile.id, keep)}
                      onReset={() => {
                        resetUnit(activeUnit.id)
                        setSelectedCol(0)
                      }}
                    />
                  ) : (
                    <ColumnSettings
                      unitId={activeUnit.id}
                      preview={preview}
                      selectedCol={selectedCol}
                      onSelectColumn={setSelectedCol}
                      onUpdateColumn={(index, patch) => updateColumn(activeUnit.id, [index], patch)}
                    />
                  )}
                </div>
              </aside>
            )}
          </div>
        </div>
      </div>

      <div className="status-bar">
        <span>
          {many(files.length, 'file')}, {many(includedUnits.length, 'table')}
        </span>
        <span className="import-spacer" />
        <span>Nothing is added until you choose Import</span>
      </div>

      {job && <ImportDialog job={job} onCancel={cancel} onClose={close} onOpenWorksheet={handleOpenWorksheet} />}
    </div>
  )
}
