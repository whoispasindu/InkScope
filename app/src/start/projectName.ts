/** Checks whether a project name is safe as a folder name on Windows, Mac and Linux. */
export function checkProjectName(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) return 'Type a name.'
  const bad = trimmed.match(/[<>:"/\\|?*]/)
  if (bad) return `Folder names cannot contain ${bad[0]}`
  if (/\.$/.test(trimmed)) return 'Folder names cannot end with a full stop.'
  if (trimmed.length > 80) return 'Use 80 letters or fewer.'
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(trimmed)) return 'Windows does not allow this name.'
  return ''
}
