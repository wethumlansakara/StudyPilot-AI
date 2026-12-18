import { Fragment, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, m } from "framer-motion";
import { ArrowRight, Check, FileText, Play, X } from "lucide-react";

import HeroBackdrop from "../components/cinematic/HeroBackdrop";
import Showcase from "../components/cinematic/Showcase";
import Footer from "../components/Footer";
import LearningPath from "../components/LearningPath";
import LecturePage from "../components/LecturePage";
import GlowButton from "../components/ui/GlowButton";
import Reveal from "../components/ui/Reveal";
import TactileButton from "../components/ui/TactileButton";
import { playIntro } from "../lib/intro";
import { buildStudyPath } from "../lib/studyPath";

const EASE = [0.22, 1, 0.36, 1];

/* ---------- What each step of the demo path shows ---------- */

function SummaryScene() {
  return (
    <div>
      <p className="font-display text-2xl font-bold">The transport layer, in short</p>
      <ul className="mt-5 space-y-4 text-lg leading-relaxed">
        {[
          "TCP sets up a connection before sending data. UDP just sends.",
          "Sequence numbers put segments back in order.",
          "Anything not acknowledged in time is sent again.",
        ].map((point) => (
          <li key={point} className="border-l-4 border-marker pl-4">{point}</li>
        ))}
      </ul>
    </div>
  );
}

// A working flashcard, so the step can be tried rather than read about
function CardScene() {
  const [flipped, setFlipped] = useState(false);

  return (
    <button
      type="button"
      onClick={() => setFlipped((current) => !current)}
      className="flex min-h-64 w-full flex-col items-center justify-center rounded-3xl border-2 border-border bg-page px-6 py-8 text-center shadow-[0_6px_0_var(--color-border)] transition-[translate,box-shadow] duration-100 active:translate-y-1.5 active:shadow-none"
    >
      <span className="font-semibold text-brand-500">{flipped ? "Answer" : "Question"}</span>
      <span className="mt-3 text-balance font-display text-2xl font-bold leading-snug">
        {flipped ? "SYN, then SYN-ACK, then ACK" : "What are the three steps of the TCP handshake?"}
      </span>
      <span className="mt-5 text-foreground-soft">{flipped ? "Tap to see the question" : "Tap to flip"}</span>
    </button>
  );
}

const QUIZ_OPTIONS = ["SYN", "SYN-ACK", "ACK", "FIN"];

function QuizScene() {
  const [picked, setPicked] = useState(null);

  return (
    <div>
      <p className="font-display text-2xl font-bold leading-snug">Which message does the server send back first?</p>
      <div className="mt-5 space-y-3">
        {QUIZ_OPTIONS.map((option) => {
          const correct = option === "SYN-ACK";
          const marked = picked !== null && (correct || option === picked);
          const tone = !marked
            ? "border-border shadow-[0_3px_0_var(--color-border)]"
            : correct
            ? "border-emerald-600 bg-emerald-500/12"
            : "border-rose-500 bg-rose-500/10";

          return (
            <button
              key={option}
              type="button"
              onClick={() => setPicked(option)}
              className={`flex min-h-13 w-full items-center justify-between rounded-2xl border-2 bg-page px-5 text-left text-lg font-semibold ${tone}`}
            >
              {option}
              {marked && (correct ? <Check size={22} strokeWidth={3} className="text-emerald-600" /> : <X size={22} strokeWidth={3} className="text-rose-500" />)}
            </button>
          );
        })}
      </div>
      <p role="status" className="mt-4 min-h-7 text-foreground-soft">
        {picked === null ? "Have a go." : picked === "SYN-ACK" ? "Right. The server answers a SYN with SYN-ACK." : "Not quite. The server answers a SYN with SYN-ACK."}
      </p>
    </div>
  );
}

function ExamScene() {
  return (
    <div className="space-y-6">
      {[
        { topic: "Connection setup", score: 92 },
        { topic: "Flow control", score: 84 },
        { topic: "Congestion control", score: 71 },
      ].map((row, index) => (
        <div key={row.topic}>
          <div className="flex items-baseline justify-between">
            <span className="text-lg font-semibold">{row.topic}</span>
            <span className="font-display text-2xl font-bold tabular-nums">{row.score}%</span>
          </div>
          <div className="mt-2 h-3 overflow-hidden rounded-full bg-step">
            <m.div
              className="h-full rounded-full bg-primary"
              initial={{ width: 0 }}
              animate={{ width: `${row.score}%` }}
              transition={{ duration: 0.8, delay: 0.1 + index * 0.1, ease: EASE }}
            />
          </div>
        </div>
      ))}
      <p className="text-sm text-foreground-soft">Example results</p>
    </div>
  );
}

const DEMO = {
  lectures: {
    title: "Start with what you were given",
    text: "Upload the lecture PDF. Every answer, card and question is built from it, and shows you the page it came from.",
    Scene: LecturePage,
  },
  summary: {
    title: "See the whole lecture on one page",
    text: "Read a short or detailed summary before you go into the detail, so the rest has somewhere to go.",
    Scene: SummaryScene,
  },
  cards: {
    title: "Learn the facts that matter",
    text: "Mark cards as known or still learning, then replay only the ones you missed.",
    Scene: CardScene,
  },
  quiz: {
    title: "Find out what you don't know yet",
    text: "Answer multiple choice and written questions from your own notes. Your weak topics become the next drill.",
    Scene: QuizScene,
  },
  exam: {
    title: "Walk in having done it before",
    text: "Fifteen questions across the subject, weighted toward the topics you've struggled with.",
    Scene: ExamScene,
  },
};

const HEADLINE = ["Turn", "lecture", "PDFs", "into", "a", "course", "you", "can"];

const STAGES = buildStudyPath({}).stages;

function Landing() {
  const navigate = useNavigate();
  const [activeKey, setActiveKey] = useState("lectures");

  const activeIndex = STAGES.findIndex((stage) => stage.key === activeKey);
  const stages = STAGES.map((stage, index) => ({ ...stage, detail: "", done: index < activeIndex }));
  const { title, text, Scene } = DEMO[activeKey];
  const nextStage = STAGES[activeIndex + 1];

  return (
    <>
      <main>
        <section className="relative isolate -mt-21 flex min-h-dvh flex-col items-center justify-center overflow-hidden px-5 pb-14 pt-28 text-center sm:px-8">
          <HeroBackdrop />

          <h1 className="mx-auto max-w-5xl text-5xl font-extrabold leading-[1.02] sm:text-7xl xl:text-8xl">
            {HEADLINE.map((word, index) => (
              <Fragment key={word}>
                <span className="rise" style={{ animationDelay: `${index * 0.06}s` }}>{word}</span>{" "}
              </Fragment>
            ))}
            <span className="rise" style={{ animationDelay: "0.5s" }}>
              <span className="marker">finish</span>
            </span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-foreground-soft sm:text-xl">
            StudyPilot reads your lectures and lays out five clear steps from
            first read to practice exam, with an AI tutor beside you.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-5 sm:flex-row">
            <GlowButton icon={ArrowRight} onClick={() => navigate("/register")}>
              Start studying free
            </GlowButton>
            <TactileButton size="lg" variant="secondary" onClick={() => navigate("/login")}>
              I have an account
            </TactileButton>
          </div>
          <button
            type="button"
            onClick={playIntro}
            className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full px-4 font-semibold text-foreground-soft transition-colors hover:bg-foreground/5 hover:text-foreground"
          >
            <Play size={16} />
            Replay intro
          </button>
        </section>

        <Showcase />

        {/* The path, ready to try */}
        <section aria-label="Try the learning path" className="border-y border-border bg-rail">
          <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 lg:py-16">
            <LearningPath stages={stages} currentKey={activeKey} onSelect={(stage) => setActiveKey(stage.key)} label="The five steps. Pick one to try it." />

            <AnimatePresence mode="wait" initial={false}>
              <m.div
                key={activeKey}
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.22, ease: EASE }}
                className="mt-12 grid grid-cols-1 items-center gap-x-16 gap-y-10 lg:min-h-104 lg:grid-cols-2"
              >
                <div>
                  <h2 className="text-3xl font-bold leading-tight sm:text-4xl">{title}</h2>
                  <p className="mt-3 max-w-lg text-lg leading-relaxed text-foreground-soft">{text}</p>
                  <TactileButton
                    variant="accent"
                    className="mt-7"
                    onClick={() => (nextStage ? setActiveKey(nextStage.key) : navigate("/register"))}
                  >
                    {nextStage ? `Next: ${nextStage.label}` : "Start my own path"}
                  </TactileButton>
                </div>
                <Scene />
              </m.div>
            </AnimatePresence>
          </div>
        </section>

        {/* The tutor */}
        <section className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-x-16 gap-y-10 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:py-28">
          <Reveal className="space-y-5 lg:order-last">
            <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-5 py-3 text-lg text-white">
              How does a TCP connection start?
            </p>
            <p className="text-lg leading-relaxed sm:text-xl sm:leading-relaxed">
              With a three-way handshake. The client sends SYN, the server
              replies with SYN-ACK, and the client confirms with ACK.
            </p>
            <p className="inline-flex items-center gap-2 rounded-lg bg-marker px-3 py-1.5 font-semibold text-ink">
              <FileText size={17} />
              Lecture_05.pdf, page 12
            </p>
          </Reveal>

          <Reveal>
            <h2 className="text-3xl font-bold leading-tight sm:text-5xl">Stuck? Ask the tutor that read your lectures.</h2>
            <p className="mt-4 max-w-lg text-lg leading-relaxed text-foreground-soft">
              Answers come only from the PDFs you upload. Tap the page reference
              and the source opens beside the chat, so you can check it yourself.
            </p>
          </Reveal>
        </section>

        <section className="bg-primary text-white">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-8 px-5 py-16 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:py-20">
            <h2 className="max-w-2xl text-4xl font-bold leading-tight sm:text-5xl">Take the first step tonight with one lecture</h2>
            <GlowButton variant="accent" icon={ArrowRight} onClick={() => navigate("/register")} className="shrink-0">
              Create my account
            </GlowButton>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}

export default Landing;
