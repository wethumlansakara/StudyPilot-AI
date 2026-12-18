import { useState } from "react";
import { useLocation, useNavigate, useOutletContext } from "react-router-dom";
import { Lock, Mail, Rocket, User } from "lucide-react";

import { registerUser } from "../api/api";
import FloatingField from "../components/auth/FloatingField";
import FormError from "../components/auth/FormError";
import PasswordStrength from "../components/auth/PasswordStrength";
import TactileButton from "../components/ui/TactileButton";
import { celebrate } from "../lib/celebrate";
import { returnPath } from "../lib/session";
import { usePageTitle } from "../lib/usePageTitle";

function Register() {
  const navigate = useNavigate();
  const location = useLocation();

  usePageTitle("Create account");

  // Tells the 3D scene behind the card how things are going
  const signal = useOutletContext();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");

    if (!name.trim() || !email.trim() || !password) {
      signal("error");
      setError("Please complete all fields.");
      return;
    }

    if (password.length < 8) {
      signal("error");
      setError("Password must contain at least 8 characters.");
      return;
    }

    try {
      setLoading(true);
      signal("submitting");

      const data = await registerUser(
        name.trim(),
        email.trim(),
        password
      );

      localStorage.setItem(
        "access_token",
        data.access_token
      );

      setDone(true);
      signal("success");
      await celebrate();

      navigate(returnPath(location), { replace: true });
    } catch (err) {
      signal("error");
      setError(
        err.message || "Could not create account."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <h1 className="text-3xl font-bold">Create your study space</h1>
      <p className="mt-1 text-foreground-soft">Free, private, and built around your own lectures.</p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">

        <FloatingField
          id="name"
          label="Full name"
          icon={User}
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Enter your name"
          required
          disabled={loading}
        />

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

        <div>
          <FloatingField
            id="password"
            label="Password"
            icon={Lock}
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 8 characters"
            minLength={8}
            required
            disabled={loading}
          />

          <PasswordStrength password={password} />
        </div>

        <FormError message={error} />

        <TactileButton
          type="submit"
          size="lg"
          icon={loading ? undefined : Rocket}
          loading={loading}
          fullWidth
          className="light-sweep"
        >
          {done ? "You're in" : loading ? "Creating account..." : "Create account"}
        </TactileButton>

      </form>
    </>
  );
}

export default Register;
