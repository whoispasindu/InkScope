import examplePictures from './examplePictures.json'

export type ExampleId = keyof typeof examplePictures

interface Example {
  id: ExampleId
  name: string
  field: string
  text: string
  by: string
}

const EXAMPLES: readonly Example[] = [
  { id: 'rubber', name: 'Rubber tensile tests', field: 'Materials', text: 'Stress and strain of five rubbers. Excel, five sheets.', by: 'Hatami and others, CC0' },
  { id: 'spectra', name: 'Copper chloride spectra', field: 'Chemistry', text: 'Raman, infrared, absorption and X-ray data.', by: 'Rodriguez and others, CC BY 4.0' },
  { id: 'penguins', name: 'Penguin measurements', field: 'Biology', text: 'Body size of 344 penguins from three species.', by: 'Horst and others, CC0' },
  { id: 'wave', name: 'First gravitational wave', field: 'Physics', text: 'The signal GW150914, with a finished page of six graphs.', by: 'LIGO and Virgo, CC BY 4.0' },
]

function strokeWidthFor(id: ExampleId): number {
  if (id === 'penguins') return 2.6
  if (id === 'spectra') return 1.1
  return 1.6
}

export function Examples({ openingId, busy, onOpen }: { openingId: ExampleId | null; busy: boolean; onOpen: (id: ExampleId) => void }) {
  return (
    <>
      <h2 className="start-examples-title">Examples</h2>
      <p className="start-examples-sub">Real published data. An example opens as a copy, so you can change anything.</p>
      <div className="start-examples-grid">
        {EXAMPLES.map((example) => {
          const opening = openingId === example.id
          const strokeWidth = strokeWidthFor(example.id)
          return (
            <button
              key={example.id}
              type="button"
              className="start-card"
              disabled={busy}
              aria-busy={opening}
              onClick={() => onOpen(example.id)}
            >
              <span className="start-card-pic">
                <svg className="start-thumb" viewBox="0 0 96 56" preserveAspectRatio="none" aria-hidden="true">
                  {examplePictures[example.id].map(([d = '', color = '--data-1'], index) => (
                    <path
                      key={index}
                      d={d}
                      fill="none"
                      stroke={`var(${color})`}
                      strokeWidth={strokeWidth}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                </svg>
              </span>
              <span className="start-card-body">
                <span className="start-card-top">
                  <span className="start-card-field">{example.field}</span>
                  {opening && <span className="start-card-opening" role="status">Opening…</span>}
                </span>
                <span className="start-card-name">{example.name}</span>
                <span className="start-card-text">{example.text}</span>
                <span className="start-card-source">{example.by}</span>
              </span>
            </button>
          )
        })}
      </div>
    </>
  )
}
