// Shared motion system. Only transform and opacity are animated (GPU-friendly);
// framer-motion's <MotionConfig reducedMotion="user"> in App honours the OS setting.

export const EASE_OUT = [0.2, 0.8, 0.2, 1]
export const EASE_IN = [0.4, 0, 1, 1]

export const DURATION = {
  fast: 0.15, // hovers, presses, toggles
  base: 0.22, // panels, cards, page enter
  slow: 0.6, // number count-ups, gauges
}

export const pageVariants = {
  initial: { opacity: 0, y: 8 },
  enter: { opacity: 1, y: 0, transition: { duration: DURATION.base, ease: EASE_OUT } },
  // No exit animation: the old page leaves at once so navigation feels instant
}

// Kept for compatibility with existing imports; page timing now lives in pageVariants.
export const pageTransition = { duration: DURATION.base, ease: EASE_OUT }

/** Stagger container + item for lists of cards. */
export const staggerContainer = {
  hidden: {},
  show: { transition: { staggerChildren: 0.05, delayChildren: 0.04 } },
}

export const staggerItem = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: DURATION.base, ease: EASE_OUT } },
}
