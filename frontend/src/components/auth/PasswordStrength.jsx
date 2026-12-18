import { m } from "framer-motion";

const LEVELS = [
  { label: "", color: "transparent" },
  { label: "Weak", color: "#f43f5e" },
  { label: "Good", color: "#f59e0b" },
  { label: "Strong", color: "#10b981" },
];

// One point each for length, mixed case, and a digit or symbol
function measure(password) {
  return (
    (password.length >= 8 ? 1 : 0) +
    (/[a-z]/.test(password) && /[A-Z]/.test(password) ? 1 : 0) +
    (/[\d\W]/.test(password) ? 1 : 0)
  );
}

function PasswordStrength({ password }) {
  // Too short is always weak, whatever it's made of
  const score = password.length === 0 ? 0 : password.length < 8 ? 1 : measure(password);
  const { label, color } = LEVELS[score];

  return (
    <div className="mt-2.5">
      <div className="flex gap-1.5" aria-hidden="true">
        {[1, 2, 3].map((bar) => (
          <span key={bar} className="h-1.5 flex-1 overflow-hidden rounded-full bg-foreground/12">
            <m.span
              className="block h-full origin-left rounded-full"
              initial={false}
              animate={{ scaleX: score >= bar ? 1 : 0, backgroundColor: color }}
              transition={{ type: "spring", stiffness: 260, damping: 24, delay: bar * 0.04 }}
            />
          </span>
        ))}
      </div>

      <p className="mt-1.5 flex justify-between gap-4 text-xs text-foreground-soft">
        <span>Password must contain at least 8 characters.</span>
        <span role="status" className="font-semibold text-foreground">{label}</span>
      </p>
    </div>
  );
}

export default PasswordStrength;
