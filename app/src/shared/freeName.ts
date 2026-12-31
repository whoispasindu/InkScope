/** The name with a number if another graph or page already has it. */
export function freeName(name: string, others: { name: string }[]): string {
  const taken = new Set(others.map((other) => other.name.toLowerCase()))
  let free = name
  for (let i = 2; taken.has(free.toLowerCase()); i++) free = `${name} ${i}`
  return free
}
