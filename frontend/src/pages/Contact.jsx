import { ArrowUpRight, Mail } from "lucide-react";

import Footer from "../components/Footer";
import PageBody from "../components/PageBody";
import PublicHero from "../components/PublicHero";
import { GithubIcon, LinkedinIcon } from "../components/BrandIcons";
import CopyButton from "../components/ui/CopyButton";
import Reveal from "../components/ui/Reveal";
import TactileButton from "../components/ui/TactileButton";
import {
  AUTHOR_NAME,
  CONTACT_EMAIL,
  GITHUB_URL,
  LINKEDIN_URL,
} from "../config/profile";
import { usePageTitle } from "../lib/usePageTitle";

const PROFILES = [
  { icon: LinkedinIcon, label: "LinkedIn", value: AUTHOR_NAME, href: LINKEDIN_URL },
  { icon: GithubIcon, label: "GitHub", value: "wethumlansakara", href: GITHUB_URL },
];

function Contact() {
  usePageTitle("Contact");

  return (
    <>
      <PublicHero
        title={
          <>
            Tell me what <span className="marker">isn't working</span>.
          </>
        }
        description={`Questions, ideas and bug reports all reach ${AUTHOR_NAME}, who builds StudyPilot.`}
      />

      <PageBody>
        <Reveal className="panel flex flex-col gap-6 p-6 sm:p-9 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <p className="text-lg text-foreground-soft">Email is the quickest way</p>
            <p className="mt-1 break-words font-display text-lg font-bold sm:text-4xl">{CONTACT_EMAIL}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <TactileButton href={`mailto:${CONTACT_EMAIL}`} icon={Mail} size="lg">
              Write an email
            </TactileButton>
            <CopyButton text={CONTACT_EMAIL} />
          </div>
        </Reveal>

        <ul className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
          {PROFILES.map(({ icon: Icon, label, value, href }) => (
            <li key={label}>
              <Reveal>
                <a href={href} target="_blank" rel="noreferrer" className="panel panel-link group flex items-center gap-5 p-6 sm:p-7">
                  <Icon size={28} className="shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-foreground-soft">{label}</span>
                    <span className="block break-words font-display text-xl font-bold sm:text-2xl">{value}</span>
                  </span>
                  <ArrowUpRight size={24} className="shrink-0 text-muted-foreground transition-transform duration-300 group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:text-brand-500" />
                </a>
              </Reveal>
            </li>
          ))}
        </ul>
      </PageBody>

      <Footer />
    </>
  );
}

export default Contact;
