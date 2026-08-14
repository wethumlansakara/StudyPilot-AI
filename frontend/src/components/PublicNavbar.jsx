import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, X } from "lucide-react";

import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";

const NAV_ITEMS = [
  { label: "Home", path: "/" },
  { label: "About", path: "/about" },
  { label: "Contact", path: "/contact" },
];

function PublicNavbar() {
  const location = useLocation();

  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  function isActive(path) {
    return location.pathname === path;
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-page/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">

        <Link to="/" className="shrink-0">
          <Logo size="sm" />
        </Link>

        {/* Desktop nav */}
        <nav className="hidden items-center gap-1 lg:flex">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                isActive(item.path)
                  ? "bg-indigo-600/10 text-indigo-500"
                  : "text-foreground-soft hover:bg-hover hover:text-foreground"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Right side */}
        <div className="flex items-center gap-2">

          <div className="hidden sm:block">
            <ThemeToggle />
          </div>

          <Link
            to="/login"
            className="hidden rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground-soft transition hover:bg-hover hover:text-foreground sm:block"
          >
            Login
          </Link>

          <Link
            to="/register"
            className="hidden rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 sm:block"
          >
            Register
          </Link>

          {/* Mobile hamburger */}
          <button
            type="button"
            onClick={() => setMobileOpen((current) => !current)}
            aria-label="Toggle menu"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-border text-foreground-soft lg:hidden"
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>

        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="border-t border-border bg-page px-4 py-3 lg:hidden">

          <nav className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.path}
                to={item.path}
                className={`rounded-lg px-3 py-3 text-sm font-medium transition ${
                  isActive(item.path)
                    ? "bg-indigo-600/10 text-indigo-500"
                    : "text-foreground-soft hover:bg-hover hover:text-foreground"
                }`}
              >
                {item.label}
              </Link>
            ))}

            <Link
              to="/login"
              className="rounded-lg px-3 py-3 text-sm font-medium text-foreground-soft transition hover:bg-hover hover:text-foreground"
            >
              Login
            </Link>

            <Link
              to="/register"
              className="rounded-lg px-3 py-3 text-sm font-semibold text-indigo-500 transition hover:bg-hover"
            >
              Register
            </Link>
          </nav>

          <div className="mt-3 border-t border-border pt-3">
            <ThemeToggle />
          </div>

        </div>
      )}
    </header>
  );
}

export default PublicNavbar;
