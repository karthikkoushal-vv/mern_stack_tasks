import React, { useState } from "react";
import { apiClient, getErrorMessage, getInitials } from "../utils/api.js";

const EMPTY_TEAM = {
  name: "",
  description: "",
  leader: "",
  members: [],
};

export function TeamsView({ user, teams, users, loading, onRefresh, onNotify }) {
  const canManage = user.role === "Admin" || user.role === "Manager";
  const isAdmin = user.role === "Admin";

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_TEAM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const activeUsers = users.filter((u) => u.active !== false);

  const startEdit = (team) => {
    setEditingId(team._id);
    setForm({
      name: team.name,
      description: team.description || "",
      leader: team.leader?._id || team.leader || "",
      members: (team.members || []).map((m) => String(m._id || m)),
    });
    setError("");
    setShowForm(true);
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(EMPTY_TEAM);
    setError("");
    setShowForm(false);
  };

  const toggleMember = (userId) => {
    setForm((current) => ({
      ...current,
      members: current.members.includes(userId)
        ? current.members.filter((id) => id !== userId)
        : [...current.members, userId],
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (editingId) {
        await apiClient.put(`/teams/${editingId}`, form);
        onNotify("success", "Team updated.");
      } else {
        await apiClient.post("/teams", form);
        onNotify("success", "Team created.");
      }
      resetForm();
      await onRefresh();
    } catch (err) {
      setError(getErrorMessage(err, "Could not save team."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (team) => {
    if (!window.confirm(`Delete team "${team.name}"?`)) return;
    try {
      await apiClient.delete(`/teams/${team._id}`);
      onNotify("success", "Team deleted.");
      await onRefresh();
    } catch (err) {
      onNotify("error", getErrorMessage(err, "Could not delete team."));
    }
  };

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <span className="eyebrow">COLLABORATION GROUPS</span>
          <h1>Teams</h1>
          <p>{canManage ? "Organize employees into functional squads with designated leaders." : "Teams you are currently a member of."}</p>
        </div>
        {canManage && (
          <button type="button" className="btn btn-primary" onClick={() => (showForm ? resetForm() : setShowForm(true))}>
            {showForm ? "Close form" : "＋ New team"}
          </button>
        )}
      </div>

      {canManage && showForm && (
        <form className="surface-card form-card" onSubmit={handleSubmit}>
          <div className="card-header-row">
            <div>
              <span className="eyebrow">{editingId ? "EDIT TEAM" : "NEW TEAM"}</span>
              <h2>{editingId ? "Update team" : "Create a team"}</h2>
            </div>
            <button type="button" className="btn btn-outline btn-sm" onClick={resetForm}>Cancel</button>
          </div>

          {error && <div className="alert alert-error" role="alert">{error}</div>}

          <div className="form-grid-2">
            <label className="form-field">
              <span>Team name <b className="req">*</b></span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                placeholder="e.g. Platform Engineering"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </label>

            <label className="form-field">
              <span>Team leader</span>
              <select value={form.leader} onChange={(e) => setForm((f) => ({ ...f, leader: e.target.value }))}>
                <option value="">Select team leader</option>
                {activeUsers.map((u) => (
                  <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
                ))}
              </select>
            </label>

            <label className="form-field span-2">
              <span>Description</span>
              <textarea
                rows={2}
                maxLength={1000}
                placeholder="What does this team own?"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            </label>

            <div className="form-field span-2">
              <span>Members ({form.members.length} selected)</span>
              <div className="chip-picker">
                {activeUsers.map((member) => {
                  const memberId = String(member.id);
                  const selected = form.members.includes(memberId);
                  return (
                    <label key={memberId} className={`chip-option${selected ? " selected" : ""}`}>
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleMember(memberId)}
                      />
                      <span>{member.name} ({member.role})</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="form-actions-bar">
            <span className="field-note">Members are notified immediately via Socket.IO.</span>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Saving…" : editingId ? "Save team" : "Create team"}
            </button>
          </div>
        </form>
      )}

      {loading && teams.length === 0 ? (
        <div className="surface-card"><p className="muted-empty">Loading teams…</p></div>
      ) : teams.length === 0 ? (
        <div className="surface-card empty-box">
          <strong>No teams yet</strong>
          <p>{canManage ? "Create a team to group collaborators and assign projects." : "You have not been added to a team yet."}</p>
        </div>
      ) : (
        <div className="cards-grid-2">
          {teams.map((team) => (
            <article className="surface-card entity-card" key={team._id}>
              <div className="entity-card-top">
                <span className="meta-chip">{team.members?.length || 0} member{team.members?.length === 1 ? "" : "s"}</span>
                {team.leader?.name && <span className="role-pill role-manager">Lead: {team.leader.name}</span>}
              </div>
              <h2>{team.name}</h2>
              <p className="entity-desc">{team.description || "No description provided."}</p>

              <div className="team-members-chips">
                {(team.members || []).length === 0 ? (
                  <span className="field-note">No members assigned yet.</span>
                ) : (
                  team.members.map((member) => (
                    <span className="member-chip" key={member._id || member.email}>
                      <i>{getInitials(member.name)}</i>
                      {member.name}
                    </span>
                  ))
                )}
              </div>

              {(canManage || isAdmin) && (
                <div className="entity-actions">
                  {canManage && (
                    <button type="button" className="btn btn-outline btn-xs" onClick={() => startEdit(team)}>
                      Edit
                    </button>
                  )}
                  {isAdmin && (
                    <button type="button" className="btn btn-danger-outline btn-xs" onClick={() => handleDelete(team)}>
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
