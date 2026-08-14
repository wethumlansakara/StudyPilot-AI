import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { registerUser } from "../api/api";
import Logo from "../components/Logo";
import ThemeToggle from "../components/ThemeToggle";
import Footer from "../components/Footer";

function Register() {
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");

    if (!name.trim() || !email.trim() || !password) {
      setError("Please complete all fields.");
      return;
    }

    if (password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    try {
      setLoading(true);

      const data = await registerUser(
        name.trim(),
        email.trim(),
        password
      );

      localStorage.setItem(
        "access_token",
        data.access_token
      );

      navigate("/dashboard");
    } catch (err) {
      setError(
        err.message || "Could not create account."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-page text-foreground">

      <div className="flex min-h-screen flex-col lg:flex-row">

        {/* Left Side */}
        <div className="hidden lg:flex lg:w-1/2 flex-col justify-center bg-surface px-12 xl:px-16">

          <div className="max-w-lg">

            <Logo size="lg" showText={false} />

            <h1 className="mt-6 text-5xl font-bold leading-tight">
              Build your personal

              <span className="block text-indigo-500">
                AI study space
              </span>
            </h1>

            <p className="mt-4 text-lg leading-8 text-foreground-soft">
              Create your StudyPilot account, organize your subjects,
              upload lecture PDFs, and study with AI using your own materials.
            </p>

            <div className="mt-6 space-y-3 text-foreground-soft">
              <p>✓ Your own private account</p>
              <p>✓ Separate subjects and lecture materials</p>
              <p>✓ AI answers based on your uploaded PDFs</p>
            </div>

          </div>
        </div>

        {/* Right Side */}
        <div className="flex w-full flex-1 flex-col px-6 py-5 sm:px-10 lg:w-1/2 lg:px-14 lg:py-6">

          {/* Top bar: logo on mobile, theme toggle always */}
          <div className="flex items-center justify-between lg:justify-end">
            <div className="lg:hidden">
              <Logo size="sm" showText={false} />
            </div>

            <ThemeToggle />
          </div>

          <div className="flex flex-1 items-center justify-center">

            <div className="w-full max-w-md py-6">

              <div className="mb-6">

                <p className="text-sm font-semibold uppercase tracking-widest text-indigo-500">
                  StudyPilot AI
                </p>

                <h2 className="mt-2 text-3xl font-bold">
                  Create your account
                </h2>

                <p className="mt-1 text-foreground-soft">
                  Start building your personal AI study workspace.
                </p>

              </div>

              <form
                onSubmit={handleSubmit}
                className="space-y-4"
              >

                {/* Name */}
                <div>
                  <label
                    htmlFor="name"
                    className="mb-2 block text-sm font-medium text-foreground-soft"
                  >
                    Full name
                  </label>

                  <input
                    id="name"
                    type="text"
                    value={name}
                    onChange={(e) =>
                      setName(e.target.value)
                    }
                    placeholder="Enter your name"
                    required
                    disabled={loading}
                    className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-foreground outline-none transition placeholder:text-muted-foreground focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-60"
                  />
                </div>

                {/* Email */}
                <div>
                  <label
                    htmlFor="email"
                    className="mb-2 block text-sm font-medium text-foreground-soft"
                  >
                    Email address
                  </label>

                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) =>
                      setEmail(e.target.value)
                    }
                    placeholder="student@example.com"
                    required
                    disabled={loading}
                    className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-foreground outline-none transition placeholder:text-muted-foreground focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-60"
                  />
                </div>

                {/* Password */}
                <div>
                  <label
                    htmlFor="password"
                    className="mb-2 block text-sm font-medium text-foreground-soft"
                  >
                    Password
                  </label>

                  <input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) =>
                      setPassword(e.target.value)
                    }
                    placeholder="Minimum 8 characters"
                    minLength={8}
                    required
                    disabled={loading}
                    className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-foreground outline-none transition placeholder:text-muted-foreground focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-60"
                  />

                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Password must contain at least 8 characters.
                  </p>
                </div>

                {/* Error Message */}
                {error && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                    {error}
                  </div>
                )}

                {/* Register Button */}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading
                    ? "Creating account..."
                    : "Create account"}
                </button>

              </form>

              <p className="mt-6 text-center text-sm text-foreground-soft">
                Already have an account?{" "}

                <Link
                  to="/login"
                  className="font-semibold text-indigo-500 hover:text-indigo-400"
                >
                  Sign in
                </Link>
              </p>

              <p className="mt-6 text-center text-xs text-muted-foreground">
                StudyPilot AI • AI-powered study assistant
              </p>

            </div>
          </div>
        </div>

      </div>

      <Footer />
    </div>
  );
}

export default Register;
