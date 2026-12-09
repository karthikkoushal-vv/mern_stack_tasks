import React, { useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate, Link, useLocation } from "react-router-dom";
import axios from "axios";
import { io } from "socket.io-client";

const emptyTask = {
  title: "",
  description: "",
  assignee: "",
  priority: "Medium",
  dueDate: "",
  status: "Pending",
};

async function request(path, options = {}) {
  const response = await fetch(path, {
    credentials: "include",
    ...options,
  });
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(data?.message || "Something went wrong. Please try again.");
  return data;
}

function PulseWorksApp() {
  const location = useLocation();
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [authMode, setAuthMode] = useState(location.pathname === "/register" ? "register" : "login");
  const [tasks, setTasks] = useState([]);
  const [form, setForm] = useState(emptyTask);
  const [image, setImage] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [imageRemoved, setImageRemoved] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All tasks");
  const [activities, setActivities] = useState([]);
  const [summary, setSummary] = useState("");
  const [summaryLoading, setSummaryLoading] = useState(false);

  useEffect(() => {
    request("/api/auth/me")
      .then(({ user: currentUser }) => setUser(currentUser))
      .catch((requestError) => {
        if (requestError.message !== "Not authenticated.") setError(requestError.message);
      })
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    request("/api/tasks")
      .then(({ tasks: savedTasks }) => setTasks(savedTasks))
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, [user]);

  useEffect(() => {
    if (!user) return;
    axios.get("/api/activity", { withCredentials: true })
      .then(({ data }) => setActivities(data.activities || []))
      .catch(() => {});
    const socket = io(window.location.origin, { withCredentials: true });
    socket.on("notification", (activity) => {
      setActivities((current) => [activity, ...current.filter((item) => item._id !== activity._id)].slice(0, 30));
    });
    return () => socket.disconnect();
  }, [user]);

  useEffect(() => {
    if (showTaskForm) document.getElementById("task-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [showTaskForm]);

  function setField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  function selectImage(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Choose an image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be 5 MB or smaller.");
      return;
    }
    setError("");
    setImage(file);
    setImageRemoved(false);
    setImagePreview(URL.createObjectURL(file));
  }

  async function submitAuth(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const formData = new FormData(event.currentTarget);
    const payload = Object.fromEntries(formData.entries());
    try {
      const { user: signedInUser } = await request(`/api/auth/${authMode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setUser(signedInUser);
      setNotice(authMode === "register" ? "Account created. Welcome to PulseWorks!" : "Welcome back!");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function submitTask(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");
    const formData = new FormData();
    Object.entries(form).forEach(([key, value]) => formData.append(key, value));
    if (image) formData.append("image", image);
    if (imageRemoved) formData.append("removeImage", "true");
    try {
      const result = await request(editingId ? `/api/tasks/${editingId}` : "/api/tasks", {
        method: editingId ? "PUT" : "POST",
        body: formData,
      });
      setTasks((current) => editingId
        ? current.map((task) => task._id === result.task._id ? result.task : task)
        : [result.task, ...current]);
      resetForm();
      setNotice(editingId ? "Task updated." : "Task created.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function summarizeTask() {
    if (!form.description.trim()) {
      setError("Enter a task description before generating an AI summary.");
      return;
    }
    setSummaryLoading(true);
    setError("");
    try {
      const { data } = await axios.post("/api/ai/summarize", { description: form.description }, { withCredentials: true });
      setSummary(data.summary);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "AI summarization failed.");
    } finally {
      setSummaryLoading(false);
    }
  }

  function editTask(task) {
    setEditingId(task._id);
    setShowTaskForm(true);
    setForm({
      title: task.title,
      description: task.description,
      assignee: task.assignee,
      priority: task.priority,
      dueDate: task.dueDate.slice(0, 10),
      status: task.status,
    });
    setImage(null);
    setImagePreview(task.image?.url || "");
    setImageRemoved(false);
    setError("");
    setNotice("");
  }

  function resetForm() {
    setEditingId(null);
    setShowTaskForm(false);
    setForm(emptyTask);
    setImage(null);
    setImagePreview("");
    setImageRemoved(false);
    const fileInput = document.getElementById("task-image");
    if (fileInput) fileInput.value = "";
  }

  async function deleteTask(task) {
    if (!window.confirm(`Delete "${task.title}"? This cannot be undone.`)) return;
    setError("");
    try {
      await request(`/api/tasks/${task._id}`, { method: "DELETE" });
      setTasks((current) => current.filter((item) => item._id !== task._id));
      if (editingId === task._id) resetForm();
      setNotice("Task deleted.");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function signOut() {
    try {
      await request("/api/auth/logout", { method: "POST" });
      setUser(null);
      setTasks([]);
      setNotice("");
      resetForm();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const completedCount = tasks.filter((task) => task.status === "Completed").length;
  const inProgressCount = tasks.filter((task) => task.status === "In Progress").length;
  const overdueCount = tasks.filter((task) => task.status !== "Completed" && task.dueDate.slice(0, 10) < today).length;
  const visibleTasks = tasks.filter((task) => {
    const matchesStatus = statusFilter === "All tasks" || task.status === statusFilter;
    const query = search.trim().toLowerCase();
    const matchesSearch = !query || [task.title, task.description, task.assignee]
      .some((value) => value?.toLowerCase().includes(query));
    return matchesStatus && matchesSearch;
  });

  const systemStatus = error ? "Attention" : user ? "Operational" : "Authentication";
  const bannerMessage = systemStatus === "Operational"
    ? "PulseWorks-AI is online and your workspace is up to date."
    : systemStatus === "Attention"
      ? "PulseWorks-AI needs attention: review the message below."
      : "PulseWorks-AI is ready for secure sign-in.";

  if (!authChecked) {
    return <main className="auth-page"><div className="state-message">Loading your workspace…</div></main>;
  }

  if (!user) {
    return (
      <main className="auth-page">
        <section className="auth-card">
          <a className="brand auth-brand" href="/" aria-label="PulseWorks home"><span className="brand-mark">P</span><span>pulseworks</span></a>
          <p className="eyebrow">YOUR TEAM WORKSPACE</p>
          <h1>{authMode === "login" ? "Welcome back" : "Create your account"}</h1>
          <p className="auth-subtitle">{authMode === "login" ? "Sign in to manage your team's tasks." : "Get started with a secure workspace account."}</p>
          {error && <div className="alert error-alert" role="alert">{error}</div>}
          <form className="auth-form" onSubmit={submitAuth}>
            {authMode === "register" && <label>Full name<input name="name" autoComplete="name" required minLength="2" maxLength="60" placeholder="Your name" /></label>}
            <label>Email address<input name="email" type="email" autoComplete="email" required maxLength="254" placeholder="you@company.com" /></label>
            <label>Password<input name="password" type="password" autoComplete={authMode === "login" ? "current-password" : "new-password"} required minLength={authMode === "register" ? 10 : 1} placeholder={authMode === "register" ? "At least 10 characters" : "Your password"} /></label>
            {authMode === "register" && <p className="password-hint">Use at least 10 characters with uppercase, lowercase, and a number.</p>}
            <button className="submit-button auth-submit" type="submit" disabled={loading}>{loading ? "Please wait…" : authMode === "login" ? "Sign in" : "Create account"}</button>
          </form>
          <p className="auth-switch">{authMode === "login" ? "New to PulseWorks?" : "Already have an account?"}{" "}
            <button type="button" onClick={() => { setAuthMode(authMode === "login" ? "register" : "login"); setError(""); }}>
              {authMode === "login" ? "Create account" : "Sign in"}
            </button>
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="PulseWorks home"><span className="brand-mark">P</span><span>pulseworks</span></a>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="navigation" aria-label="Main navigation">
          <a href="#overview" className="nav-item active"><span className="nav-icon">▦</span> Overview</a>
          <button type="button" className="nav-item" onClick={() => { setStatusFilter("All tasks"); document.getElementById("task-list")?.scrollIntoView({ behavior: "smooth" }); }}><span className="nav-icon">▤</span> All tasks <span className="nav-count">{tasks.length}</span></button>
          <button type="button" className="nav-item" onClick={() => { setStatusFilter("In Progress"); document.getElementById("task-list")?.scrollIntoView({ behavior: "smooth" }); }}><span className="nav-icon">◷</span> In progress</button>
          <button type="button" className="nav-item" onClick={() => { setStatusFilter("Completed"); document.getElementById("task-list")?.scrollIntoView({ behavior: "smooth" }); }}><span className="nav-icon">✓</span> Completed</button>
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-spark">✳</div><strong>Keep work moving</strong><p>A clear task list makes every next step easier.</p></div>
          <div className="profile">
            <div className="profile-avatar">{user.name.slice(0, 2).toUpperCase()}</div>
            <div><strong>{user.name}</strong><span>{user.email}</span></div>
            <button type="button" aria-label="Sign out" title="Sign out" onClick={signOut}>↗</button>
          </div>
        </div>
      </aside>

      <section className="main-panel">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><span className="crumb-chevron">/</span><strong>Overview</strong></div>
          <div className="topbar-right"><span className="workspace-pill"><span className="online-dot" /> Personal workspace</span><div className="mini-avatar">{user.name.slice(0, 2).toUpperCase()}</div></div>
        </header>

        <div className="content dashboard-content" id="overview">
          <section className={`alert ${systemStatus === "Operational" ? "success-alert" : "error-alert"}`} role="status">
            <strong>{systemStatus}</strong> · {bannerMessage} · {now.toLocaleString()}
          </section>
          <div className="dashboard-heading">
            <div><p className="eyebrow">{now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" }).toUpperCase()}</p><h1>Good to see you, {user.name.split(" ")[0]}.</h1><p>Here’s what’s happening with your work today.</p></div>
            <button className="submit-button new-task-button" type="button" onClick={() => { resetForm(); setShowTaskForm(true); }}>＋ New task</button>
          </div>

          {error && <div className="alert error-alert" role="alert">{error}</div>}
          {notice && <div className="alert success-alert" role="status">{notice}</div>}

          <section className="stats-grid" aria-label="Task overview">
            <article className="stat-card"><div className="stat-label">Total tasks<span className="stat-icon">▤</span></div><strong>{tasks.length}</strong><p>Across your workspace</p></article>
            <article className="stat-card"><div className="stat-label">In progress<span className="stat-icon stat-icon-amber">◷</span></div><strong>{inProgressCount}</strong><p>Work currently underway</p></article>
            <article className="stat-card"><div className="stat-label">Completed<span className="stat-icon stat-icon-green">✓</span></div><strong>{completedCount}</strong><p>{tasks.length ? `${Math.round((completedCount / tasks.length) * 100)}% of all tasks` : "Ready when you are"}</p></article>
            <article className="stat-card"><div className="stat-label">Overdue<span className="stat-icon stat-icon-red">!</span></div><strong>{overdueCount}</strong><p>Past due and not completed</p></article>
          </section>

          <section className="task-form" aria-label="Notifications and activity">
            <div className="section-heading"><span className="section-number">LIVE</span><div><h2>Activity feed</h2><p>Recent authorized workspace updates</p></div></div>
            {activities.length === 0 ? <p className="field-hint">No recent activity.</p> : activities.slice(0, 8).map((activity) => (
              <article className="task-card" key={activity._id}>
                <div className="task-info"><h3>{activity.message}</h3><p className="task-meta">{activity.type} · {new Date(activity.createdAt).toLocaleString()}</p></div>
              </article>
            ))}
          </section>

          {showTaskForm && <form id="task-form" className="task-form" onSubmit={submitTask}>
            <div className="form-section">
              <div className="section-heading"><span className="section-number">01</span><div><h2>{editingId ? "Update task" : "Create a task"}</h2><p>Add the details your team needs.</p></div></div>
              <div className="field">
                <label htmlFor="title">Task title <span className="required">*</span></label>
                <input id="title" name="title" value={form.title} onChange={setField} required minLength="3" maxLength="120" placeholder="e.g. Finalize homepage wireframes" />
              </div>
              <div className="field">
                <label htmlFor="description">Description <span className="optional">Optional</span></label>
                <textarea id="description" name="description" rows="4" value={form.description} onChange={setField} maxLength="2000" placeholder="Add context, links, or details your teammate might need..." />
                <div className="field-hint">A clear description helps everyone stay on the same page.</div>
                <button className="cancel-button" type="button" onClick={summarizeTask} disabled={summaryLoading}>
                  {summaryLoading ? "Generating summary…" : "Generate AI summary"}
                </button>
                {summary && <div className="alert success-alert"><strong>AI summary:</strong> {summary}</div>}
              </div>
            </div>

            <div className="form-section assignment-section">
              <div className="section-heading"><span className="section-number">02</span><div><h2>Planning &amp; assignment</h2><p>Set an owner, timeline, and priority.</p></div></div>
              <div className="field-grid">
                <div className="field"><label htmlFor="assignee">Assigned to <span className="optional">Optional</span></label><input id="assignee" name="assignee" value={form.assignee} onChange={setField} maxLength="80" placeholder="Teammate name" /></div>
                <div className="field"><label htmlFor="priority">Priority</label><div className="select-wrap"><select id="priority" name="priority" value={form.priority} onChange={setField}><option>Low</option><option>Medium</option><option>High</option></select></div></div>
                <div className="field"><label htmlFor="dueDate">Due date <span className="required">*</span></label><input id="dueDate" name="dueDate" type="date" value={form.dueDate} onChange={setField} required /></div>
                <div className="field"><label htmlFor="status">Status</label><div className="select-wrap"><select id="status" name="status" value={form.status} onChange={setField}><option>Pending</option><option>In Progress</option><option>In Review</option><option>Completed</option></select></div></div>
              </div>
              <div className="field image-field">
                <label htmlFor="task-image">Image attachment <span className="optional">Optional · up to 5 MB</span></label>
                <input id="task-image" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={selectImage} />
                {imagePreview && <div className="image-preview-wrap"><img className="image-preview" src={imagePreview} alt="Task attachment preview" /><button className="remove-image" type="button" onClick={() => { setImage(null); setImagePreview(""); setImageRemoved(true); }}>Remove image</button></div>}
              </div>
            </div>

            <div className="form-footer"><p><span className="required">*</span> Required fields</p><div className="form-buttons">
              <button className="cancel-button" type="button" onClick={resetForm}>Cancel</button>
              <button className="submit-button" type="submit" disabled={loading}>{loading ? "Saving…" : editingId ? "Save changes" : "＋ Create task"}</button>
            </div></div>
          </form>}

          <section className="tasks-section" id="task-list">
            <div className="tasks-section-heading"><div><p className="eyebrow">YOUR WORK</p><h2>Task list <span>{visibleTasks.length}</span></h2></div>
              <div className="task-filters">
                <label className="search-field"><span aria-hidden="true">⌕</span><input aria-label="Search tasks" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tasks..." /></label>
                <div className="select-wrap filter-select"><select aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option>All tasks</option><option>Pending</option><option>In Progress</option><option>Completed</option></select></div>
              </div>
            </div>
            {loading && tasks.length === 0 && <div className="state-message">Loading tasks…</div>}
            {!loading && tasks.length === 0 && <div className="empty-state"><span className="empty-state-icon">▤</span><strong>No tasks yet</strong><p>Create your first task to start organizing your work.</p><button className="submit-button" type="button" onClick={() => setShowTaskForm(true)}>＋ Create your first task</button></div>}
            {tasks.length > 0 && visibleTasks.length === 0 && <div className="state-message">No tasks match your search or filter.</div>}
            <div className="task-list">
              {visibleTasks.map((task) => (
                <article className="task-card" key={task._id}>
                  {task.image?.url && <img className="task-thumbnail" src={task.image.url} alt="" />}
                  <div className="task-info"><div className="task-title-row"><h3>{task.title}</h3><span className={`task-status status-${task.status.toLowerCase().replace(" ", "-")}`}>{task.status}</span></div>
                    {task.description && <p className="task-description">{task.description}</p>}
                    <p className="task-meta"><span className="task-assignee">{task.assignee || "Unassigned"}</span><span>Due {new Date(`${task.dueDate.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span><span className={`priority-${task.priority.toLowerCase()}`}>{task.priority} priority</span></p>
                  </div>
                  <div className="task-actions"><button type="button" onClick={() => editTask(task)}>Edit</button><button type="button" className="delete-action" onClick={() => deleteTask(task)}>Delete</button></div>
                </article>
              ))}
            </div>
          </section>
          <footer className="main-footer"><span>© 2026 PulseWorks</span><span>Made for teams that do great work <b>✳</b></span></footer>
        </div>
      </section>
    </main>
  );
}

function LandingPage() {
  return (
    <main className="auth-page">
      <section className="auth-card">
        <a className="brand auth-brand" href="/" aria-label="PulseWorks home"><span className="brand-mark">P</span><span>pulseworks</span></a>
        <p className="eyebrow">AI-POWERED TEAMWORK</p>
        <h1>Plan clearly. Move faster.</h1>
        <p className="auth-subtitle">PulseWorks brings users, teams, projects, tasks, and real-time activity into one secure workspace.</p>
        <div className="form-buttons">
          <Link className="submit-button" to="/login">Sign in</Link>
          <Link className="cancel-button" to="/register">Create account</Link>
        </div>
      </section>
    </main>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<PulseWorksApp />} />
        <Route path="/register" element={<PulseWorksApp />} />
        <Route path="/dashboard" element={<PulseWorksApp />} />
        <Route path="/tasks" element={<PulseWorksApp />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
