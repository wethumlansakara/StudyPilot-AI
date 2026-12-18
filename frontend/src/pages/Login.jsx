import { useEffect, useState } from "react";
import { useLocation, useNavigate, useOutletContext } from "react-router-dom";
import { ArrowRight, Lock, Mail } from "lucide-react";

import { loginUser } from "../api/api";
import FloatingField from "../components/auth/FloatingField";
import FormError from "../components/auth/FormError";
import Alert from "../components/ui/Alert";
import TactileButton from "../components/ui/TactileButton";
import { celebrate } from "../lib/celebrate";
import { clearSessionNotice, readSessionNotice, returnPath } from "../lib/session";
import { usePageTitle } from "../lib/usePageTitle";

function Login() {
  const navigate = useNavigate();
  const location = useLocation();

  usePageTitle("Sign in");

  // Tells the 3D scene behind the card how things are going
  const signal = useOutletContext();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState("");
  const [notice, setNotice] = useState(readSessionNotice);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  // Shown once: reloading the page starts clean
  useEffect(clearSessionNotice, []);

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setNotice("");

    if (!email.trim() || !password) {
      signal("error");
      setError("Please enter your email and password.");
      return;
    }

    try {
      setLoading(true);
      signal("submitting");

      const data = await loginUser(
        email.trim(),
        password
      );

      // Save JWT
      localStorage.setItem(
        "access_token",
        data.access_token
      );

      setDone(true);
      signal("success");
      await celebrate();

      // Back to the page they asked for, or the dashboard
      navigate(returnPath(location), { replace: true });
    } catch (err) {
      signal("error");
      setError(
        err.message || "Could not sign in."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <h1 className="text-3xl font-bold">Welcome back</h1>
      <p className="mt-1 text-foreground-soft">Your subjects and progress are waiting.</p>

      {notice && <Alert className="mt-5">{notice}</Alert>}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">

        <FloatingField
          id="email"
          label="Email address"
          icon={Mail}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="student@example.com"
          required
          disabled={loading}
        />

        <FloatingField
          id="password"
          label="Password"
          icon={Lock}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter your password"
          required
          disabled={loading}
        />

        <FormError message={error} />

        <TactileButton
          type="submit"
          size="lg"
          icon={loading ? undefined : ArrowRight}
          loading={loading}
          fullWidth
          className="light-sweep"
        >
          {done ? "You're in" : loading ? "Signing in..." : "Sign in"}
        </TactileButton>

      </form>
    </>
  );
}

export default Login;
