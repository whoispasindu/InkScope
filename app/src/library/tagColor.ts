const TAG_COLORS = [
  'var(--data-1)',
  'var(--data-2)',
  'var(--data-3)',
  'var(--data-4)',
  'var(--data-5)',
  'var(--icon-teal)',
  'var(--icon-orange)',
  'var(--text-tag)',
  'var(--data-rest)',
] as const

/** Picks a stable theme color variable for a tag from its name alone. */
export function tagColor(name: string): string {
  const clean = name.trim().toLowerCase()
  let sum = 0
  for (let i = 0; i < clean.length; i += 1) sum += clean.charCodeAt(i) * (i + 1)
  return TAG_COLORS[sum % TAG_COLORS.length]
}
