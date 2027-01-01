/** Milliseconds of the fastest of some tries. Other tests run at the same time and can slow down one try, but slow code is slow in all of them. */
export function fastestTime(work, tries = 5) {
  const times = Array.from({ length: tries }, () => {
    const start = performance.now()
    work()
    return performance.now() - start
  })
  return Math.min(...times)
}
