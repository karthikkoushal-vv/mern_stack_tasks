import React, { useEffect, useId, useRef, useState } from "react";
import { apiClient, formatDateTime, formatShortDate, getErrorMessage } from "../utils/api.js";

const STATUSES = ["Pending", "In Progress", "In Review", "Completed"];
const PRIORITIES = ["Low", "Medium", "High"];

const EMPTY_FORM = {
  title: "",
  description: "",
  assigneeId: "",
  assignee: "",
  team: "",
  project: "",
  priority: "Medium",
  dueDate: "",
  status: "Pending",
};

function TaskDetailModal({ task, onClose, onCommentAdded, onStatusChange }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const [commentText, setCommentText] = useState("");
  const [posting, setPosting] = useState(false);
  const [summary, setSummary] = useState("");
  const [summarizing, setSummarizing] = useState(false);
  const [nextStatus, setNextStatus] = useState(task?.status || "Pending");
  const [proofFile, setProofFile] = useState(null);
  const [proofPreview, setProofPreview] = useState("");
  const [savingProof, setSavingProof] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (task && !dialog.open) {
      setSummary("");
      setError("");
      setCommentText("");
      setNextStatus(task.status || "Pending");
      setProofFile(null);
      setProofPreview("");
      dialog.showModal();
    } else if (!task && dialog.open) {
      dialog.close();
    }
  }, [task]);

  useEffect(() => {
    if (task?.status) setNextStatus(task.status);
  }, [task?.status]);

  const handleSelectProof = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError("Choose a PNG, JPG, WebP, or GIF status proof image up to 5 MB.");
      return;
    }
    setError("");
    setProofFile(file);
    setProofPreview(URL.createObjectURL(file));
  };

  const handleSaveStatusAndProof = async (event) => {
    event.preventDefault();
    if (!task) return;
    setError("");
    setSavingProof(true);
    const ok = await onStatusChange(task, nextStatus, proofFile, false);
    if (ok) {
      setProofFile(null);
      setProofPreview("");
    }
    setSavingProof(false);
  };

  const handleRemoveProof = async () => {
    if (!task) return;
    setError("");
    setSavingProof(true);
    await onStatusChange(task, nextStatus, null, true);
    setSavingProof(false);
  };

  const handleComment = async (event) => {
    event.preventDefault();
    if (!commentText.trim() || !task) return;
    setPosting(true);
    setError("");
    try {
      const { data } = await apiClient.post(`/tasks/${task._id}/comments`, { text: commentText.trim() });
      setCommentText("");
      if (data.task) onCommentAdded(data.task);
    } catch (err) {
      setError(getErrorMessage(err, "Could not add comment."));
    } finally {
      setPosting(false);
    }
  };

  const handleSummarize = async () => {
    if (!task?.description?.trim()) {
      setError("This task needs a description to summarize.");
      return;
    }
    setSummarizing(true);
    setError("");
    try {
      const { data } = await apiClient.post("/ai/summarize", { description: task.description });
      setSummary(data.summary);
    } catch (err) {
      setError(getErrorMessage(err, "AI summarization is unavailable."));
    } finally {
      setSummarizing(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="pw-dialog pw-dialog-lg"
      closedby="any"
      aria-labelledby={titleId}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = "";
        onClose();
      }}
    >
      {task && (
        <div className="dialog-body">
          <div className="dialog-header">
            <div>
              <span className="eyebrow">TASK DETAILS</span>
              <h1 id={titleId}>{task.title}</h1>
            </div>
            <form method="dialog">
              <button className="btn btn-outline btn-sm" type="submit" value="close" autoFocus>Close</button>
            </form>
          </div>

          <div className="task-modal-meta">
            <span className={`priority-pill priority-${task.priority.toLowerCase()}`}>{task.priority}</span>
            <select
              aria-label="Task status"
              className={`status-select status-${task.status.toLowerCase().replace(/\s+/g, "-")}`}
              value={task.status}
              onChange={(e) => onStatusChange(task, e.target.value)}
            >
              {STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
            <span className="meta-chip">Due {formatShortDate(task.dueDate)}</span>
            {task.assignee && <span className="meta-chip">Assignee: {task.assignee}</span>}
            {task.project?.name && <span className="meta-chip">Project: {task.project.name}</span>}
            {task.team?.name && <span className="meta-chip">Team: {task.team.name}</span>}
          </div>

          {task.image?.url && (
            <a className="task-modal-image" href={task.image.url} target="_blank" rel="noreferrer">
              <img src={task.image.url} alt={task.title} />
            </a>
          )}

          <form className="status-proof-box" onSubmit={handleSaveStatusAndProof}>
            <div className="card-header-row" style={{ marginBottom: 8 }}>
              <div>
                <span className="eyebrow">STATUS &amp; PROOF PICTURE</span>
                <strong>Update progress or attach a status screenshot/photo</strong>
              </div>
              {task.statusImage?.url && (
                <a className="proof-link-badge" href={task.statusImage.url} target="_blank" rel="noreferrer">
                  View current proof ↗
                </a>
              )}
            </div>

            <div className="status-proof-controls">
              <select
                aria-label="Update status"
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value)}
              >
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
              <label className="btn btn-outline btn-sm">
                {proofFile ? proofFile.name : "Choose status pic"}
                <input
                  type="file"
                  hidden
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleSelectProof}
                />
              </label>
              <button type="submit" className="btn btn-primary btn-sm" disabled={savingProof}>
                {savingProof ? "Saving…" : "Save status & pic"}
              </button>
              {task.statusImage?.url && (
                <button type="button" className="btn btn-danger-outline btn-sm" disabled={savingProof} onClick={handleRemoveProof}>
                  Remove pic
                </button>
              )}
            </div>

            {(proofPreview || task.statusImage?.url) && (
              <div className="status-proof-preview">
                <img src={proofPreview || task.statusImage.url} alt="Status proof" />
                <div>
                  <strong>{proofPreview ? "New status pic ready to upload" : "Uploaded status proof"}</strong>
                  {!proofPreview && task.statusImage?.uploadedBy?.name && (
                    <small>Uploaded by {task.statusImage.uploadedBy.name} · {formatDateTime(task.statusImage.uploadedAt)}</small>
                  )}
                </div>
              </div>
            )}
          </form>

          <div className="task-modal-desc">
            <div className="card-header-row">
              <strong>Description</strong>
              {task.description && (
                <button type="button" className="btn btn-outline btn-sm" onClick={handleSummarize} disabled={summarizing}>
                  {summarizing ? "Summarizing…" : "✦ AI Summary"}
                </button>
              )}
            </div>
            <p>{task.description || "No description provided."}</p>
            {summary && <div className="alert alert-info"><strong>AI Summary:</strong> {summary}</div>}
          </div>

          {error && <div className="alert alert-error" role="alert">{error}</div>}

          <div className="comments-section">
            <strong>Comments ({task.comments?.length || 0})</strong>
            <div className="comments-list">
              {(task.comments || []).length === 0 ? (
                <p className="muted-empty">No comments yet. Start the discussion below.</p>
              ) : (
                task.comments.map((comment) => (
                  <div className="comment-item" key={comment._id || `${comment.createdAt}-${comment.text}`}>
                    <div className="comment-head">
                      <strong>{comment.user?.name || "Team Member"}</strong>
                      <small>{formatDateTime(comment.createdAt)}</small>
                    </div>
                    <p>{comment.text}</p>
                  </div>
                ))
              )}
            </div>

            <form className="comment-form" onSubmit={handleComment}>
              <input
                type="text"
                maxLength={1000}
                placeholder="Write an update or question…"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
              />
              <button className="btn btn-primary btn-sm" type="submit" disabled={posting || !commentText.trim()}>
                {posting ? "Posting…" : "Post"}
              </button>
            </form>
          </div>
        </div>
      )}
    </dialog>
  );
}

export function TasksView({
  user,
  tasks,
  users,
  teams,
  projects,
  loading,
  openCreateInitially = false,
  onConsumeOpenCreate,
  onTaskSaved,
  onTaskDeleted,
  onStatusChange,
  onNotify,
}) {
  const canManage = user.role === "Admin" || user.role === "Manager";
  const isAdmin = user.role === "Admin";

  const [showForm, setShowForm] = useState(openCreateInitially && canManage);
  const [editingTask, setEditingTask] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [removeImage, setRemoveImage] = useState(false);
  const [statusImageFile, setStatusImageFile] = useState(null);
  const [statusImagePreview, setStatusImagePreview] = useState("");
  const [removeStatusImage, setRemoveStatusImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [aiSummary, setAiSummary] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [projectFilter, setProjectFilter] = useState("All");
  const [detailTaskId, setDetailTaskId] = useState(null);

  useEffect(() => {
    if (openCreateInitially && canManage) {
      setEditingTask(null);
      setForm(EMPTY_FORM);
      setShowForm(true);
      onConsumeOpenCreate?.();
    }
  }, [openCreateInitially, canManage, onConsumeOpenCreate]);

  const activeUsers = users.filter((u) => u.active !== false);
  const detailTask = tasks.find((t) => t._id === detailTaskId) || null;

  const visibleTasks = tasks.filter((task) => {
    const q = search.trim().toLowerCase();
    const matchesSearch = !q || [task.title, task.description, task.assignee, task.project?.name, task.team?.name]
      .some((val) => String(val || "").toLowerCase().includes(q));
    const matchesStatus = statusFilter === "All" || task.status === statusFilter;
    const matchesPriority = priorityFilter === "All" || task.priority === priorityFilter;
    const matchesProject = projectFilter === "All" || String(task.project?._id || task.project || "") === projectFilter;
    return matchesSearch && matchesStatus && matchesPriority && matchesProject;
  });

  const startEdit = (task) => {
    setEditingTask(task);
    setForm({
      title: task.title,
      description: task.description || "",
      assigneeId: task.assigneeId?._id || task.assigneeId || "",
      assignee: task.assignee || "",
      team: task.team?._id || task.team || "",
      project: task.project?._id || task.project || "",
      priority: task.priority,
      dueDate: task.dueDate ? task.dueDate.slice(0, 10) : "",
      status: task.status,
    });
    setImageFile(null);
    setImagePreview(task.image?.url || "");
    setRemoveImage(false);
    setStatusImageFile(null);
    setStatusImagePreview(task.statusImage?.url || "");
    setRemoveStatusImage(false);
    setFormError("");
    setAiSummary("");
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const resetForm = () => {
    setEditingTask(null);
    setForm(EMPTY_FORM);
    setImageFile(null);
    setImagePreview("");
    setRemoveImage(false);
    setStatusImageFile(null);
    setStatusImagePreview("");
    setRemoveStatusImage(false);
    setFormError("");
    setAiSummary("");
    setShowForm(false);
  };

  const handleSelectImage = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setFormError("Choose a PNG, JPG, WebP, or GIF image up to 5 MB.");
      return;
    }
    setFormError("");
    setImageFile(file);
    setRemoveImage(false);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleSelectStatusImage = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setFormError("Choose a PNG, JPG, WebP, or GIF status picture up to 5 MB.");
      return;
    }
    setFormError("");
    setStatusImageFile(file);
    setRemoveStatusImage(false);
    setStatusImagePreview(URL.createObjectURL(file));
  };

  const handleAiSummarize = async () => {
    if (!form.description.trim()) {
      setFormError("Enter a description first to generate an AI summary.");
      return;
    }
    setAiLoading(true);
    setFormError("");
    try {
      const { data } = await apiClient.post("/ai/summarize", { description: form.description });
      setAiSummary(data.summary);
    } catch (err) {
      setFormError(getErrorMessage(err, "AI summarization failed."));
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError("");
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("title", form.title.trim());
      formData.append("description", form.description.trim());
      formData.append("priority", form.priority);
      formData.append("dueDate", form.dueDate);
      formData.append("status", form.status);
      if (form.assigneeId) {
        formData.append("assigneeId", form.assigneeId);
        const matched = activeUsers.find((u) => String(u.id) === form.assigneeId);
        formData.append("assignee", matched?.name || form.assignee.trim());
      } else {
        formData.append("assigneeId", "");
        formData.append("assignee", form.assignee.trim());
      }
      formData.append("team", form.team || "");
      formData.append("project", form.project || "");
      if (imageFile) formData.append("image", imageFile);
      if (removeImage) formData.append("removeImage", "true");
      if (statusImageFile) formData.append("statusImage", statusImageFile);
      if (removeStatusImage) formData.append("removeStatusImage", "true");

      const { data } = editingTask
        ? await apiClient.put(`/tasks/${editingTask._id}`, formData)
        : await apiClient.post("/tasks", formData);

      onTaskSaved(data.task, Boolean(editingTask));
      resetForm();
    } catch (err) {
      setFormError(getErrorMessage(err, "Could not save task."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (task) => {
    if (!window.confirm(`Delete "${task.title}"? This action cannot be undone.`)) return;
    try {
      await apiClient.delete(`/tasks/${task._id}`);
      onTaskDeleted(task._id);
      onNotify("success", "Task deleted.");
    } catch (err) {
      onNotify("error", getErrorMessage(err, "Could not delete task."));
    }
  };

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <span className="eyebrow">{canManage ? "TASK OPERATIONS" : "MY DELIVERABLES"}</span>
          <h1>{canManage ? "Tasks & Assignments" : "Assigned Tasks"}</h1>
          <p>{canManage ? "Create, assign, track, and collaborate on workspace tasks." : "Update progress and collaborate on tasks assigned to you."}</p>
        </div>
        {canManage && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => (showForm ? resetForm() : setShowForm(true))}
          >
            {showForm ? "Close form" : "＋ New task"}
          </button>
        )}
      </div>

      {canManage && showForm && (
        <form className="surface-card form-card" onSubmit={handleSubmit}>
          <div className="card-header-row">
            <div>
              <span className="eyebrow">{editingTask ? "EDIT TASK" : "NEW TASK"}</span>
              <h2>{editingTask ? `Update "${editingTask.title}"` : "Create a task"}</h2>
            </div>
            <button type="button" className="btn btn-outline btn-sm" onClick={resetForm}>Cancel</button>
          </div>

          {formError && <div className="alert alert-error" role="alert">{formError}</div>}

          <div className="form-grid-2">
            <label className="form-field span-2">
              <span>Task title <b className="req">*</b></span>
              <input
                type="text"
                required
                minLength={3}
                maxLength={120}
                placeholder="e.g. Implement OAuth session audit logging"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              />
            </label>

            <label className="form-field span-2">
              <div className="label-row">
                <span>Description</span>
                <button type="button" className="btn btn-outline btn-xs" onClick={handleAiSummarize} disabled={aiLoading}>
                  {aiLoading ? "Summarizing…" : "✦ Summarize with AI"}
                </button>
              </div>
              <textarea
                rows={3}
                maxLength={2000}
                placeholder="Add scope, acceptance criteria, or helpful links…"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
              {aiSummary && <div className="alert alert-info"><strong>AI Summary:</strong> {aiSummary}</div>}
            </label>

            <label className="form-field">
              <span>Assign to user</span>
              <select
                value={form.assigneeId}
                onChange={(e) => {
                  const id = e.target.value;
                  const member = activeUsers.find((u) => String(u.id) === id);
                  setForm((f) => ({ ...f, assigneeId: id, assignee: member ? member.name : f.assignee }));
                }}
              >
                <option value="">Unassigned / Custom name</option>
                {activeUsers.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name} ({member.role})
                  </option>
                ))}
              </select>
            </label>

            <label className="form-field">
              <span>Assignee display name</span>
              <input
                type="text"
                maxLength={80}
                placeholder="Optional display label"
                value={form.assignee}
                onChange={(e) => setForm((f) => ({ ...f, assignee: e.target.value }))}
              />
            </label>

            <label className="form-field">
              <span>Project</span>
              <select value={form.project} onChange={(e) => setForm((f) => ({ ...f, project: e.target.value }))}>
                <option value="">No linked project</option>
                {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
              </select>
            </label>

            <label className="form-field">
              <span>Team</span>
              <select value={form.team} onChange={(e) => setForm((f) => ({ ...f, team: e.target.value }))}>
                <option value="">No linked team</option>
                {teams.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
              </select>
            </label>

            <label className="form-field">
              <span>Priority <b className="req">*</b></span>
              <select value={form.priority} onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}>
                {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
              </select>
            </label>

            <label className="form-field">
              <span>Status <b className="req">*</b></span>
              <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>

            <label className="form-field">
              <span>Due date <b className="req">*</b></span>
              <input
                type="date"
                required
                value={form.dueDate}
                onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))}
              />
            </label>

            <label className="form-field">
              <span>Attachment image</span>
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleSelectImage} />
              {imagePreview && (
                <div className="upload-preview-row">
                  <img src={imagePreview} alt="Task preview" />
                  <button
                    type="button"
                    className="btn btn-outline btn-xs"
                    onClick={() => {
                      setImageFile(null);
                      setImagePreview("");
                      setRemoveImage(true);
                    }}
                  >
                    Remove
                  </button>
                </div>
              )}
            </label>

            <label className="form-field">
              <span>Status proof picture (optional)</span>
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleSelectStatusImage} />
              {statusImagePreview && (
                <div className="upload-preview-row">
                  <img src={statusImagePreview} alt="Status proof preview" />
                  <button
                    type="button"
                    className="btn btn-outline btn-xs"
                    onClick={() => {
                      setStatusImageFile(null);
                      setStatusImagePreview("");
                      setRemoveStatusImage(true);
                    }}
                  >
                    Remove
                  </button>
                </div>
              )}
            </label>
          </div>

          <div className="form-actions-bar">
            <span className="field-note">Real-time updates broadcast automatically via Socket.IO.</span>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Saving…" : editingTask ? "Save changes" : "Create task"}
            </button>
          </div>
        </form>
      )}

      <section className="surface-card">
        <div className="filter-bar">
          <input
            type="search"
            className="filter-search"
            placeholder="Search tasks, assignees, projects…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
            <option value="All">All statuses</option>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
          <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} aria-label="Filter by priority">
            <option value="All">All priorities</option>
            {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
          </select>
          <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} aria-label="Filter by project">
            <option value="All">All projects</option>
            {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
          </select>
          <span className="filter-summary">{visibleTasks.length} of {tasks.length}</span>
        </div>

        {loading && tasks.length === 0 ? (
          <p className="muted-empty">Loading tasks…</p>
        ) : visibleTasks.length === 0 ? (
          <div className="empty-box">
            <strong>No matching tasks</strong>
            <p>{tasks.length === 0 ? "No tasks have been created yet." : "Adjust your search or filters to see tasks."}</p>
          </div>
        ) : (
          <div className="task-cards-grid">
            {visibleTasks.map((task) => (
              <article className="task-item-card" key={task._id}>
                {task.image?.url && <img className="task-thumb" src={task.image.url} alt="" />}
                <div className="task-item-main">
                  <div className="task-item-top">
                    <h3>{task.title}</h3>
                    <span className={`priority-pill priority-${task.priority.toLowerCase()}`}>{task.priority}</span>
                  </div>
                  {task.description && <p className="task-item-desc">{task.description}</p>}
                  <div className="task-item-meta">
                    <span>👤 {task.assignee || task.assigneeId?.name || "Unassigned"}</span>
                    <span>📅 {formatShortDate(task.dueDate)}</span>
                    {task.project?.name && <span>📁 {task.project.name}</span>}
                    {task.team?.name && <span>👥 {task.team.name}</span>}
                    <span>💬 {task.comments?.length || 0}</span>
                    {task.statusImage?.url && (
                      <a className="proof-link-badge" href={task.statusImage.url} target="_blank" rel="noreferrer">
                        📷 Status proof ↗
                      </a>
                    )}
                  </div>
                </div>
                <div className="task-item-controls">
                  <select
                    aria-label={`Update status for ${task.title}`}
                    className={`status-select status-${task.status.toLowerCase().replace(/\s+/g, "-")}`}
                    value={task.status}
                    onChange={(e) => onStatusChange(task, e.target.value)}
                  >
                    {STATUSES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                  <button type="button" className="btn btn-outline btn-xs" onClick={() => setDetailTaskId(task._id)}>
                    Status pic / Details
                  </button>
                  {canManage && (
                    <button type="button" className="btn btn-outline btn-xs" onClick={() => startEdit(task)}>
                      Edit
                    </button>
                  )}
                  {isAdmin && (
                    <button type="button" className="btn btn-danger-outline btn-xs" onClick={() => handleDelete(task)}>
                      Delete
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <TaskDetailModal
        task={detailTask}
        onClose={() => setDetailTaskId(null)}
        onCommentAdded={(updatedTask) => onTaskSaved(updatedTask, true)}
        onStatusChange={onStatusChange}
      />
    </div>
  );
}
