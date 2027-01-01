import type { Transition } from "framer-motion";

export const WIN12_SPRING_SNAPPY: Transition = {
  type: "spring",
  stiffness: 400,
  damping: 32,
  mass: 0.9,
};

export const WIN12_SPRING_FLUID: Transition = {
  type: "spring",
  stiffness: 320,
  damping: 29,
  mass: 1,
};

export const WIN12_EASE_OUT = [0.22, 1, 0.36, 1] as const;
