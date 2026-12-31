import { MenuButton } from '../shared/controls.tsx'
import { useExport } from './exportContext.ts'

/** Destination folder display and Change folder menu at the bottom of the left sidebar. */
export function SaveIn() {
  const { choices, chooseFolder } = useExport()

  return (
    <div className="export-save-in">
      <h2>Save in</h2>
      <div className="export-folder-path">{choices.folder.text}</div>
      <MenuButton
        className="box"
        label="Change folder"
        items={[
          { text: 'In the project', chosen: choices.folder.id === 0, run: choices.saveInProject },
          { text: 'Choose a folder…', run: chooseFolder },
        ]}
      >
        Change folder
      </MenuButton>
    </div>
  )
}
