import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { LazyMotion, MotionConfig } from "framer-motion";

import { queryClient } from "./api/queries";
import IntroSplash from "./components/IntroSplash";
import AuthLayout from "./components/auth/AuthLayout";
import AppLayout from "./components/shell/AppLayout";
import PublicLayout from "./components/shell/PublicLayout";
import { PageLoader, Root, RouteError, SignedIn, SignedOut } from "./components/shell/RouteGuards";
import { useIntroOpen } from "./lib/intro";
import { SESSION_EXPIRED_EVENT } from "./lib/session";
import { ThemeProvider } from "./theme/ThemeContext";

const loadMotionFeatures = () =>
  import("./motionFeatures").then((module) => module.default);

// Each page is its own chunk, fetched before the route changes so the
// current page stays up instead of flashing a spinner.
const page = (load) => async () => ({ Component: (await load()).default });

const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <RouteError />,
    HydrateFallback: PageLoader,
    children: [
      {
        element: <PublicLayout />,
        children: [
          { path: "/about", lazy: page(() => import("./pages/About")) },
          { path: "/contact", lazy: page(() => import("./pages/Contact")) },
          {
            element: <SignedOut />,
            children: [{ path: "/", lazy: page(() => import("./pages/Landing")) }],
          },
        ],
      },
      {
        element: <SignedOut />,
        children: [
          {
            element: <AuthLayout />,
            children: [
              { path: "/login", lazy: page(() => import("./pages/Login")) },
              { path: "/register", lazy: page(() => import("./pages/Register")) },
            ],
          },
        ],
      },
      {
        element: <SignedIn />,
        children: [
          {
            element: <AppLayout />,
            children: [
              { path: "/dashboard", lazy: page(() => import("./pages/Dashboard")) },
              { path: "/subjects", lazy: page(() => import("./pages/Subjects")) },
              { path: "/subjects/:subjectId", lazy: page(() => import("./pages/SubjectWorkspace")) },
              { path: "/materials", lazy: page(() => import("./pages/Materials")) },
              { path: "/ai-assistant", lazy: page(() => import("./pages/AiAssistant")) },
              { path: "/progress", lazy: page(() => import("./pages/Progress")) },
              { path: "/saved-questions", lazy: page(() => import("./pages/SavedQuestions")) },
              { path: "/profile", lazy: page(() => import("./pages/Profile")) },
              { path: "/admin", lazy: page(() => import("./pages/Admin")) },
            ],
          },
          // Focus mode: full screen, no navigation
          { path: "/subjects/:subjectId/quizzes/:quizId", lazy: page(() => import("./pages/QuizAttempt")) },
          { path: "/review", lazy: page(() => import("./pages/DailyReview")) },
          { path: "/saved-questions/test", lazy: page(() => import("./pages/SavedTest")) },
          { path: "/subjects/:subjectId/flashcards/:deckId", lazy: page(() => import("./pages/FlashcardStudy")) },
        ],
      },
    ],
  },
]);

// From any page, including the full-screen quiz and flashcards
window.addEventListener(SESSION_EXPIRED_EVENT, () => {
  const { pathname, search } = router.state.location;

  router.navigate("/login", { replace: true, state: { from: pathname + search } });
});

// The app loads underneath the intro, out of reach until it's revealed
function Pages() {
  return (
    <div inert={useIntroOpen()}>
      <RouterProvider router={router} />
    </div>
  );
}

function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        {/* Components use `m.*`; the animation features load after
            first paint. Honours the OS "reduce motion" setting. */}
        <LazyMotion features={loadMotionFeatures} strict>
          <MotionConfig reducedMotion="user">
            <Pages />
            <IntroSplash />
          </MotionConfig>
        </LazyMotion>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
