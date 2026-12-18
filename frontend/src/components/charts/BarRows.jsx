import { Link } from "react-router-dom";
import { m } from "framer-motion";

// Ranked horizontal bars on one shared scale, each with its name and value
// written out. `rows` is [{ key, label, detail?, value, display?, to?, bar? }];
// `target` marks a line across every bar, on the same scale as `max`.
function BarRows({ rows, max, target, label }) {
  return (
    <ul aria-label={label} className="space-y-1">
      {rows.map((row) => {
        const Row = row.to ? Link : "div";

        return (
          <li key={row.key}>
            <Row
              {...(row.to ? { to: row.to } : {})}
              className={`-mx-3 block rounded-xl px-3 py-2.5 ${row.to ? "transition-colors hover:bg-foreground/5" : ""}`}
            >
              <span className="flex items-baseline justify-between gap-4">
                <span className="min-w-0 truncate font-semibold">{row.label}</span>
                <span className="shrink-0">
                  {row.detail && <span className="mr-3 text-sm text-muted-foreground">{row.detail}</span>}
                  <span className="font-display text-lg font-bold tabular-nums">{row.display ?? row.value.toLocaleString()}</span>
                </span>
              </span>

              <span className="relative mt-2 block h-3 rounded-full bg-foreground/8">
                <m.span
                  className={`absolute inset-y-0 left-0 rounded-full ${row.bar || "bg-brand-500"}`}
                  initial={{ width: 0 }}
                  whileInView={{ width: `${max ? (row.value / max) * 100 : 0}%` }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                />
                {target !== undefined && (
                  <span aria-hidden="true" className="absolute -inset-y-1 w-0.5 bg-foreground/55" style={{ left: `${(target / max) * 100}%` }} />
                )}
              </span>
            </Row>
          </li>
        );
      })}
    </ul>
  );
}

export default BarRows;
