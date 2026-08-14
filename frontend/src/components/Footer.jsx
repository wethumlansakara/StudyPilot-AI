import { Link } from "react-router-dom";
import { Mail } from "lucide-react";

import Logo from "./Logo";
import { GithubIcon, LinkedinIcon } from "./BrandIcons";
import {
  AUTHOR_NAME,
  AUTHOR_TITLE,
  CONTACT_EMAIL,
  GITHUB_URL,
  LINKEDIN_URL,
} from "../config/profile";

const LINKS = [
  { label: "Dashboard", path: "/dashboard" },
  { label: "Subjects", path: "/subjects" },
  { label: "Study Materials", path: "/materials" },
  { label: "AI Assistant", path: "/ai-assistant" },
  { label: "Progress", path: "/progress" },
  { label: "About Us", path: "/about" },
  { label: "Contact Us", path: "/contact" },
];

function Footer() {
  return (
    <footer className="border-t border-border bg-page">
      <div className="mx-auto max-w-7xl px-6 py-12">

        <div className="flex flex-col gap-10 sm:flex-row sm:justify-between">

          <div className="max-w-sm">
            <Logo size="sm" />

            <p className="mt-4 text-sm text-foreground-soft">
              Your AI-powered study assistant. Upload lecture materials,
              organize them by subject, and study smarter with AI grounded
              in your own content.
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Navigate
            </p>

            <ul className="mt-4 grid grid-cols-2 gap-x-8 gap-y-2 sm:grid-cols-1">
              {LINKS.map((link) => (
                <li key={link.path}>
                  <Link
                    to={link.path}
                    className="text-sm text-foreground-soft transition hover:text-indigo-500"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Contact
            </p>

            <p className="mt-4 text-sm font-semibold text-foreground">
              {AUTHOR_NAME}
            </p>

            <p className="text-xs text-muted-foreground">
              {AUTHOR_TITLE}
            </p>

            <div className="mt-4 flex items-center gap-3">
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                aria-label="Email"
                title={CONTACT_EMAIL}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-border text-foreground-soft transition hover:bg-hover hover:text-indigo-500"
              >
                <Mail size={16} />
              </a>

              <a
                href={LINKEDIN_URL}
                target="_blank"
                rel="noreferrer"
                aria-label="LinkedIn"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-border text-foreground-soft transition hover:bg-hover hover:text-indigo-500"
              >
                <LinkedinIcon size={16} />
              </a>

              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noreferrer"
                aria-label="GitHub"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-border text-foreground-soft transition hover:bg-hover hover:text-indigo-500"
              >
                <GithubIcon size={16} />
              </a>
            </div>
          </div>

        </div>

        <div className="mt-10 border-t border-border pt-6 text-sm text-muted-foreground">
          © 2026 StudyPilot AI
        </div>

      </div>
    </footer>
  );
}

export default Footer;
