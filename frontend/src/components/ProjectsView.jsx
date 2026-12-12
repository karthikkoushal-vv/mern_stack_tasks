import React, { useState } from "react";
import { apiClient, formatShortDate, getErrorMessage } from "../utils/api.js";

const PROJECT_STATUSES = ["Planning", "Active", "On Hold", "Completed"];

const EMPTY_PROJECT = {
  name: "",
  description: "",
  startDate: "",
  endDate: "",
  manager: "",
  teams: [],
  status: "Planning",
};

export function ProjectsView({ user, projects, teams, users, loading, onRefresh, onNotify }) {
  const canManage = user.role === "Admin" || user.role === "Manager";
  const isAdmin = user.role === "Admin";

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_PROJECT);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const managers = users.filter((u) => u.active !== false && (u.role === "Admin" || u.role === "Manager"));

  const startEdit = (project) => {
    setEditingId(project._id);
    setForm({
      name: project.name,
      description: project.description || "",
      startDate: project.startDate ? project.startDate.slice(0, 10) : "",
      endDate: project.endDate ? project.endDate.slice(0, 10) : "",
      manager: project.manager?._id || project.manager || "",
      teams: (project.teams || []).map((t) => String(t._id || t)),
      status: project.status || "Planning",
    });
    setError("");
    setShowForm(true);
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(EMPTY_PROJECT);
    setError("");
    setShowForm(false);
  };

  const toggleTeam = (teamId) => {
    setForm((current) => ({
      ...current,
      teams: current.teams.includes(teamId)
        ? current.teams.filter((id) => id !== teamId)
        : [...current.teams, teamId],
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (editingId) {
        await apiClient.put(`/projects/${editingId}`, form);
        onNotify("success", "Project updated.");
      } else {
        await apiClient.post("/projects", form);
        onNotify("success", "Project created.");
      }
      resetForm();
      await onRefresh();
    } catch (err) {
      setError(getErrorMessage(err, "Could not save project."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (project) => {
    if (!window.confirm(`Delete project "${project.name}"? Linked tasks will remain unassigned.`)) return;
    try {
      await apiClient.delete(`/projects/${project._id}`);
      onNotify("success", "Project deleted.");
      await onRefresh();
    } catch (err) {
      onNotify("error", getErrorMessage(err, "Could not delete project."));
    }
  };

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <span className="eyebrow">PORTFOLIO &amp; ROADMAP</span>
          <h1>Projects</h1>
          <p>{canManage ? "Plan timelines, link teams, and track completion progress." : "Projects associated with your teams and tasks."}</p>
        </div>
        {canManage && (
          <button type="button" className="btn btn-primary" onClick={() => (showForm ? resetForm() : setShowForm(true))}>
            {showForm ? "Close form" : "＋ New project"}
          </button>
        )}
      </div>

      {canManage && showForm && (
        <form className="surface-card form-card" onSubmit={handleSubmit}>
          <div className="card-header-row">
            <div>
              <span className="eyebrow">{editingId ? "EDIT PROJECT" : "NEW PROJECT"}</span>
              <h2>{editingId ? "Update project" : "Create a project"}</h2>
            </div>
            <button type="button" className="btn btn-outline btn-sm" onClick={resetForm}>Cancel</button>
          </div>

          {error && <div className="alert alert-error" role="alert">{error}</div>}

          <div className="form-grid-2">
            <label className="form-field span-2">
              <span>Project name <b className="req">*</b></span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                placeholder="e.g. Q4 Cloud Migration"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </label>

            <label className="form-field span-2">
              <span>Description</span>
              <textarea
                rows={3}
                maxLength={2000}
                placeholder="Goals, deliverables, and milestones…"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            </label>

            <label className="form-field">
              <span>Start date <b className="req">*</b></span>
              <input
                type="date"
                required
                value={form.startDate}
                onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
              />
            </label>

            <label className="form-field">
              <span>End date <b className="req">*</b></span>
              <input
                type="date"
                required
                value={form.endDate}
                onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
              />
            </label>

            <label className="form-field">
              <span>Project status</span>
              <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
                {PROJECT_STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>

            <label className="form-field">
              <span>Project manager</span>
              <select value={form.manager} onChange={(e) => setForm((f) => ({ ...f, manager: e.target.value }))}>
                <option value="">Default (current user)</option>
                {managers.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.role})</option>)}
              </select>
            </label>

            <div className="form-field span-2">
              <span>Assigned teams</span>
              {teams.length === 0 ? (
                <p className="field-note">No teams created yet. Create a team in the Teams section first.</p>
              ) : (
                <div className="chip-picker">
                  {teams.map((team) => {
                    const selected = form.teams.includes(String(team._id));
                    return (
                      <label key={team._id} className={`chip-option${selected ? " selected" : ""}`}>
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleTeam(String(team._id))}
                        />
                        <span>{team.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="form-actions-bar">
            <span className="field-note">Team members receive live notifications when linked to a project.</span>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Saving…" : editingId ? "Save project" : "Create project"}
            </button>
          </div>
        </form>
      )}

      {loading && projects.length === 0 ? (
        <div className="surface-card"><p className="muted-empty">Loading projects…</p></div>
      ) : projects.length === 0 ? (
        <div className="surface-card empty-box">
          <strong>No projects yet</strong>
          <p>{canManage ? "Create your first project to organize tasks and teams." : "Projects you are part of will appear here."}</p>
        </div>
      ) : (
        <div className="cards-grid-2">
          {projects.map((project) => (
            <article className="surface-card entity-card" key={project._id}>
              <div className="entity-card-top">
                <span className={`status-pill status-${project.status.toLowerCase().replace(/\s+/g, "-")}`}>{project.status}</span>
                <span className="meta-chip">{formatShortDate(project.startDate)} → {formatShortDate(project.endDate)}</span>
              </div>
              <h2>{project.name}</h2>
              <p className="entity-desc">{project.description || "No description provided."}</p>

              <div className="progress-bar-wrap">
                <div className="progress-bar-label">
                  <span>Completion</span>
                  <strong>{project.progress ?? 0}%</strong>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${project.progress ?? 0}%` }} />
                </div>
              </div>

              <div className="entity-meta-list">
                <span>Manager: <b>{project.manager?.name || "Unassigned"}</b></span>
                <span>Teams: <b>{project.teams?.length ? project.teams.map((t) => t.name).join(", ") : "None"}</b></span>
              </div>

              {(canManage || isAdmin) && (
                <div className="entity-actions">
                  {canManage && (
                    <button type="button" className="btn btn-outline btn-xs" onClick={() => startEdit(project)}>
                      Edit
                    </button>
                  )}
                  {isAdmin && (
                    <button type="button" className="btn btn-danger-outline btn-xs" onClick={() => handleDelete(project)}>
                      Delete
                    </button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
