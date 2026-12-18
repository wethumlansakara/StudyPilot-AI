import { prefersReducedMotion } from "./intro";

// A beat for the 3D scene to burst before the next page takes over
export function celebrate() {
  return prefersReducedMotion() ? Promise.resolve() : new Promise((resolve) => setTimeout(resolve, 750));
}
