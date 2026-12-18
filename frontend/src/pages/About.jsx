import { Bot, FolderOpen, LineChart, PencilLine, ScrollText } from "lucide-react";

import Footer from "../components/Footer";
import PageBody from "../components/PageBody";
import PublicHero from "../components/PublicHero";
import Reveal from "../components/ui/Reveal";
import { usePageTitle } from "../lib/usePageTitle";

const HELP_ITEMS = [
  {
    icon: FolderOpen,
    title: "Organize your material",
    description: "Upload lecture PDFs and keep them together by subject, in one place.",
  },
  {
    icon: ScrollText,
    title: "Understand the lecture",
    description: "Get a short or detailed summary of a single PDF or a whole subject.",
  },
  {
    icon: Bot,
    title: "Ask questions",
    description: "The AI tutor answers using only your own material, and cites the page.",
  },
  {
    icon: PencilLine,
    title: "Practise",
    description: "Create quizzes, full exams and flashcards straight from your notes.",
  },
  {
    icon: LineChart,
    title: "See what to review",
    description: "Track quiz scores and flashcards, and find the topics that need more work.",
  },
];

function About() {
  usePageTitle("About");

  return (
    <>
      <PublicHero
        title={
          <>
            Studying should feel <span className="marker">lighter</span> than this.
          </>
        }
        description="StudyPilot AI helps students organize their material, understand their lectures and prepare for exams with confidence."
      />

      <PageBody>
        <Reveal className="grid grid-cols-1 gap-x-20 gap-y-6 py-8 lg:grid-cols-[1fr_1.4fr] lg:py-16">
          <h2 className="text-2xl font-bold sm:text-3xl">Why it exists</h2>
          <p className="text-xl leading-relaxed text-foreground-soft">
            Scattered PDFs and long slide decks are slow to study from and hard
            to keep track of. StudyPilot keeps everything in one workspace and
            uses AI grounded in your own uploads, so answers, summaries, quizzes
            and flashcards stay true to what you were taught. You spend less
            time hunting through notes and more time learning.
          </p>
        </Reveal>

        <section className="mt-16 lg:mt-24">
          <Reveal>
            <h2 className="text-2xl font-bold sm:text-3xl">What it helps with</h2>
          </Reveal>

          <dl className="mt-10">
            {HELP_ITEMS.map(({ icon: Icon, title, description }) => (
              <Reveal
                key={title}
                className="grid grid-cols-1 gap-x-20 gap-y-3 border-t border-border py-7 lg:grid-cols-[1fr_1.4fr] lg:items-center lg:py-8"
              >
                <dt className="flex items-center gap-4 font-display text-2xl font-bold sm:gap-5">
                  <span aria-hidden="true" className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-marker text-ink shadow-[0_4px_0_var(--color-marker-edge)]">
                    <Icon size={24} />
                  </span>
                  {title}
                </dt>
                <dd className="max-w-2xl text-lg leading-relaxed text-foreground-soft">{description}</dd>
              </Reveal>
            ))}
          </dl>
        </section>
      </PageBody>

      <Footer />
    </>
  );
}

export default About;
