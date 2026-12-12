import React from "react";
import { Link } from "react-router-dom";
import { formatDateTime, formatShortDate } from "../utils/api.js";

export function DashboardView({
  user,
  tasks,
  projects,
  teams,
  activities,
  loading,
  socketConnected,
  onStatusChange,
  onNewTaskClick,
}) {
  const canManage = user.role === "Admin" || user.role === "Manager";
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === "Completed").length;
  const active = tasks.filter((t) => t.status === "In Progress" || t.status === "In Review").length;
  const pending = tasks.filter((t) => t.status === "Pending").length;
  const overdue = tasks.filter((t) => t.status !== "Completed" && t.dueDate && t.dueDate.slice(0, 10) < todayStr).length;
  const completionRate = total ? Math.round((completed / total) * 100) : 0;

  return (
    <div className="page-stack">
      <section className="hero-banner">
        <div>
          <span className="hero-kicker">
            <i className={`status-dot ${socketConnected ? "online" : "offline"}`} />
            {now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })} · {user.role.toUpperCase()} PORTAL
          </span>
          <h1>Welcome back, {user.name.split(" ")[0]}.</h1>
          <p>
            {loading
              ? "Syncing workspace data…"
              : canManage
                ? `Managing ${tasks.length} tasks across ${projects.length} projects and ${teams.length} teams.`
                : `You have ${active + pending} open task${active + pending === 1 ? "" : "s"} assigned to you.`}
          </p>
        </div>
        <div className="hero-banner-actions">
          {canManage ? (
            <button type="button" className="btn btn-light" onClick={onNewTaskClick}>
              ＋ New task
            </button>
          ) : (
            <Link className="btn btn-light" to="/tasks">View my tasks →</Link>
          )}
        </div>
      </section>

      <section className="kpi-grid" aria-label="Workspace metrics">
        <article className="kpi-card">
          <div className="kpi-head">
            <span>TOTAL TASKS</span>
            <i className="kpi-icon indigo">▤</i>
          </div>
          <strong>{total}</strong>
          <small>{canManage ? "Across workspace" : "Assigned to you"}</small>
        </article>
        <article className="kpi-card">
          <div className="kpi-head">
            <span>ACTIVE WORK</span>
            <i className="kpi-icon amber">◷</i>
          </div>
          <strong>{active}</strong>
          <small>In progress &amp; review</small>
        </article>
        <article className="kpi-card">
          <div className="kpi-head">
            <span>COMPLETED</span>
            <i className="kpi-icon emerald">✓</i>
          </div>
          <strong>{completed}</strong>
          <small>{completionRate}% completion rate</small>
        </article>
        <article className="kpi-card">
          <div className="kpi-head">
            <span>OVERDUE</span>
            <i className="kpi-icon rose">!</i>
          </div>
          <strong>{overdue}</strong>
          <small>Past due &amp; open</small>
        </article>
      </section>

      <section className="dashboard-split">
        <article className="surface-card momentum-card">
          <div className="momentum-copy">
            <span className="eyebrow">EXECUTION MOMENTUM</span>
            <h2>{completionRate}% completed</h2>
            <p>
              {completed > 0
                ? `${completed} deliverable${completed === 1 ? "" : "s"} wrapped up. Keep the cadence steady.`
                : "Ready to move tasks from pending to completed."}
            </p>
            <div className="momentum-legend">
              <span><i className="dot indigo" /> Completed <b>{completed}</b></span>
              <span><i className="dot emerald" /> Active <b>{active}</b></span>
              <span><i className="dot slate" /> Pending <b>{pending}</b></span>
            </div>
          </div>
          <div className="progress-ring" style={{ "--progress": `${completionRate * 3.6}deg` }} aria-label={`${completionRate}% complete`}>
            <div>
              <strong>{completionRate}%</strong>
              <span>done</span>
            </div>
          </div>
        </article>

        <article className="surface-card live-feed-card">
          <div className="card-header-row">
            <div>
              <span className="eyebrow">REAL-TIME SOCKET.IO</span>
              <h2>Live activity feed</h2>
            </div>
            {user.role === "Admin" && (
              <Link className="text-cta" to="/logs">Audit logs →</Link>
            )}
          </div>
          {activities.length === 0 ? (
            <p className="muted-empty">No recent notifications yet. Activity appears here in real time.</p>
          ) : (
            <ul className="activity-feed-list">
              {activities.slice(0, 6).map((item) => (
                <li key={item._id} className="activity-feed-item">
                  <span className={`activity-type-dot type-${item.type}`} aria-hidden="true" />
                  <div>
                    <p>{item.message}</p>
                    <small>{item.type} · {formatDateTime(item.createdAt)}</small>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>
      </section>

      <section className="surface-card">
        <div className="card-header-row">
          <div>
            <span className="eyebrow">RECENT DELIVERABLES</span>
            <h2>{canManage ? "Latest workspace tasks" : "Your assigned tasks"}</h2>
          </div>
          <Link className="text-cta" to="/tasks">Manage all tasks →</Link>
        </div>
        {tasks.length === 0 ? (
          <p className="muted-empty">No tasks available yet.</p>
        ) : (
          <div className="compact-task-list">
            {tasks.slice(0, 5).map((task) => (
              <div className="compact-task-row" key={task._id}>
                <div className="compact-task-info">
                  <strong>{task.title}</strong>
                  <span>
                    {task.assignee || task.assigneeId?.name || "Unassigned"} · Due {formatShortDate(task.dueDate)}
                    {task.project?.name ? ` · ${task.project.name}` : ""}
                  </span>
                </div>
                <span className={`priority-pill priority-${task.priority.toLowerCase()}`}>{task.priority}</span>
                {onStatusChange ? (
                  <select
                    aria-label={`Status for ${task.title}`}
                    className={`status-select status-${task.status.toLowerCase().replace(/\s+/g, "-")}`}
                    value={task.status}
                    onChange={(e) => onStatusChange(task, e.target.value)}
                  >
                    <option>Pending</option>
                    <option>In Progress</option>
                    <option>In Review</option>
                    <option>Completed</option>
                  </select>
                ) : (
                  <span className={`status-pill status-${task.status.toLowerCase().replace(/\s+/g, "-")}`}>{task.status}</span>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
