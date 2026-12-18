import { Link } from "react-router-dom";
import { Mail } from "lucide-react";

import { playIntro } from "../lib/intro";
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
  { label: "About", path: "/about" },
  { label: "Contact", path: "/contact" },
];

const SOCIALS = [
  { label: "Email", href: `mailto:${CONTACT_EMAIL}`, icon: Mail },
  { label: "LinkedIn", href: LINKEDIN_URL, icon: LinkedinIcon },
  { label: "GitHub", href: GITHUB_URL, icon: GithubIcon },
];

// Footer for the pages outside the workspace
function Footer() {
  return (
    <footer className="border-t border-border bg-rail">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 sm:px-8 md:flex-row md:items-center md:justify-between">
        <div>
          <Logo />
          <p className="mt-3 text-sm text-muted-foreground">
            © 2026 StudyPilot AI. Built by {AUTHOR_NAME}, {AUTHOR_TITLE}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          {LINKS.map((link) => (
            <Link key={link.path} to={link.path} className="font-semibold underline-offset-4 hover:underline">
              {link.label}
            </Link>
          ))}

          <button type="button" onClick={playIntro} className="font-semibold underline-offset-4 hover:underline">
            Replay intro
          </button>

          <div className="flex">
            {SOCIALS.map((social) => {
              const Icon = social.icon;
              const external = social.href.startsWith("http");

              return (
                <a
                  key={social.label}
                  href={social.href}
                  target={external ? "_blank" : undefined}
                  rel={external ? "noreferrer" : undefined}
                  aria-label={social.label}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-foreground-soft transition-colors hover:bg-foreground/5 hover:text-foreground"
                >
                  <Icon size={19} />
                </a>
              );
            })}
          </div>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
