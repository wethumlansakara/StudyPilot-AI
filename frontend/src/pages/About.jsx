import {
  BarChart3,
  Bot,
  FileText,
  GraduationCap,
  Sparkles,
  Target,
} from "lucide-react";

import Navbar from "../components/Navbar";
import PublicNavbar from "../components/PublicNavbar";
import Footer from "../components/Footer";

const HELP_ITEMS = [
  {
    icon: FileText,
    title: "Organizing study materials",
    description:
      "Upload lecture PDFs and keep them organized by subject in one place.",
  },
  {
    icon: GraduationCap,
    title: "Understanding lecture notes",
    description:
      "Generate short or detailed AI summaries of your uploaded material.",
  },
  {
    icon: Bot,
    title: "Asking questions about PDFs",
    description:
      "Chat with an AI assistant that answers using only your own materials, with page citations.",
  },
  {
    icon: Sparkles,
    title: "Creating study support",
    description:
      "Generate practice quizzes, full exams, and flashcards straight from your notes.",
  },
  {
    icon: BarChart3,
    title: "Tracking learning progress",
    description:
      "See quiz scores, flashcard mastery, and the topics you need to review most.",
  },
];

function About() {
  const isAuthenticated = Boolean(
    localStorage.getItem("access_token")
  );

  return (
    <div className="min-h-screen bg-page text-foreground">
      {isAuthenticated ? <Navbar /> : <PublicNavbar />}

      <main className="mx-auto max-w-4xl px-4 py-14 sm:px-6">

        <p className="text-sm font-semibold uppercase tracking-widest text-indigo-500">
          About
        </p>

        <h1 className="mt-2 text-4xl font-bold">
          About StudyPilot AI
        </h1>

        <p className="mt-4 max-w-2xl text-lg leading-8 text-foreground-soft">
          StudyPilot AI is an AI-powered study assistant designed to help
          students organize study materials, understand lecture content,
          ask questions, and prepare more effectively for exams.
        </p>

        <section className="mt-12 rounded-2xl border border-border bg-surface p-8">
          <div className="flex items-center gap-2 text-indigo-500">
            <Target size={18} />
            <p className="text-sm font-semibold uppercase tracking-wide">
              Our Mission
            </p>
          </div>

          <p className="mt-3 text-xl font-semibold text-foreground">
            Make studying smarter, simpler, and more personalized with AI.
          </p>
        </section>

        <section className="mt-12">
          <h2 className="text-2xl font-bold">
            What StudyPilot AI Helps With
          </h2>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {HELP_ITEMS.map((item) => {
              const Icon = item.icon;

              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-border bg-surface p-5"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600/10 text-indigo-500">
                    <Icon size={18} />
                  </div>

                  <p className="mt-4 font-semibold text-foreground">
                    {item.title}
                  </p>

                  <p className="mt-1.5 text-sm text-foreground-soft">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="mt-12">
          <h2 className="text-2xl font-bold">
            Why StudyPilot AI?
          </h2>

          <p className="mt-4 max-w-2xl leading-7 text-foreground-soft">
            Studying from scattered PDFs and long lecture slides is slow
            and hard to keep track of. StudyPilot AI keeps everything in
            one organized workspace, and uses AI grounded in your own
            uploaded material — not the open internet — so answers,
            summaries, quizzes, and flashcards stay accurate to what you
            were actually taught. The goal is simple: spend less time
            hunting through notes, and more time actually learning.
          </p>
        </section>

      </main>

      <Footer />
    </div>
  );
}

export default About;
