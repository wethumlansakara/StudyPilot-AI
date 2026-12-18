import { useMemo } from "react";

import { activityGrid } from "../../lib/activity";

const LEVELS = ["bg-foreground/8", "bg-brand-500/30", "bg-brand-500/55", "bg-brand-500/80", "bg-brand-500"];

const levelOf = (count) => (count >= 6 ? 4 : count >= 4 ? 3 : count >= 2 ? 2 : count);

// Twelve weeks of study, one square per day, darker for more activity
function ActivityGrid({ dates }) {
  const days = useMemo(() => activityGrid(dates, 12), [dates]);
  const activeDays = days.filter((day) => day.count > 0).length;

  return (
    <figure>
      <p className="text-foreground-soft">
        <span className="font-display text-4xl font-bold tabular-nums text-foreground">{activeDays}</span>{" "}
        {activeDays === 1 ? "day" : "days"} of study in 12 weeks
      </p>

      <div aria-hidden="true" className="mt-5 grid max-w-md grid-flow-col grid-rows-7 gap-1 sm:gap-1.5">
        {days.map((day) => (
          <span
            key={day.key}
            title={day.isFuture ? undefined : `${day.name}: ${day.count || "nothing"} done`}
            className={`aspect-square rounded-[4px] ${day.isFuture ? "" : LEVELS[levelOf(day.count)]} ${day.isToday ? "ring-2 ring-marker-edge" : ""}`}
          />
        ))}
      </div>

      <figcaption aria-hidden="true" className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
        Less
        {LEVELS.map((level) => (
          <span key={level} className={`h-3 w-3 rounded-[3px] ${level}`} />
        ))}
        More
      </figcaption>
    </figure>
  );
}

export default ActivityGrid;
