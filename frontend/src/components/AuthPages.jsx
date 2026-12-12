import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiClient, getErrorMessage } from "../utils/api.js";

export function AuthPage({ mode = "login", onAuthenticated }) {
  const navigate = useNavigate();
  const isRegister = mode === "register";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const endpoint = isRegister ? "/auth/register" : "/auth/login";
      const payload = isRegister
        ? { name: name.trim(), email: email.trim(), password }
        : { email: email.trim(), password };
      const { data } = await apiClient.post(endpoint, payload);
      onAuthenticated(data.user, isRegister ? "Account created. Welcome to PulseWorks!" : "Welcome back!");
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, isRegister ? "Could not create account." : "Sign in failed."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-layout">
      <aside className="auth-aside">
        <Link className="brand-logo brand-logo-light" to="/">
          <span className="brand-badge">P</span>
          <span>PulseWorks</span>
        </Link>

        <div className="auth-aside-copy">
          <span className="pill-eyebrow light">ROLE-VERIFIED WORKSPACE</span>
          <h1>
            Structured execution for <span>modern teams</span>.
          </h1>
          <p>
            Manage deliverables across Admin, Manager, and Employee roles with live task updates,
            team coordination, and full security observability.
          </p>

          <div className="auth-role-cards">
            <div>
              <strong>Admin &amp; Manager</strong>
              <span>Assign tasks, manage projects &amp; teams, inspect audit logs</span>
            </div>
            <div>
              <strong>Employee</strong>
              <span>Update assigned task progress, collaborate via comments</span>
            </div>
          </div>
        </div>

        <p className="auth-aside-foot">
          Protected with HTTP-only JWT cookies, bcrypt hashing, and real-time audit logging.
        </p>
      </aside>

      <main className="auth-main">
        <Link className="auth-top-link" to="/">← Back to home</Link>

        <section className="auth-card">
          <span className="eyebrow">{isRegister ? "CREATE ACCOUNT" : "WELCOME BACK"}</span>
          <h2>{isRegister ? "Join PulseWorks" : "Sign in to workspace"}</h2>
          <p className="auth-sub">
            {isRegister
              ? "The first account created becomes workspace Admin; subsequent sign-ups start as Employee."
              : "Enter your work email and password to continue."}
          </p>

          {error && <div className="alert alert-error" role="alert">{error}</div>}

          <form className="stack-form" onSubmit={handleSubmit}>
            {isRegister && (
              <label className="form-field">
                <span>Full name</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  autoComplete="name"
                  placeholder="Alex Morgan"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
            )}

            <label className="form-field">
              <span>Work email</span>
              <input
                type="email"
                required
                maxLength={254}
                autoComplete="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>

            <label className="form-field">
              <span>Password</span>
              <div className="password-input-wrap">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={isRegister ? 10 : 1}
                  maxLength={72}
                  autoComplete={isRegister ? "new-password" : "current-password"}
                  placeholder={isRegister ? "10+ chars, upper, lower & number" : "Enter your password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="password-eye-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              {isRegister && (
                <small className="field-note">
                  Must be 10–72 characters including uppercase, lowercase, and a number.
                </small>
              )}
            </label>

            <button className="btn btn-primary btn-full" type="submit" disabled={submitting}>
              {submitting ? "Please wait…" : isRegister ? "Create account" : "Sign in"}
            </button>
          </form>

          <p className="auth-footer-switch">
            {isRegister ? "Already have an account?" : "New to PulseWorks?"}{" "}
            <Link to={isRegister ? "/login" : "/register"}>
              {isRegister ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
