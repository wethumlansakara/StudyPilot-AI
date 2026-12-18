import { Link } from "react-router-dom";
import { Zap } from "lucide-react";

import PathBar from "./ui/PathBar";
import ScoreRing from "./ui/ScoreRing";
import { scoreTone, subjectStyle, TONE_BAR } from "./ui/helpers";

function TopicChip({ topic, onPractise, disabled }) {
  const accuracy = Math.round(topic.accuracy_percent);

  return (
    <button
      type="button"
      onClick={() => onPractise(topic)}
      disabled={disabled}
      aria-label={`Practise ${topic.topic}: ${accuracy}%, ${topic.total_correct} of ${topic.total_answered} correct`}
      title={`Practise ${topic.topic}`}
      className="group/topic relative z-10 inline-flex min-h-11 max-w-full items-center gap-2.5 rounded-3xl border border-border bg-surface py-1.5 pl-3.5 pr-3 text-left text-[15px] font-semibold transition-colors hover:border-brand-400 hover:bg-hover disabled:opacity-50"
    >
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${TONE_BAR[scoreTone(accuracy)]}`} />
      <span className="line-clamp-2 min-w-0 break-words leading-snug">{topic.topic}</span>
      <span className="shrink-0 tabular-nums text-foreground-soft">{accuracy}%</span>
      <Zap size={15} className="shrink-0 text-brand-500 transition-transform group-hover/topic:scale-125" />
    </button>
  );
}

function SubjectArea({ subject, path, score, topics, onPractise, disabled }) {
  return (
    <li
      style={subjectStyle(subject.id)}
      className="open-row flex flex-col border-t border-hairline py-6"
    >
      <div className="flex items-center gap-4">
        <ScoreRing id={`subject:${subject.id}`} value={score} size={64} stroke={10} label="Average quiz score" />
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-bold leading-snug">
            {/* Stretched link: the whole area opens the subject */}
            <Link to={`/subjects/${subject.id}`} viewTransition className="line-clamp-2 break-words after:absolute after:inset-0">
              {subject.name}
            </Link>
          </h3>
          <div className="mt-2.5 flex items-center gap-3">
            <PathBar path={path} className="max-w-36 flex-1" />
            <span aria-hidden="true" className="text-sm tabular-nums text-foreground-soft">
              {path.doneCount}/{path.stages.length}
            </span>
          </div>
        </div>
      </div>

      {topics.length > 0 ? (
        <ul aria-label={`Topics to practise in ${subject.name}`} className="mt-4 flex flex-wrap gap-2">
          {topics.map((topic) => (
            <li key={topic.topic} className="min-w-0 max-w-full">
              <TopicChip topic={topic} onPractise={onPractise} disabled={disabled} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-[15px] text-foreground-soft">
          {score === null ? "Take a quiz to see its topics here." : "None of your weakest topics are in this one."}
        </p>
      )}
    </li>
  );
}

// Every subject with its average score, its five steps and the topics that
// need work, weakest first. `topics` is the backend's list of the weakest.
function MasteryMap({ subjects, pathBySubject, scoreBySubject, topics, onPractise, disabled }) {
  const scoreOf = (subject) => scoreBySubject[subject.id] ?? null;
  const ordered = [...subjects].sort((a, b) => (scoreOf(a) ?? 101) - (scoreOf(b) ?? 101));

  return (
    <ul className={`grid grid-cols-1 gap-x-10 ${subjects.length > 1 ? "sm:grid-cols-2" : ""}`}>
      {ordered.map((subject) => (
        <SubjectArea
          key={subject.id}
          subject={subject}
          path={pathBySubject[subject.id]}
          score={scoreOf(subject)}
          topics={topics.filter((topic) => Number(topic.subject_id) === Number(subject.id))}
          onPractise={onPractise}
          disabled={disabled}
        />
      ))}
    </ul>
  );
}

export default MasteryMap;
