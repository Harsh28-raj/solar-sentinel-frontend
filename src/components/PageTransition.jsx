import { motion as Motion } from 'framer-motion'
import { pageVariants } from '../utils/motion'

/** Page enter: short fade + 8 px rise. No exit delay and no blur (expensive over 3D canvases). */
export default function PageTransition({ children }) {
  return (
    <Motion.div initial="initial" animate="enter" variants={pageVariants}>
      {children}
    </Motion.div>
  )
}
