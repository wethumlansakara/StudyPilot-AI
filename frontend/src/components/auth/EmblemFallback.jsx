// The crystal drawn flat, for devices without WebGL2 and for people who
// asked for less motion. Colours follow the form through `data-mode`.
function EmblemFallback({ mode }) {
  return (
    <div className="emblem-flat" data-mode={mode}>
      <svg viewBox="-120 -120 240 240" fill="none">
        <defs>
          <linearGradient id="emblem-glass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--glass-1)" stopOpacity="0.75" />
            <stop offset="0.5" stopColor="#6366f1" stopOpacity="0.4" />
            <stop offset="1" stopColor="var(--glass-2)" stopOpacity="0.65" />
          </linearGradient>
        </defs>

        {[
          { rx: 96, ry: 34, turn: -16, color: "var(--ring-1)" },
          { rx: 104, ry: 48, turn: 32, color: "var(--ring-2)" },
          { rx: 112, ry: 26, turn: 8, color: "var(--ring-3)" },
        ].map((ring) => (
          <g key={ring.color} transform={`rotate(${ring.turn})`}>
            <ellipse
              rx={ring.rx}
              ry={ring.ry}
              style={{ stroke: ring.color }}
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray="0.1 11"
              className="emblem-flat-ring"
            />
          </g>
        ))}

        <g className="emblem-flat-edges" strokeWidth="2" strokeLinejoin="round">
          <path d="M0-84 46-38V38L0 84-46 38V-38Z" fill="url(#emblem-glass)" />
          <path d="M0-84-18-30V46L0 84 24 46V-30ZM-46-38-18-30 24-30 46-38M-46 38-18 46 24 46 46 38" opacity="0.7" />
        </g>

        <path d="M24-24 8 8-8-8Z" fill="var(--needle-1)" />
        <path d="M-24 24-8-8 8 8Z" fill="var(--needle-2)" />
      </svg>
    </div>
  );
}

export default EmblemFallback;
