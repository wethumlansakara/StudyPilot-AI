import { Mail } from "lucide-react";

import Navbar from "../components/Navbar";
import PublicNavbar from "../components/PublicNavbar";
import Footer from "../components/Footer";
import { GithubIcon, LinkedinIcon } from "../components/BrandIcons";
import {
  AUTHOR_NAME,
  AUTHOR_TITLE,
  CONTACT_EMAIL,
  GITHUB_URL,
  LINKEDIN_URL,
} from "../config/profile";

const CARDS = [
  {
    icon: Mail,
    label: "Email",
    value: CONTACT_EMAIL,
    href: `mailto:${CONTACT_EMAIL}`,
    buttonLabel: "Send Email",
    external: false,
  },
  {
    icon: LinkedinIcon,
    label: "LinkedIn",
    value: "Wethum Lansakara | LinkedIn",
    href: LINKEDIN_URL,
    buttonLabel: "View LinkedIn",
    external: true,
  },
  {
    icon: GithubIcon,
    label: "GitHub",
    value: "wethumlansakara (Wethum Lansakara)",
    href: GITHUB_URL,
    buttonLabel: "View GitHub",
    external: true,
  },
];

function Contact() {
  const isAuthenticated = Boolean(
    localStorage.getItem("access_token")
  );

  return (
    <div className="min-h-screen bg-page text-foreground">
      {isAuthenticated ? <Navbar /> : <PublicNavbar />}

      <main className="mx-auto max-w-4xl px-4 py-14 sm:px-6">

        <p className="text-sm font-semibold uppercase tracking-widest text-indigo-500">
          Contact
        </p>

        <h1 className="mt-2 text-4xl font-bold">
          Contact Us
        </h1>

        <p className="mt-4 max-w-xl text-lg leading-8 text-foreground-soft">
          Have a question, suggestion, or feedback about StudyPilot AI?
          I'd love to hear from you.
        </p>

        <div className="mt-6">
          <p className="text-lg font-semibold text-foreground">
            {AUTHOR_NAME}
          </p>

          <p className="text-sm text-muted-foreground">
            {AUTHOR_TITLE}
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-3">
          {CARDS.map((card) => {
            const Icon = card.icon;

            return (
              <div
                key={card.label}
                className="flex flex-col rounded-2xl border border-border bg-surface p-6"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600/10 text-indigo-500">
                  <Icon size={20} />
                </div>

                <p className="mt-4 text-sm text-muted-foreground">
                  {card.label}
                </p>

                <p className="mt-1 break-words text-sm font-medium text-foreground">
                  {card.value}
                </p>

                <a
                  href={card.href}
                  target={card.external ? "_blank" : undefined}
                  rel={card.external ? "noreferrer" : undefined}
                  className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
                >
                  <Icon size={16} />
                  {card.buttonLabel}
                </a>
              </div>
            );
          })}
        </div>

      </main>

      <Footer />
    </div>
  );
}

export default Contact;
