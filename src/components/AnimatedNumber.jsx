import { useEffect, useRef, useState } from 'react'
import { animate, useReducedMotion } from 'framer-motion'
import { DURATION, EASE_OUT } from '../utils/motion'

/**
 * Counts smoothly from the previous value to the new one when live data changes.
 * Accepts a number or a string such as "339.0 km/s"; non-numeric text ("Syncing…")
 * is rendered as-is. Decimals follow the input unless `decimals` is given.
 */
export default function AnimatedNumber({ value, decimals, className }) {
  const reduce = useReducedMotion()
  const parsed = parse(value)
  const places = decimals ?? parsed?.places ?? 0
  const [shown, setShown] = useState(parsed ? parsed.num : null)
  const prev = useRef(parsed ? parsed.num : null)

  useEffect(() => {
    if (!parsed) return undefined
    const from = prev.current ?? parsed.num
    prev.current = parsed.num
    if (reduce || from === parsed.num) {
      setShown(parsed.num)
      return undefined
    }
    const controls = animate(from, parsed.num, { duration: DURATION.slow, ease: EASE_OUT, onUpdate: setShown })
    return () => controls.stop()
  }, [parsed?.num, reduce]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!parsed) return <span className={className}>{value ?? '—'}</span>
  const n = shown ?? parsed.num
  return (
    <span className={className}>
      {parsed.prefix}
      {n.toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: places })}
      {parsed.suffix}
    </span>
  )
}

function parse(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null
    const s = String(value)
    return { num: value, places: s.includes('.') ? s.split('.')[1].length : 0, prefix: '', suffix: '' }
  }
  if (typeof value !== 'string') return null
  const m = value.match(/^(\D*?)(-?\d[\d,]*\.?\d*)(.*)$/)
  if (!m) return null
  const raw = m[2].replace(/,/g, '')
  const num = Number(raw)
  if (!Number.isFinite(num)) return null
  return { num, places: raw.includes('.') ? raw.split('.')[1].length : 0, prefix: m[1], suffix: m[3] }
}
