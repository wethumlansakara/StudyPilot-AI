// Short taps on phones that can vibrate. Does nothing anywhere else.
const PATTERNS = {
  tick: 8,
  good: 15,
  done: [18, 60, 30],
};

export function buzz(kind) {
  navigator.vibrate?.(PATTERNS[kind]);
}
