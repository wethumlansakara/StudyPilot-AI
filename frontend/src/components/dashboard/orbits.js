// The mastery centrepiece, shared by the 3D scene and the flat drawing that
// stands in for it. A radius of 1 is 90% of the way to the edge of its box.

// Royal blue to warm gold by way of cyan: [position, colour] along the arc
export const ARC_COLORS = [
  [0, "#2257f0"],
  [0.5, "#35bdf2"],
  [0.76, "#dcc27a"],
  [1, "#f9a91b"],
];

export const NODE_COLORS = { blue: "#2f6bff", cyan: "#2cb8ee", iris: "#8467f3", gold: "#f9ae26" };

// The halo that carries the arc
export const MAIN_RADIUS = 0.86;

// The other two. `tilt` leans a halo away from you and `lean` is the way it
// leans, in degrees. `spin` and `swing` are radians a second, and the two
// halos go opposite ways. `nodes` are places along the halo, in turns.
export const HALOS = [
  {
    radius: 1,
    width: 0.022,
    tilt: 56,
    lean: -24,
    spin: 0.34,
    swing: 0.07,
    nodes: [0.06, 0.45, 0.78],
    sizes: [0.036, 0.024, 0.03],
    colors: ["blue", "gold", "iris"],
  },
  {
    radius: 0.72,
    width: 0.018,
    tilt: 50,
    lean: 48,
    spin: -0.5,
    swing: -0.1,
    nodes: [0.2, 0.7],
    sizes: [0.028, 0.022],
    colors: ["cyan", "blue"],
  },
];
