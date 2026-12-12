import React, { useState } from "react";
import { apiClient, getErrorMessage, getInitials } from "../utils/api.js";

const ROLES = ["Admin", "Manager", "Employee"];

export function UsersView({ currentUser, users, loading, onRefresh, onNotify }) {
  const isAdmin = currentUser.role === "Admin";

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("Employee");
  const [createError, setCreateError] = useState("");
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editRole, setEditRole] = useState("Employee");
  const [busyId, setBusyId] = useState("");

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");

  const filteredUsers = users.filter((u) => {
    const q = search.trim().toLowerCase();
    const matchesSearch = !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    const matchesRole = roleFilter === "All" || u.role === roleFilter;
    const matchesStatus = statusFilter === "All"
      || (statusFilter === "Active" && u.active !== false)
      || (statusFilter === "Inactive" && u.active === false);
    return matchesSearch && matchesRole && matchesStatus;
  });

  const handleCreate = async (event) => {
    event.preventDefault();
    setCreateError("");
    setCreating(true);
    try {
      await apiClient.post("/users", {
        name: name.trim(),
        email: email.trim(),
        password,
        role,
      });
      setName("");
      setEmail("");
      setPassword("");
      setRole("Employee");
      setShowCreate(false);
      await onRefresh();
      onNotify("success", "Team member account created.");
    } catch (err) {
      setCreateError(getErrorMessage(err, "Could not create user."));
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (member) => {
    setEditingId(String(member.id));
    setEditName(member.name);
    setEditEmail(member.email);
    setEditRole(member.role);
  };

  const handleSaveEdit = async (event, memberId) => {
    event.preventDefault();
    setBusyId(memberId);
    try {
      await apiClient.put(`/users/${memberId}`, {
        name: editName.trim(),
        email: editEmail.trim(),
        role: editRole,
      });
      setEditingId(null);
      await onRefresh();
      onNotify("success", "User details updated.");
    } catch (err) {
      onNotify("error", getErrorMessage(err, "Could not update user."));
    } finally {
      setBusyId("");
    }
  };

  const handleToggleActive = async (member) => {
    const memberId = String(member.id);
    const nextActive = member.active === false;
    if (!window.confirm(`${nextActive ? "Activate" : "Deactivate"} ${member.name}'s account?`)) return;
    setBusyId(memberId);
    try {
      await apiClient.put(`/users/${memberId}`, { active: nextActive });
      await onRefresh();
      onNotify("success", `${member.name} ${nextActive ? "activated" : "deactivated"}.`);
    } catch (err) {
      onNotify("error", getErrorMessage(err, "Could not change account status."));
    } finally {
      setBusyId("");
    }
  };

  const handleDelete = async (member) => {
    const memberId = String(member.id);
    if (!window.confirm(`Permanently delete ${member.name} (${member.email})?`)) return;
    setBusyId(memberId);
    try {
      await apiClient.delete(`/users/${memberId}`);
      await onRefresh();
      onNotify("success", "User deleted.");
    } catch (err) {
      onNotify("error", getErrorMessage(err, "Could not delete user."));
    } finally {
      setBusyId("");
    }
  };

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <span className="eyebrow">USER GOVERNANCE</span>
          <h1>Team Members</h1>
          <p>Manage workspace accounts, roles, and active access permissions.</p>
        </div>
        {isAdmin && (
          <button type="button" className="btn btn-primary" onClick={() => setShowCreate((s) => !s)}>
            {showCreate ? "Close form" : "＋ Add member"}
          </button>
        )}
      </div>

      {isAdmin && showCreate && (
        <form className="surface-card form-card" onSubmit={handleCreate}>
          <div className="card-header-row">
            <div>
              <span className="eyebrow">PROVISION ACCOUNT</span>
              <h2>Add team member</h2>
            </div>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowCreate(false)}>Cancel</button>
          </div>
          {createError && <div className="alert alert-error" role="alert">{createError}</div>}
          <div className="form-grid-2">
            <label className="form-field">
              <span>Full name <b className="req">*</b></span>
              <input type="text" required minLength={2} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Jordan Taylor" />
            </label>
            <label className="form-field">
              <span>Email address <b className="req">*</b></span>
              <input type="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="jordan@company.com" />
            </label>
            <label className="form-field">
              <span>Initial password <b className="req">*</b></span>
              <input type="password" required minLength={10} maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="10+ chars, upper, lower, number" />
            </label>
            <label className="form-field">
              <span>Role</span>
              <select value={role} onChange={(e) => setRole(e.target.value)}>
                {ROLES.map((r) => <option key={r}>{r}</option>)}
              </select>
            </label>
          </div>
          <div className="form-actions-bar">
            <span className="field-note">Account provisioning is recorded in Admin Activity Logs.</span>
            <button type="submit" className="btn btn-primary" disabled={creating}>
              {creating ? "Creating…" : "Create account"}
            </button>
          </div>
        </form>
      )}

      <section className="surface-card">
        <div className="filter-bar">
          <input
            type="search"
            className="filter-search"
            placeholder="Search by name or email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label="Filter by role">
            <option value="All">All roles</option>
            {ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
            <option value="All">All statuses</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
          <span className="filter-summary">{filteredUsers.length} of {users.length}</span>
        </div>

        {loading && users.length === 0 ? (
          <p className="muted-empty">Loading team directory…</p>
        ) : filteredUsers.length === 0 ? (
          <div className="empty-box">
            <strong>No matching team members</strong>
            <p>Adjust your search or role filters.</p>
          </div>
        ) : (
          <div className="users-grid">
            {filteredUsers.map((member) => {
              const memberId = String(member.id);
              const isSelf = memberId === String(currentUser.id);
              const isActive = member.active !== false;
              const isEditing = editingId === memberId;
              const isBusy = busyId === memberId;

              return (
                <article className={`user-row-card${!isActive ? " inactive" : ""}`} key={memberId}>
                  {isEditing ? (
                    <form className="user-inline-edit" onSubmit={(e) => handleSaveEdit(e, memberId)}>
                      <input type="text" required minLength={2} maxLength={60} value={editName} onChange={(e) => setEditName(e.target.value)} />
                      <input type="email" required maxLength={254} value={editEmail} onChange={(e) => setEditEmail(e.target.value)} />
                      <select value={editRole} disabled={isSelf} onChange={(e) => setEditRole(e.target.value)}>
                        {ROLES.map((r) => <option key={r}>{r}</option>)}
                      </select>
                      <div className="user-edit-btns">
                        <button type="submit" className="btn btn-primary btn-xs" disabled={isBusy}>Save</button>
                        <button type="button" className="btn btn-outline btn-xs" onClick={() => setEditingId(null)}>Cancel</button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="user-row-identity">
                        <div className="user-avatar">
                          {member.profileImage?.url ? <img src={member.profileImage.url} alt="" /> : getInitials(member.name)}
                        </div>
                        <div>
                          <div className="user-row-title">
                            <strong>{member.name}</strong>
                            {isSelf && <span className="meta-chip">You</span>}
                            <span className={`role-pill role-${member.role.toLowerCase()}`}>{member.role}</span>
                            <span className={`status-pill ${isActive ? "status-completed" : "status-inactive"}`}>
                              {isActive ? "Active" : "Inactive"}
                            </span>
                          </div>
                          <small>{member.email}</small>
                        </div>
                      </div>
                      {isAdmin && (
                        <div className="user-row-actions">
                          <button type="button" className="btn btn-outline btn-xs" disabled={isBusy} onClick={() => startEdit(member)}>
                            Edit
                          </button>
                          {!isSelf && (
                            <>
                              <button type="button" className="btn btn-outline btn-xs" disabled={isBusy} onClick={() => handleToggleActive(member)}>
                                {isActive ? "Deactivate" : "Activate"}
                              </button>
                              <button type="button" className="btn btn-danger-outline btn-xs" disabled={isBusy} onClick={() => handleDelete(member)}>
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
