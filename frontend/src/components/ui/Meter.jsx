import { m } from "framer-motion";

// Thin progress line that fills when scrolled into view.
function Meter({ value, tone = "bg-primary", className = "" }) {
  return (
    <div className={`h-2 overflow-hidden rounded-full bg-foreground/10 ${className}`}>
      <m.div
        className={`h-full rounded-full ${tone}`}
        initial={{ width: 0 }}
        whileInView={{ width: `${Math.min(100, Math.max(0, value))}%` }}
        viewport={{ once: true }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
      />
    </div>
  );
}

export default Meter;
