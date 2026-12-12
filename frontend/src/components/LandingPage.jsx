import React from "react";
import { Link } from "react-router-dom";

export function LandingPage({ user }) {
  return (
    <div className="landing-shell">
      <header className="landing-header">
        <Link className="brand-logo" to="/">
          <span className="brand-badge">P</span>
          <span>PulseWorks</span>
        </Link>
        <nav className="landing-nav">
          {user ? (
            <Link className="btn btn-primary" to="/dashboard">
              Open workspace <span aria-hidden="true">→</span>
            </Link>
          ) : (
            <>
              <Link className="btn btn-ghost" to="/login">Sign in</Link>
              <Link className="btn btn-primary" to="/register">Get started</Link>
            </>
          )}
        </nav>
      </header>

      <main className="landing-main">
        <section className="landing-hero">
          <div className="hero-content">
            <span className="pill-eyebrow">
              <i className="pulse-dot" /> REAL-TIME WORKSPACE &amp; AUDIT CONTROL
            </span>
            <h1>
              Coordinate teams, projects, and tasks with <span>clarity</span>.
            </h1>
            <p className="hero-lead">
              PulseWorks unifies role-verified task management, live Socket.IO collaboration,
              Gemini AI task summaries, and immutable Admin activity logging in one deployable MERN workspace.
            </p>
            <div className="hero-cta">
              <Link className="btn btn-primary btn-lg" to={user ? "/dashboard" : "/register"}>
                {user ? "Go to dashboard" : "Create workspace account"} <span aria-hidden="true">→</span>
              </Link>
              {!user && (
                <Link className="btn btn-outline btn-lg" to="/login">
                  Sign in to existing account
                </Link>
              )}
            </div>
          </div>

          <div className="hero-preview-card" aria-hidden="true">
            <div className="preview-topbar">
              <span />
              <span />
              <span />
              <small>pulseworks.app/dashboard</small>
            </div>
            <div className="preview-body">
              <div className="preview-metric-row">
                <div>
                  <span>ACTIVE SPRINT</span>
                  <strong>92% On Track</strong>
                </div>
                <span className="preview-live-tag">● Live Sync</span>
              </div>
              <div className="preview-task-item">
                <i className="dot indigo" />
                <div>
                  <strong>Deploy production audit pipeline</strong>
                  <small>Admin · High Priority</small>
                </div>
                <span className="preview-badge done">Completed</span>
              </div>
              <div className="preview-task-item">
                <i className="dot emerald" />
                <div>
                  <strong>Real-time Socket.IO room broadcasts</strong>
                  <small>Engineering Team · In Progress</small>
                </div>
                <span className="preview-badge active">In Progress</span>
              </div>
              <div className="preview-task-item">
                <i className="dot amber" />
                <div>
                  <strong>Review Q4 release checklist</strong>
                  <small>Product Launch · In Review</small>
                </div>
                <span className="preview-badge review">In Review</span>
              </div>
            </div>
          </div>
        </section>

        <section className="landing-features" aria-label="Platform capabilities">
          <article className="feature-card">
            <span className="feature-icon">⚡</span>
            <h2>Real-time Socket.IO Sync</h2>
            <p>Instant task assignments, status transitions, comments, and admin security alerts without refreshing.</p>
          </article>
          <article className="feature-card">
            <span className="feature-icon">🛡</span>
            <h2>RBAC &amp; Audit Trail</h2>
            <p>Admin, Manager, and Employee permissions backed by Winston logging and immutable MongoDB audit records.</p>
          </article>
          <article className="feature-card">
            <span className="feature-icon">✦</span>
            <h2>Projects, Teams &amp; AI</h2>
            <p>Organize cross-functional teams, monitor project completion rates, and summarize complex tasks with Gemini.</p>
          </article>
        </section>
      </main>
    </div>
  );
}
