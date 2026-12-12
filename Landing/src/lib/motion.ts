/**
 * APEX Agent Framework — Motion Tokens
 * Single easing curve and short purposeful durations per Unslop specification.
 */

import { Variants, Transition } from "motion/react";

export const MOTION_TIMING = {
  micro: 0.15,
  standard: 0.28,
  textReveal: 0.38,
  section: 0.42,
} as const;

export const MOTION_EASE = {
  enter: [0.22, 1, 0.36, 1] as const,
  interface: [0.22, 1, 0.36, 1] as const,
} as const;

export const transitions = {
  enter: (delay = 0): Transition => ({
    duration: MOTION_TIMING.section,
    delay,
    ease: MOTION_EASE.enter,
  }),
  micro: (delay = 0): Transition => ({
    duration: MOTION_TIMING.micro,
    delay,
    ease: MOTION_EASE.interface,
  }),
};

export const sectionVariants: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: MOTION_TIMING.section,
      ease: MOTION_EASE.enter,
    },
  },
};
