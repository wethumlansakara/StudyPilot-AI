import { m } from "framer-motion";

// Counts per period. `columns` is [{ key, value, label, title }]; the
// label goes under the column and the title spells out the period. Fills
// the height of its flex-column parent.
function Columns({ columns, label }) {
  const max = Math.max(1, ...columns.map((column) => column.value));

  return (
    <ol aria-label={label} className="flex flex-1 items-stretch gap-2">
      {columns.map((column) => (
        <li key={column.key} title={`${column.title}: ${column.value}`} className="group flex min-w-0 flex-1 flex-col text-center max-sm:nth-[odd]:[&>:last-child]:invisible">
          <span className="sr-only">{column.title}: {column.value}</span>
          <span aria-hidden="true" className="flex flex-1 flex-col justify-end border-b border-border">
            <span className="text-sm font-semibold tabular-nums text-foreground-soft">{column.value || ""}</span>
            <m.span
              className="mx-auto mt-1 w-full max-w-10 origin-bottom rounded-t bg-brand-500 group-hover:brightness-110"
              style={{ height: `${(column.value / max) * 82}%` }}
              initial={{ scaleY: 0 }}
              whileInView={{ scaleY: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            />
          </span>
          <span aria-hidden="true" className="mt-2 flex justify-center whitespace-nowrap text-xs text-muted-foreground">{column.label}</span>
        </li>
      ))}
    </ol>
  );
}

export default Columns;
