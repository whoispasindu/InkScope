import { useApp } from './app.ts'

/** Copies a sentence for a paper, and says if it worked. */
export function useCopyText() {
  const { say } = useApp()
  const blocked = () => say('Copying is blocked here. Select the text instead.')
  return (text: string) => {
    if (!navigator.clipboard) return blocked()
    void navigator.clipboard.writeText(text).then(() => say('Copied.'), blocked)
  }
}
