import { motion as Motion } from 'framer-motion'
import { pageVariants } from '../utils/motion'

/** Page enter: short fade + 8 px rise. No exit delay and no blur (expensive over 3D canvases). */
export default function PageTransition({ children }) {
  return (
    <Motion.div
      initial="initial"
      animate="enter"
      variants={pageVariants}
      // Keeps the page in one compositing layer. Without it Chrome can skip repainting
      // parts of the dashboard (cards stay blank until hovered), notably at 125-150% zoom.
      style={{ willChange: 'transform, opacity' }}
    >
      {children}
    </Motion.div>
  )
}
