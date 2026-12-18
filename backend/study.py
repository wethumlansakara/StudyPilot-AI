"""
Study rules with no database or web code in them: when a flashcard
comes back (SM-2) and how long a study streak is.
"""

from datetime import date, datetime, time, timedelta, tzinfo


# ============================================================
# SPACED REPETITION (SM-2)
# ============================================================

MINIMUM_EASE = 1.3
MAX_INTERVAL_DAYS = 365

# SM-2 grades recall from 0 to 5, and 3 or more is a pass. The two
# buttons map to "correct, with some effort" and "wrong, but the
# answer felt familiar".
QUALITY_GOT_IT = 4
QUALITY_STILL_LEARNING = 2


def sm2(
    quality: int,
    ease_factor: float,
    interval_days: int,
    repetitions: int
) -> tuple[float, int, int]:
    """
    One SM-2 step. Returns the new (ease_factor, interval_days,
    repetitions) after recalling a card with the given quality.
    """

    if not 0 <= quality <= 5:
        raise ValueError("quality must be between 0 and 5")

    if quality < 3:
        repetitions = 0
        interval_days = 1

    else:
        repetitions += 1

        if repetitions == 1:
            interval_days = 1
        elif repetitions == 2:
            interval_days = 6
        else:
            interval_days = round(interval_days * ease_factor)

    missed = 5 - quality
    ease_factor += 0.1 - missed * (0.08 + missed * 0.02)

    return (
        round(max(MINIMUM_EASE, ease_factor), 2),
        min(interval_days, MAX_INTERVAL_DAYS),
        repetitions
    )


def end_of_day(now: datetime, timezone: tzinfo) -> datetime:
    """
    The moment the student's current calendar day ends.
    """

    tomorrow = now.astimezone(timezone).date() + timedelta(days=1)

    return datetime.combine(tomorrow, time.min, tzinfo=timezone)


def is_due(next_review_at: datetime | None, day_end: datetime) -> bool:
    """
    Due today: never scheduled, or scheduled for today or earlier.
    """

    return next_review_at is None or next_review_at < day_end


def schedule_review(
    card: dict,
    is_known: bool,
    now: datetime,
    timezone: tzinfo
) -> dict:
    """
    The card's schedule after it is marked "Got it" (is_known) or
    "Still learning".

    Extra practice on a card that isn't due can't push it further
    away, and missing the same card twice in a day counts once.
    """

    due = is_due(card["next_review_at"], end_of_day(now, timezone))

    if not due and (is_known or card["repetitions"] == 0):
        return {
            "ease_factor": card["ease_factor"],
            "interval_days": card["interval_days"],
            "repetitions": card["repetitions"],
            "next_review_at": card["next_review_at"]
        }

    ease_factor, interval_days, repetitions = sm2(
        QUALITY_GOT_IT if is_known else QUALITY_STILL_LEARNING,
        card["ease_factor"],
        card["interval_days"],
        card["repetitions"]
    )

    return {
        "ease_factor": ease_factor,
        "interval_days": interval_days,
        "repetitions": repetitions,
        "next_review_at": now + timedelta(days=interval_days)
    }


# ============================================================
# STREAKS
# ============================================================

def current_streak(days: set[date], today: date) -> int:
    """
    Days in a row with study activity, ending today - or yesterday,
    so the streak isn't lost before today's studying has started.
    """

    day = today if today in days else today - timedelta(days=1)
    streak = 0

    while day in days:
        streak += 1
        day -= timedelta(days=1)

    return streak


def longest_streak(days: set[date]) -> int:
    """
    The most days in a row that ever had study activity.
    """

    longest = 0

    for day in days:
        if day - timedelta(days=1) not in days:
            length = 1

            while day + timedelta(days=length) in days:
                length += 1

            longest = max(longest, length)

    return longest
