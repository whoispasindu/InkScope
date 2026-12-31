import { useEffect, useState } from 'react'
import { useApp } from '../shared/app.ts'
import { askApp, type NamedStyle } from '../shared/engine.ts'

/** The styles that the user saved on this computer, for use in every project. */
export function useSavedStyles() {
  const { attempt } = useApp()
  const [styles, setStyles] = useState<NamedStyle[]>([])
  useEffect(() => {
    let open = true
    void askApp('savedStyles').then((saved) => open && setStyles(saved), () => {})
    return () => {
      open = false
    }
  }, [])
  /** True if it worked. A problem is told to the user. */
  const keep = async (work: () => Promise<NamedStyle[]>) => {
    const saved = await attempt(work)
    if (saved) setStyles(saved)
    return Boolean(saved)
  }
  return { styles, saveStyle: (style: NamedStyle) => keep(() => askApp('saveStyle', style)), removeStyle: (name: string) => keep(() => askApp('removeStyle', name)) }
}
