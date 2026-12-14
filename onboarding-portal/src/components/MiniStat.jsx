import { Card, Stat } from '../ui/index.js'

/**
 * A single analytics tile: a number with a label and a coloured icon chip.
 * Used for the computed overview strips on the Users and Teams pages.
 */
export default function MiniStat({ title, value, icon, color, background, loading, hint }) {
  return (
    <Card className="group h-full" hover bodyClassName="p-4">
      <div className="flex items-start justify-between gap-3">
        <Stat title={title} value={value} loading={loading} />
        <div
          className="grid size-11 shrink-0 place-items-center rounded-xl text-xl ring-1 ring-inset ring-black/5 transition-transform duration-300 group-hover:scale-105"
          style={{ background, color }}
        >
          {icon}
        </div>
      </div>
      {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}
    </Card>
  )
}
