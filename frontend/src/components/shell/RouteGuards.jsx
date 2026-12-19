import { useEffect } from "react";
import { Link, Navigate, Outlet, ScrollRestoration, useLocation, useRouteError } from "react-router-dom";

import { queryClient } from "../../api/queries";
import { clearJobs } from "../../lib/jobs";
import { clearPageImages } from "../../lib/pageImages";
import { seenNumbers } from "../../lib/seenNumbers";
import { returnPath } from "../../lib/session";
import { usePageTitle } from "../../lib/usePageTitle";
import AmbientCanvas from "./AmbientCanvas";
import ConfirmHost from "./ConfirmHost";
import JobTray from "./JobTray";
import ShortcutsHost from "./ShortcutsHost";

const isSignedIn = () => Boolean(localStorage.getItem("access_token"));

export function PageLoader() {
  return (
    <div role="status" aria-label="Loading" className="flex min-h-dvh items-center justify-center">
      <span className="h-10 w-10 animate-spin rounded-full border-4 border-step border-t-primary" />
    </div>
  );
}

export function Root() {
  return (
    <>
      <Outlet />
      {/* Freshly loaded pages all share the key "default" */}
      <ScrollRestoration getKey={({ key, pathname }) => (key === "default" ? pathname : key)} />
    </>
  );
}

// The login page brings them back to the page they asked for. The living
// background sits out here so it runs on, unbroken, from page to page.
export function SignedIn() {
  const { pathname, search } = useLocation();

  if (!isSignedIn()) {
    return <Navigate to="/login" replace state={{ from: pathname + search }} />;
  }

  return (
    <>
      <AmbientCanvas />
      <Outlet />
      <JobTray />
      <ConfirmHost />
      <ShortcutsHost />
    </>
  );
}

export function SignedOut() {
  const signedIn = isSignedIn();
  const location = useLocation();

  // Never let one account's cached data show up for the next one
  useEffect(() => {
    if (!signedIn) {
      queryClient.clear();
      seenNumbers.clear();
      clearJobs();
      clearPageImages();
    }
  }, [signedIn]);

  return signedIn ? <Navigate to={returnPath(location)} replace /> : <Outlet />;
}

export function RouteError() {
  const notFound = useRouteError()?.status === 404;

  usePageTitle(notFound ? "Page not found" : "Page didn't load");

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center px-6">
      <h1 className="text-4xl font-bold">{notFound ? "There's no page here" : "This page didn't load"}</h1>
      <p className="mt-3 text-lg text-foreground-soft">
        {notFound
          ? "The link may be old, or the address has a typo."
          : "Check that StudyPilot is still running, then reload."}
      </p>
      <div className="mt-8 flex gap-6 font-semibold text-brand-500 underline underline-offset-4">
        {!notFound && (
          <button type="button" onClick={() => window.location.reload()} className="underline">
            Reload
          </button>
        )}
        <Link to="/" reloadDocument>
          Go home
        </Link>
      </div>
    </main>
  );
}
