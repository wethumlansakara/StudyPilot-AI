import { useEffect } from "react";
import { Link, Navigate, Outlet, ScrollRestoration, useRouteError } from "react-router-dom";

import { queryClient } from "../../api/queries";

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

export function SignedIn() {
  return isSignedIn() ? <Outlet /> : <Navigate to="/login" replace />;
}

export function SignedOut() {
  const signedIn = isSignedIn();

  // Never let one account's cached data show up for the next one
  useEffect(() => {
    if (!signedIn) {
      queryClient.clear();
    }
  }, [signedIn]);

  return signedIn ? <Navigate to="/dashboard" replace /> : <Outlet />;
}

export function RouteError() {
  const notFound = useRouteError()?.status === 404;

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
