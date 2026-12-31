import type { MarkText } from './figureMarks.ts'

const ANCHOR = { left: 'start', middle: 'middle', right: 'end' } as const
const DEGREES = { none: 0, up: -90, down: 90 }

/** Texts of a figure, inside an SVG that is measured in millimetres. */
export function MarkTexts({ texts }: { texts: MarkText[] }) {
  return texts.map(({ x, y, text, size, align, turn, bold, color }, index) => (
    <text
      key={index}
      x={x}
      y={y}
      fontSize={size}
      fontWeight={bold ? 700 : undefined}
      fill={color}
      textAnchor={ANCHOR[align]}
      transform={turn === 'none' ? undefined : `rotate(${DEGREES[turn]} ${x} ${y})`}
      xmlSpace="preserve"
    >
      {text}
    </text>
  ))
}
