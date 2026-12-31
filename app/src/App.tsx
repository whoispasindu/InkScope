import { useEffect, useState } from 'react'

declare global {
  interface Window {
    inkscope?: { ping(): Promise<string> }
  }
}

// Placeholder until the screens are designed in Phase 1.
export default function App() {
  const [status, setStatus] = useState(
    window.inkscope ? 'Starting the calculation engine…' : 'Open this page in the InkScope app.',
  )

  useEffect(() => {
    window.inkscope?.ping().then(
      () => setStatus('The calculation engine is ready.'),
      (error: Error) => setStatus(`The calculation engine did not start. ${error.message}`),
    )
  }, [])

  return (
    <main>
      <h1>InkScope</h1>
      <p role="status">{status}</p>
    </main>
  )
}
