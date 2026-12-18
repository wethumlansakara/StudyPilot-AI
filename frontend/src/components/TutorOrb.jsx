import "./TutorOrb.css";

const LINES = ["M14 16H30", "M14 22H30", "M14 28H24"];

// The tutor at work. `state` is "searching", "reading" or "writing".
function TutorOrb({ state }) {
  return (
    <span aria-hidden="true" className="tutor-orb" data-state={state}>
      <svg viewBox="0 0 44 44">
        <g data-layer="searching">
          <g className="orb-lens">
            <circle cx="20.5" cy="20.5" r="6.5" />
            <path d="M25.5 25.5 30 30" />
          </g>
        </g>
        <g data-layer="reading">
          <g opacity="0.55">
            {LINES.map((line) => (
              <path key={line} d={line} />
            ))}
          </g>
          {LINES.map((line) => (
            <path key={line} d={line} pathLength="1" className="orb-highlight" />
          ))}
        </g>
        <g data-layer="writing">
          <path pathLength="1" className="orb-ink" d="M11 25C14 15 17 15 17 21S21 28 23 21S27 15 28 21S31 25 34 20" />
        </g>
      </svg>
    </span>
  );
}

export default TutorOrb;
