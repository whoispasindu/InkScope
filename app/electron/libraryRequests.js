/** What a screen may ask about the references of the project, with a check for every value. */
import { fail, list, matches, namedBy, object, oneOf, text, whole, yesOrNo } from './valueChecks.js'

const MOST_ITEMS = 20_000
const MOST_PAPER_TEXT = 2 * 1024 * 1024
const DOI = /^10\.\d{4,9}\/[^\s\p{Cc}]{1,300}$/u

const id = matches(/^[0-9a-f]{12}$/)
const idOrNone = matches(/^([0-9a-f]{12})?$/)
const stamp = matches(/^[0-9a-f]{64}$/)
const file = matches(/^[0-9a-f-]{36}$/)
const paperFile = text(1000)
const key = text(200)
const place = whole(0, MOST_PAPER_TEXT)
const items = list(id, MOST_ITEMS, 1)
const row = matches(/^(gone-[0-9a-f]{12}|bad-\d{1,9}|\d{1,6})$/)
const form = object({
  kind: oneOf('article', 'book', 'incollection', 'inproceedings', 'phdthesis', 'techreport', 'misc'),
  title: text(5000),
  authors: text(50_000),
  place: text(2000),
  year: text(50),
  volume: text(200),
  number: text(200),
  pages: text(200),
  doi: text(500),
  key,
  abstract: text(100_000),
})

const LIBRARY_REQUESTS = {
  library: object({}),
  library_item: object({ item: id }),
  check_item: object({ item: idOrNone, form }),
  save_item: object({ item: idOrNone, form, collection: idOrNone }),
  change_items: object({
    items,
    what: oneOf('trash', 'restore', 'note', 'add_tag', 'remove_tag', 'add_collection', 'remove_collection'),
    value: text(100_000),
  }),
  delete_items: object({ items }),
  save_collection: object({ collection: idOrNone, name: text(1000) }),
  remove_collection: object({ collection: id }),
  review_import: object({ file }),
  import_references: object({ file, stamp, ways: namedBy(row, oneOf('same', 'new', 'skip', 'mine', 'file'), MOST_ITEMS), left_out: list(row, MOST_ITEMS), collection: text(1000), with_tags: yesOrNo }),
  look_at_place: object({ items, file: paperFile, at: place }),
  cite_items: object({ items, file: paperFile, at: place }),
  add_entries: object({ items }),
  citation_edit: object({ file: paperFile, text: text(MOST_PAPER_TEXT), at: place, items: list(id, MOST_ITEMS), remove: key }),
  remove_citation: object({ file: paperFile, at: place, stamp }),
  change_citation: object({ file: paperFile, at: place, stamp, item: id }),
  keep_entry: object({ file: paperFile, at: place, key }),
}
const WITH_CHOSEN_FILE = new Set(['review_import', 'import_references'])
const SAVE = object({ items })

/** Returns a checked copy of the values, with the ID of a chosen file changed into its path. */
export function checkLibraryRequest(operation, values, pathOf) {
  if (typeof operation !== 'string' || !Object.hasOwn(LIBRARY_REQUESTS, operation)) fail('unknown operation')
  const checked = LIBRARY_REQUESTS[operation](values, operation)
  if (!WITH_CHOSEN_FILE.has(operation)) return checked
  const { file: chosen, ...rest } = checked
  return { ...rest, path: pathOf(chosen) }
}

export const checkSave = (values) => SAVE(values, 'save')

/** The web page of a source. Only this one site can be opened, and the screen gives no address. */
export function doiAddress(doi) {
  if (typeof doi !== 'string' || !DOI.test(doi)) throw new Error('This DOI is not complete, so there is no page for it.')
  return `https://doi.org/${doi.split('/').map(encodeURIComponent).join('/')}`
}
