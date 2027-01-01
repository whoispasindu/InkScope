/** Milliseconds of the processor for this work. The time on the clock would also count the other tests that run at the same time. */
export function processorTime(work) {
  const before = process.cpuUsage()
  work()
  const { user, system } = process.cpuUsage(before)
  return (user + system) / 1000
}
