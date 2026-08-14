# StudyPilot AI — Frontend

React + Vite frontend for [StudyPilot AI](../README.md).

## Run locally

```bash
npm install
npm run dev
```

Runs at `http://localhost:5173`. Requires the [backend](../backend/README.md) running at `http://127.0.0.1:8000`.

## Other scripts

```bash
npm run build     # production build
npm run preview   # preview the production build locally
npm run lint      # run oxlint
```

## Structure

| Folder | Purpose |
|---|---|
| `src/pages/` | Route-level pages (Dashboard, Subjects, AI Assistant, Admin, etc.) |
| `src/components/` | Shared UI components (Navbar, Footer, chat panel, markdown renderer, etc.) |
| `src/api/api.js` | All backend API calls |
| `src/theme/` | Dark/light theme context (persisted to `localStorage`) |
| `src/config/profile.js` | Site owner contact info shown on the Contact page and footer |

## Tech Stack

React 19 · Vite · React Router · Tailwind CSS v4 · react-markdown · lucide-react

Theming uses CSS custom properties (see `src/index.css`) registered as Tailwind v4 utilities via `@theme inline`, so components use semantic classes (`bg-surface`, `text-foreground`, etc.) instead of hardcoded colors — this is what makes the dark/light toggle work without `dark:` variants sprinkled everywhere.

See the [root README](../README.md) for the full project overview and backend setup.
