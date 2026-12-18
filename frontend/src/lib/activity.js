function dayKey(date) {
  const value = new Date(date);

  return `${value.getFullYear()}-${value.getMonth()}-${value.getDate()}`;
}

// The backend counts study events per calendar day, as
// [{ date: "2026-12-18", count: 3 }]. The charts below take one local
// date per event.
export function datesFromDays(days) {
  return days.flatMap(({ date, count }) => Array(count).fill(new Date(`${date}T12:00:00`)));
}

// Every day of the last `weeks` weeks, Monday first, ending this Sunday,
// with how many things were done on it
export function activityGrid(dates, weeks) {
  const counts = new Map();

  for (const date of dates) {
    const key = dayKey(date);

    counts.set(key, (counts.get(key) || 0) + 1);
  }

  const today = new Date();
  const start = new Date(today);

  start.setDate(today.getDate() - ((today.getDay() + 6) % 7) - (weeks - 1) * 7);

  return Array.from({ length: weeks * 7 }, (_, index) => {
    const day = new Date(start);

    day.setDate(start.getDate() + index);

    const key = dayKey(day);

    return {
      key,
      name: day.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }),
      count: counts.get(key) || 0,
      isToday: key === dayKey(today),
      isFuture: day > today,
    };
  });
}

// How many dates fall in each of the last `weeks` seven-day spans, oldest
// first, in the shape <Columns> takes
export function perWeek(dates, weeks) {
  const WEEK = 7 * 24 * 60 * 60 * 1000;
  const now = Date.now();
  const short = (time) => new Date(time).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const times = dates.map((date) => new Date(date).getTime());

  return Array.from({ length: weeks }, (_, index) => {
    const to = now - (weeks - 1 - index) * WEEK;
    const from = to - WEEK;

    return {
      key: index,
      value: times.filter((time) => time > from && time <= to).length,
      label: short(to),
      title: `${short(from)} to ${short(to)}`,
    };
  });
}

// Monday to Sunday of the current week
export function currentWeek(dates) {
  const activeDays = new Set(dates.map(dayKey));
  const today = new Date();
  const monday = new Date(today);

  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));

  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(monday);

    day.setDate(monday.getDate() + index);

    return {
      key: dayKey(day),
      initial: day.toLocaleDateString(undefined, { weekday: "narrow" }),
      name: day.toLocaleDateString(undefined, { weekday: "long" }),
      active: activeDays.has(dayKey(day)),
      isToday: dayKey(day) === dayKey(today),
      isFuture: day > today,
    };
  });
}
