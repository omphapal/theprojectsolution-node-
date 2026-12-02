/** Shared timing and easing roles for Motion (motion/react) interactions. CSS mirrors these in globals.css. */
export const MOTION_TOKENS = {
  duration: {
    fast: 0.15,
    standard: 0.22,
    slow: 0.42,
    reveal: 0.7,
    drawer: 0.28,
  },
  ease: {
    standard: [0.22, 1, 0.36, 1],
    enter: [0.2, 0.8, 0.2, 1],
  },
} as const;
