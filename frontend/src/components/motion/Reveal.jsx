import { motion, useReducedMotion } from 'motion/react'

const directions = {
  up: { y: 24 },
  down: { y: -24 },
  left: { x: 24 },
  right: { x: -24 },
}

export function Reveal({
  children,
  className,
  delay = 0,
  direction = 'up',
  distance,
  amount = 0.18,
}) {
  const reduceMotion = useReducedMotion()
  const offset = distance ?? directions[direction]

  return (
    <motion.div
      className={className}
      initial={reduceMotion ? false : { opacity: 0, ...offset }}
      whileInView={reduceMotion ? undefined : { opacity: 1, x: 0, y: 0 }}
      viewport={{ once: true, amount }}
      transition={{ duration: reduceMotion ? 0 : 0.48, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  )
}
