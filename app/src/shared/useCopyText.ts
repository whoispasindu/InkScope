import { useApp } from './app.ts'
import { askApp } from './engine.ts'

/** Copies a sentence or a command for a paper, and says if it worked. */
export function useCopyText() {
  const { attempt, say } = useApp()
  return (text: string, done = 'Copied.') => void attempt(async () => {
    await askApp('copyText', text)
    say(done)
  })
}
