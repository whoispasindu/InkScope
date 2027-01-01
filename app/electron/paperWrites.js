/** Requests to the engine that can write files of the paper. LaTeX must not read these files at the same time. */
const WRITES = new Set([
  'save_paper_text', 'start_paper', 'link_paper', 'link_number', 'link_figure', 'change_number_link', 'remove_link', 'approve_paper', 'go_back_in_paper', 'use_own_files', 'write_paper_files',
  'save_item', 'import_references', 'cite_items', 'add_entries', 'remove_citation', 'change_citation', 'keep_entry',
  'copy_picture_in', 'correct_file_name',
  'undo', 'redo',
])

/** Asks the engine, and stops LaTeX first if the request writes files of the paper. */
export const askWithoutLatex = (ask, compiler) => (operation, values, job) =>
  WRITES.has(operation) ? compiler.stopFor(() => ask(operation, values, job)) : ask(operation, values, job)
