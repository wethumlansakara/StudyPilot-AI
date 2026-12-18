import { useEffect, useState } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, m } from "framer-motion";
import { Flame, Plus, Search } from "lucide-react";

import { refreshStudyData, useStudyData } from "../../api/queries";
import Logo from "../Logo";
import ThemeToggle from "../ThemeToggle";
import UserMenu from "../UserMenu";
import Kbd from "../ui/Kbd";
import { subjectStyle } from "../ui/helpers";
import CommandPalette from "./CommandPalette";
import ConfirmHost from "./ConfirmHost";
import { NAV_ITEMS } from "./navItems";
import "./sidebar.css";

const TABS = NAV_ITEMS.filter((item) => item.tab);

const MOD_KEY = /mac/i.test(navigator.userAgent) ? "⌘" : "Ctrl";

const GLIDE = { type: "spring", stiffness: 420, damping: 36 };

// A subject's colour, ringed by how much of its path is done
function ProgressDot({ path }) {
  const share = path ? path.doneCount / path.stages.length : 0;

  return (
    <svg aria-hidden="true" viewBox="0 0 22 22" className="h-5.5 w-5.5 shrink-0 -rotate-90 text-(--accent)">
      <circle cx="11" cy="11" r="3.25" fill="currentColor" />
      <circle cx="11" cy="11" r="9" fill="none" stroke="var(--color-step)" strokeWidth="2.5" />
      {share > 0 && (
        <circle
          cx="11"
          cy="11"
          r="9"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          pathLength="100"
          strokeDasharray={`${share * 100} 100`}
          className="transition-[stroke-dasharray] duration-700"
        />
      )}
    </svg>
  );
}

function Sidebar({ study, onSearch }) {
  const { user, subjects, pathBySubject, streak } = study;

  return (
    // layoutRoot: it doesn't scroll with the page, so neither do the pills in it
    <m.aside
      layoutRoot
      className="app-sidebar fixed inset-y-0 left-0 z-30 hidden w-(--sidebar-width) flex-col border-r border-hairline backdrop-blur-xl backdrop-saturate-150 lg:flex"
    >
      <div className="flex h-18 shrink-0 items-center px-5">
        <Link to="/dashboard" viewTransition aria-label="StudyPilot home" className="flex h-11 items-center">
          <Logo />
        </Link>
      </div>

      <div className="px-3">
        <button
          type="button"
          onClick={onSearch}
          aria-label="Search"
          className="search-well group flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm text-muted-foreground hover:text-foreground"
        >
          <Search size={17} className="shrink-0" />
          <span className="rail-label flex-1 text-left">Search</span>
          <span className="rail-label flex gap-1">
            <Kbd>{MOD_KEY}</Kbd>
            <Kbd>K</Kbd>
          </span>
        </button>
      </div>

      <nav aria-label="Primary" className="mt-4 px-3">
        <ul className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;

            return (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  end={item.path === "/subjects"}
                  viewTransition
                  title={item.label}
                  className={({ isActive }) =>
                    `group relative flex h-11 items-center gap-3 rounded-xl px-3 font-semibold transition-colors ${
                      isActive ? "text-white" : "text-foreground-soft hover:bg-foreground/5 hover:text-foreground"
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <m.span layoutId="nav-pill" transition={GLIDE} className="nav-pill absolute inset-0 rounded-xl" />
                      )}
                      <Icon size={19} className="relative shrink-0 transition-transform duration-200 group-hover:scale-110" />
                      <span className="rail-label relative">{item.label}</span>
                    </>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="rail-label mt-7 flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between px-6">
          <h2 className="font-sans text-sm font-semibold tracking-normal text-muted-foreground">Your subjects</h2>
          <Link
            to="/subjects?new=1"
            viewTransition
            aria-label="New subject"
            title="New subject"
            className="-mr-3 flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
          >
            <Plus size={17} />
          </Link>
        </div>

        <ul className="mt-1 min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
          {subjects.map((subject) => {
            const path = pathBySubject[subject.id];

            return (
              <li key={subject.id}>
                <NavLink
                  to={`/subjects/${subject.id}`}
                  viewTransition
                  style={subjectStyle(subject.id)}
                  className={({ isActive }) =>
                    `flex h-11 items-center gap-3 rounded-xl border border-transparent px-2.5 text-[15px] transition-colors ${
                      isActive
                        ? "glass-tile font-semibold text-foreground"
                        : "text-foreground-soft hover:bg-foreground/5 hover:text-foreground"
                    }`
                  }
                >
                  <ProgressDot path={path} />
                  <span className="min-w-0 flex-1 truncate">{subject.name}</span>
                  {path && (
                    <span
                      className="text-xs tabular-nums text-muted-foreground"
                      aria-label={`${path.doneCount} of ${path.stages.length} steps done`}
                    >
                      {path.doneCount}/{path.stages.length}
                    </span>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="rail-footer glass-tile m-3 mt-auto flex shrink-0 items-center gap-2.5 rounded-2xl p-2">
        <UserMenu user={user} placement="up" />
        <div className="rail-label min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-semibold">{user?.name}</p>
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <Flame size={13} className={streak > 0 ? "text-orange-500" : ""} />
            {streak > 0 ? `${streak}-day streak` : "No streak yet"}
          </p>
        </div>
        <ThemeToggle />
      </div>
    </m.aside>
  );
}

function MobileBars({ user, onSearch }) {
  const { pathname } = useLocation();
  const current = TABS.findIndex((item) => pathname === item.path || pathname.startsWith(`${item.path}/`));

  return (
    <>
      <header className="sticky top-0 z-30 flex h-15 items-center dock justify-between border-b px-4 lg:hidden">
        <Link to="/dashboard" viewTransition aria-label="StudyPilot home" className="flex h-11 items-center">
          <Logo />
        </Link>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onSearch}
            aria-label="Search"
            className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-hover"
          >
            <Search size={20} />
          </button>
          <UserMenu user={user} />
        </div>
      </header>

      <nav
        aria-label="Primary"
        className="tab-bar fixed inset-x-0 bottom-0 z-30 dock border-t pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {/* Slides behind the icon of the open tab */}
        <span
          aria-hidden="true"
          className={`absolute left-0 top-1.5 flex w-1/5 justify-center transition duration-300 ease-out ${current < 0 ? "opacity-0" : ""}`}
          style={{ translate: `${Math.max(0, current) * 100}%` }}
        >
          <span className="nav-pill h-8 w-14 rounded-full" />
        </span>

        <ul className="grid h-16 grid-cols-5">
          {TABS.map((item) => {
            const Icon = item.icon;

            return (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  viewTransition
                  className={({ isActive }) =>
                    `group relative flex h-full flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
                      isActive ? "text-brand-500" : "text-muted-foreground"
                    }`
                  }
                >
                  <span className="flex h-8 w-14 items-center justify-center transition-colors duration-200 group-aria-[current=page]:text-white">
                    <Icon size={20} />
                  </span>
                  {item.label}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

// The signed-in workspace. It stays mounted between pages, so only
// the content changes when you move around.
function AppLayout() {
  const { pathname, search } = useLocation();
  const study = useStudyData();
  const [searching, setSearching] = useState(false);

  // Pages edit study data directly, so catch up after each move
  useEffect(() => {
    refreshStudyData();
  }, [pathname]);

  useEffect(() => {
    function handleKeyDown(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        // Not on top of another dialog
        setSearching((current) => !current && !document.querySelector('[aria-modal="true"]'));
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // The API layer drops the token when the session has expired
  if (study.error && !localStorage.getItem("access_token")) {
    return <Navigate to="/login" replace state={{ from: pathname + search }} />;
  }

  return (
    <div className="workspace isolate min-h-dvh text-foreground">
      <a
        href="#content"
        className="sr-only z-50 rounded-xl bg-primary px-4 py-2 font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>

      <Sidebar study={study} onSearch={() => setSearching(true)} />
      <MobileBars user={study.user} onSearch={() => setSearching(true)} />

      <div id="content" className="app-content pb-24 lg:pb-16 lg:pl-(--sidebar-width)">
        {/* Each page starts fresh, even from one subject to another */}
        <div key={pathname}>
          <Outlet context={study} />
        </div>
      </div>

      <ConfirmHost />

      <AnimatePresence>
        {searching && <CommandPalette study={study} onClose={() => setSearching(false)} />}
      </AnimatePresence>
    </div>
  );
}

export default AppLayout;
