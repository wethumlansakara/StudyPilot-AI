import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Bookmark,
  Bot,
  BookOpen,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  User as UserIcon,
  X,
} from "lucide-react";

import { getCurrentUser } from "../api/api";
import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";

const NAV_ITEMS = [
  { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
  { label: "Subjects", path: "/subjects", icon: BookOpen },
  { label: "Materials", path: "/materials", icon: FileText },
  { label: "AI Assistant", path: "/ai-assistant", icon: Bot },
  { label: "Progress", path: "/progress", icon: BarChart3 },
  { label: "Saved", path: "/saved-questions", icon: Bookmark },
];

function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();

  const [user, setUser] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    getCurrentUser()
      .then(setUser)
      .catch(() => setUser(null));
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const navItems = user?.is_admin
    ? [
        ...NAV_ITEMS,
        { label: "Admin", path: "/admin", icon: ShieldCheck },
      ]
    : NAV_ITEMS;

  function handleLogout() {
    localStorage.removeItem("access_token");
    navigate("/login");
  }

  function isActive(path) {
    return (
      location.pathname === path ||
      location.pathname.startsWith(`${path}/`)
    );
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-page/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">

        <Link to="/dashboard" className="shrink-0">
          <Logo size="sm" />
        </Link>

        {/* Desktop nav */}
        <nav className="hidden items-center gap-1 lg:flex">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.path);

            return (
              <Link
                key={item.path}
                to={item.path}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-indigo-600/10 text-indigo-500"
                    : "text-foreground-soft hover:bg-hover hover:text-foreground"
                }`}
              >
                <Icon size={16} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right side */}
        <div className="flex items-center gap-2">

          <div className="hidden sm:block">
            <ThemeToggle />
          </div>

          <Link
            to="/profile"
            title="Profile"
            className="hidden h-10 w-10 items-center justify-center rounded-lg border border-border text-foreground-soft transition hover:bg-hover hover:text-foreground sm:flex"
          >
            <UserIcon size={18} />
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="hidden items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm font-medium text-foreground-soft transition hover:bg-hover hover:text-foreground sm:flex"
          >
            <LogOut size={16} />
            Logout
          </button>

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
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.path);

              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition ${
                    active
                      ? "bg-indigo-600/10 text-indigo-500"
                      : "text-foreground-soft hover:bg-hover hover:text-foreground"
                  }`}
                >
                  <Icon size={18} />
                  {item.label}
                </Link>
              );
            })}

            <Link
              to="/profile"
              className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-foreground-soft transition hover:bg-hover hover:text-foreground"
            >
              <UserIcon size={18} />
              Profile
            </Link>
          </nav>

          <div className="mt-3 flex items-center gap-2 border-t border-border pt-3">
            <ThemeToggle />

            <button
              type="button"
              onClick={handleLogout}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-2.5 text-sm font-medium text-foreground-soft transition hover:bg-hover hover:text-foreground"
            >
              <LogOut size={16} />
              Logout
            </button>
          </div>

        </div>
      )}
    </header>
  );
}

export default Navbar;
