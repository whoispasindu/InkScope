import { Icon } from '../shared/Icon.tsx'
import { SideList } from '../shared/project/SideList.tsx'
import { columnLabel, MAX_LISTED_COLUMNS, moreColumnsText } from '../shared/sheet/columns.ts'
import { useSheet } from '../shared/sheet/sheet.ts'

/** The columns of the open sheet, below the project tree. */
export function ColumnList({ onPick }: { onPick: () => void }) {
  const { table, column, pickColumn } = useSheet()
  const extra = table.columns.length - MAX_LISTED_COLUMNS
  return (
    <SideList name="Columns">
      {table.columns.slice(0, MAX_LISTED_COLUMNS).map((item, index) => (
        <button
          key={item.id}
          type="button"
          className="leaf side-leaf"
          aria-current={item.id === column.id ? 'true' : undefined}
          onClick={() => {
            pickColumn(index)
            onPick()
          }}
        >
          <Icon name="column" size={17} color="var(--icon-table)" />
          <span className="cut" title={columnLabel(item)}>{columnLabel(item)}</span>
        </button>
      ))}
      {extra > 0 && <p className="side-more">{moreColumnsText(extra)}</p>}
    </SideList>
  )
}
