import React, { useEffect, useRef, useState } from "react";

const priorities = ["Low", "Medium", "High"];
const statuses = ["Pending", "In Progress", "Completed"];
const navigationItems = [
  { id: "dashboard", label: "Dashboard", icon: "⌂" },
  { id: "overview", label: "Overview", icon: "◫" },
  { id: "tasks", label: "Tasks", icon: "▤" },
  { id: "projects", label: "Projects", icon: "▧" },
  { id: "team", label: "Team", icon: "♙" },
];

function getRoute() {
  return window.location.hash.slice(1) || "home";
}

async function readResponse(response) {
  const body = await response.text();
  let result = {};
  if (body) {
    try {
      result = JSON.parse(body);
    } catch {
      if (!response.ok) {
        throw new Error(`The API returned an unexpected response (HTTP ${response.status}). Check that the API server is running, then try again.`);
      }
      throw new Error("The API returned an invalid response. Please try again.");
    }
  }
  if (!response.ok) {
    throw new Error(result.message || `The request could not be completed (HTTP ${response.status}).`);
  }
  return result;
}

function Brand({ light = false }) {
  return null;
}

function LandingPage() {
  return (
    <main className="landing-page">
      <header className="landing-header">
        <Brand />
        <nav className="landing-nav" aria-label="Main navigation">
          <a href="#features">Why PulseWorks</a>
          <a href="#login">Log in</a>
          <a className="button button-dark button-small" href="#register">Get started <span aria-hidden="true">↗</span></a>
        </nav>
      </header>

      <section className="landing-hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot" /> A calmer way to get work done</div>
          <h1>Make good work<br />feel <span>effortless.</span></h1>
          <p>Bring your tasks, people, and progress into one clear workspace. Less chasing. More making.</p>
          <div className="hero-actions">
            <a className="button button-dark" href="#register">Create your workspace <span aria-hidden="true">→</span></a>
            <a className="text-link" href="#login">I already have an account <span aria-hidden="true">↗</span></a>
          </div>
          <div className="hero-proof"><span className="proof-avatars"><i>A</i><i>M</i><i>J</i></span><span>Made for teams that do great work.</span></div>
        </div>

        <div className="hero-art" aria-label="Task workspace preview">
          <div className="art-glow" />
          <div className="art-card art-back-card">
            <span className="art-kicker">THIS WEEK</span>
            <div className="art-mini-row"><span className="mini-check">✓</span><span>Share the first draft</span><b>Done</b></div>
            <div className="art-mini-row"><span className="mini-check">✓</span><span>Review team feedback</span><b>Done</b></div>
            <div className="art-progress"><span /></div>
            <div className="art-progress-label"><span>Weekly progress</span><strong>68%</strong></div>
          </div>
          <div className="art-card art-main-card">
            <div className="art-window-bar"><i /><i /><i /><span>pulseworks / my tasks</span></div>
            <div className="art-main-content">
              <div className="art-greeting"><div><span>MONDAY, OCTOBER 21</span><strong>Good morning, Alex <em>✳</em></strong></div><b className="art-user">A</b></div>
              <div className="art-summary"><div><span>YOUR TASKS</span><strong>08</strong></div><div><span>COMPLETED</span><strong>05</strong></div><div><span>IN PROGRESS</span><strong>03</strong></div></div>
              <div className="art-task-heading"><strong>Up next</strong><span>View all <b>→</b></span></div>
              <div className="art-task"><span className="art-task-icon">✳</span><div><strong>Polish the launch page</strong><span>Today · Product design</span></div><i className="priority-dot" /></div>
              <div className="art-task"><span className="art-task-icon art-icon-peach">⌘</span><div><strong>Send campaign review</strong><span>Tomorrow · Marketing</span></div><i className="priority-dot priority-low" /></div>
              <div className="art-task"><span className="art-task-icon art-icon-blue">↗</span><div><strong>Prep sprint handoff</strong><span>Thu, Oct 24 · Product</span></div><i className="priority-dot priority-medium" /></div>
            </div>
          </div>
          <div className="floating-note"><span>✦</span><div><strong>One less thing to chase</strong><small>Everything in its right place.</small></div></div>
          <div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" />
        </div>
      </section>

      <section className="landing-trust" id="features">
        <p>LESS NOISE. MORE MOMENTUM.</p>
        <div className="trust-items"><span><b>01</b> Know what matters</span><span><b>02</b> Keep everyone in sync</span><span><b>03</b> Celebrate the finish</span></div>
      </section>

      <section className="landing-bottom">
        <div><span className="eyebrow">YOUR NEXT GOOD WORKDAY</span><h2>Start with a little more clarity.</h2></div>
        <a className="button button-dark" href="#register">Get started for free <span aria-hidden="true">→</span></a>
      </section>
      <footer className="landing-footer"><Brand /><span>© 2025 PulseWorks. A little more focus, every day.</span></footer>
    </main>
  );
}

function AuthPage({ mode, onAuthenticated }) {
  const isRegister = mode === "register";
  const [values, setValues] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      const response = await fetch(`/api/auth/${isRegister ? "register" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(values),
      });
      const result = await readResponse(response);
      onAuthenticated(result.user);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to connect. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-story">
        <Brand light />
        <div className="auth-story-copy">
          <span className="eyebrow eyebrow-light">{isRegister ? "START SOMETHING GREAT" : "YOUR WORK, IN FLOW"}</span>
          <h1>{isRegister ? <>Make room<br />for <span>great work.</span></> : <>Welcome back<br />to <span>momentum.</span></>}</h1>
          <p>{isRegister ? "Create your space, align your team, and turn every next step into real progress." : "Your priorities, people, and progress are ready whenever you are."}</p>
          <div className="auth-preview" aria-hidden="true">
            <div className="auth-preview-head"><span>Today</span><b>68%</b></div>
            <div className="auth-preview-track"><span /></div>
            <div className="auth-preview-row"><i className="done">✓</i><span>Review launch plan</span><small>Done</small></div>
            <div className="auth-preview-row"><i>•</i><span>Prepare team brief</span><small>Today</small></div>
          </div>
          <div className="auth-quote"><span>“</span><p>Clear priorities changed how our whole team works together.</p><small>— A happier Monday, every week</small></div>
        </div>
        <span className="auth-story-footer">© 2025 PulseWorks</span>
        <div className="auth-decoration auth-decoration-one" /><div className="auth-decoration auth-decoration-two" />
      </section>
      <section className="auth-panel">
        <a className="auth-back" href="#home"><span aria-hidden="true">←</span> Back to home</a>
        <div className="auth-card">
          <div className="auth-mobile-brand"><Brand /></div>
          <div className="auth-card-badge">{isRegister ? "NEW WORKSPACE" : "MEMBER LOGIN"}<span>✦</span></div>
          <h2>{isRegister ? "Create your account" : "Good to see you."}</h2>
          <p className="auth-subtitle">{isRegister ? "Set up your account and get your team moving." : "Log in to pick up right where you left off."}</p>
          <form className="auth-form" onSubmit={handleSubmit}>
            {isRegister && (
              <label className="field">
                <span>Your name</span>
                <span className="auth-input-wrap"><i aria-hidden="true">Aa</i><input autoComplete="name" name="name" placeholder="Alex Morgan" minLength="2" maxLength="60" required value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} /></span>
              </label>
            )}
            <label className="field">
              <span>Email address</span>
              <span className="auth-input-wrap"><i aria-hidden="true">@</i><input autoComplete="email" name="email" type="email" placeholder="you@company.com" maxLength="254" required value={values.email} onChange={(event) => setValues({ ...values, email: event.target.value })} /></span>
            </label>
            <label className="field">
              <span>Password</span>
              <span className="auth-input-wrap">
                <i aria-hidden="true">••</i>
                <input autoComplete={isRegister ? "new-password" : "current-password"} name="password" type={showPassword ? "text" : "password"} placeholder={isRegister ? "At least 10 characters" : "Enter your password"} minLength={isRegister ? 10 : 1} maxLength="72" required value={values.password} onChange={(event) => setValues({ ...values, password: event.target.value })} />
                <button className="password-toggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? "Hide" : "Show"}</button>
              </span>
              {isRegister && <small className="input-hint">Use 10+ characters with uppercase, lowercase, and a number.</small>}
            </label>
            {error && <p className="form-alert" role="alert">{error}</p>}
            <button className="button button-dark auth-submit" type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Please wait..." : isRegister ? "Create account" : "Log in"} <span aria-hidden="true">→</span>
            </button>
          </form>
          <p className="auth-switch">
            {isRegister ? "Already have an account?" : "New to PulseWorks?"}{" "}
            <a href={isRegister ? "#login" : "#register"}>{isRegister ? "Log in" : "Create an account"}</a>
          </p>
          <p className="auth-terms">By continuing, you agree to keep your team’s work thoughtful and kind.</p>
        </div>
      </section>
    </main>
  );
}

function FieldError({ children }) {
  return children ? <span className="field-error" role="alert">{children}</span> : null;
}

function TaskForm({ task, users, usersLoading, onSaved }) {
  const formRef = useRef(null);
  const [idea, setIdea] = useState("");
  const [imageFile, setImageFile] = useState(null);
  const [imageInputKey, setImageInputKey] = useState(0);
  const [reportFile, setReportFile] = useState(null);
  const [reportInputKey, setReportInputKey] = useState(0);
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [error, setError] = useState("");
  const [aiError, setAiError] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState(task?.status || "Pending");
  const isCompleted = status === "Completed";
  const existingReport = Boolean(task?.report?.publicId || task?.report?.url);
  const selectedAssignees = users
    .filter((member) => selectedUserIds.includes(String(member.id)))
    .map(({ name, email }) => ({ name, email }));

  useEffect(() => {
    if (!task || !users.length) return;
    const assignedEmails = new Set((task.assignees || []).map((assignee) => assignee.email?.toLowerCase()).filter(Boolean));
    const assignedNames = new Set([
      task.assignee,
      ...(task.assignees || []).map((assignee) => assignee.name),
    ].filter(Boolean));
    setSelectedUserIds(users
      .filter((member) => assignedEmails.has(member.email.toLowerCase()) || assignedNames.has(member.name))
      .map((member) => String(member.id)));
  }, [task, users]);

  const handleGenerateDraft = async () => {
    setAiError("");
    setIsGenerating(true);
    try {
      const response = await fetch("/api/ai/draft-task", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idea }),
      });
      const result = await readResponse(response);
      const form = formRef.current;
      if (form) {
        form.elements.namedItem("title").value = result.draft.title;
        form.elements.namedItem("description").value = result.draft.description;
        form.elements.namedItem("priority").value = result.draft.priority;
      }
    } catch (requestError) {
      setAiError(requestError instanceof Error ? requestError.message : "The AI could not draft this task.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    const form = event.currentTarget;
    if (!selectedAssignees.length && !task?.assignee) {
      setError("Select at least one teammate for this task.");
      return;
    }
    if (imageFile && (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(imageFile.type) || imageFile.size > 5 * 1024 * 1024)) {
      setError("Choose a PNG, JPEG, WebP, or GIF image up to 5 MB.");
      return;
    }
    if (isCompleted && !reportFile && !existingReport) {
      setError("Attach a completion report before marking this task Completed.");
      return;
    }
    if (reportFile && (!["image/jpeg", "image/png", "application/pdf"].includes(reportFile.type) || reportFile.size > 5 * 1024 * 1024)) {
      setError("Choose a JPG, PNG, or PDF file up to 5 MB.");
      return;
    }

    const formData = new FormData(form);
    formData.set("assignees", JSON.stringify(selectedAssignees));
    if (!selectedAssignees.length && task?.assignee) formData.set("assignee", task.assignee);
    formData.delete("image");
    if (imageFile) formData.append("image", imageFile);
    formData.delete("report");
    if (reportFile) formData.append("report", reportFile);
    setIsSubmitting(true);
    try {
      const response = await fetch(task ? `/api/tasks/${task._id}` : "/api/tasks", {
        method: task ? "PUT" : "POST",
        credentials: "include",
        body: formData,
      });
      const result = await readResponse(response);
      onSaved(result.task);
      if (!task) {
        form.reset();
        setIdea("");
        setImageFile(null);
        setImageInputKey((key) => key + 1);
        setStatus("Pending");
        setSelectedUserIds([]);
        setReportFile(null);
        setAiError("");
        setReportInputKey((key) => key + 1);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The task could not be created.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form ref={formRef} className="task-form" onSubmit={handleSubmit}>
      <div className="ai-assist">
        <div className="ai-assist-copy"><span className="ai-assist-label">AI TASK STARTER</span><strong>Start with a rough idea. Get a clear task draft.</strong><p>AI fills in a title, description, and priority for you to review.</p></div>
        <label className="field ai-prompt" htmlFor="task-idea">
          <span>What needs to get done?</span>
          <textarea id="task-idea" rows="2" maxLength="1000" placeholder="e.g. Prepare a launch checklist for next month's product release" value={idea} onChange={(event) => setIdea(event.target.value)} />
        </label>
        <div className="ai-assist-actions">
          <span className="input-hint">AI drafts are suggestions. Review and edit before creating.</span>
          <button className="button button-quiet button-small" type="button" onClick={handleGenerateDraft} disabled={isGenerating || isSubmitting}>{isGenerating ? "Drafting..." : "Draft with AI"} <span aria-hidden="true">✳</span></button>
        </div>
        {aiError && <p className="form-alert ai-error" role="alert">{aiError}</p>}
      </div>
      <div className="form-section">
        <div className="section-heading"><span className="section-number">01</span><div><h2>Task details</h2><p>Give the work a clear name and context.</p></div></div>
        <div className="field">
          <label htmlFor="title">Task title <span className="required">*</span></label>
          <input id="title" name="title" type="text" placeholder="e.g. Finalize homepage wireframes" minLength="3" maxLength="120" required defaultValue={task?.title || ""} />
        </div>
        <div className="field">
          <label htmlFor="description">Description <span className="optional">Optional</span></label>
          <textarea id="description" name="description" rows="4" maxLength="2000" placeholder="Add context, links, or details your teammate might need..." defaultValue={task?.description || ""} />
          <div className="field-hint">A clear description helps everyone stay on the same page.</div>
        </div>
        <div className="field task-image-field">
          <label htmlFor="task-image">Task image <span className="optional">Optional</span></label>
          <input key={imageInputKey} id="task-image" name="image" type="file" accept=".jpg,.jpeg,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif" aria-describedby="task-image-hint" onChange={(event) => setImageFile(event.target.files?.[0] || null)} />
          <div className="field-hint" id="task-image-hint">{imageFile ? `Selected: ${imageFile.name}` : task?.image?.url ? <>Current image is saved. <a className="report-link" href={task.image.url} target="_blank" rel="noreferrer">View image ↗</a> · Choose a new image to replace it.</> : "PNG, JPEG, WebP, or GIF. Maximum file size: 5 MB."}</div>
          {task?.image?.url && !imageFile && <a className="task-image-preview" href={task.image.url} target="_blank" rel="noreferrer"><img src={task.image.url} alt="Current task attachment" /></a>}
        </div>
      </div>
      <div className="form-section assignment-section">
        <div className="section-heading"><span className="section-number">02</span><div><h2>Planning &amp; assignment</h2><p>Set an owner and a timeline.</p></div></div>
        <div className="field-grid">
          <div className="field">
            <div className="task-assignee-heading"><label>Assigned teammates <span className="required">*</span></label><span>{selectedAssignees.length} selected</span></div>
            <input type="hidden" name="assignees" value={JSON.stringify(selectedAssignees)} />
            {usersLoading ? <div className="task-assignee-empty">Loading teammates...</div> : users.length ? (
              <div className="task-assignee-options">
                {users.map((member) => {
                  const userId = String(member.id);
                  const isSelected = selectedUserIds.includes(userId);
                  return <label className={`task-assignee-option${isSelected ? " selected" : ""}`} key={userId}><input type="checkbox" checked={isSelected} disabled={!isSelected && selectedUserIds.length >= 20} onChange={() => setSelectedUserIds((current) => isSelected ? current.filter((id) => id !== userId) : current.length < 20 ? [...current, userId] : current)} /><span className="project-member-avatar">{member.name.slice(0, 1).toUpperCase()}</span><span className="task-assignee-details"><strong>{member.name}</strong><small>{member.email}</small></span><span className="project-user-check" aria-hidden="true">✓</span></label>;
                })}
              </div>
            ) : <div className="task-assignee-empty">No team members are available to assign.</div>}
            <div className="field-hint">Choose one or more teammates for this task.</div>
          </div>
          <div className="field">
            <label htmlFor="priority">Priority <span className="required">*</span></label>
            <div className="select-wrap"><select id="priority" name="priority" required defaultValue={task?.priority || ""}><option value="" disabled>Select priority</option>{priorities.map((priority) => <option key={priority}>{priority}</option>)}</select></div>
          </div>
          <div className="field">
            <label htmlFor="dueDate">Due date <span className="required">*</span></label>
            <input id="dueDate" name="dueDate" type="date" required defaultValue={task?.dueDate ? new Date(task.dueDate).toISOString().slice(0, 10) : ""} />
          </div>
          <div className="field">
            <label htmlFor="status">Status <span className="required">*</span></label>
            <div className="select-wrap"><select id="status" name="status" value={status} onChange={(event) => setStatus(event.target.value)} required>{statuses.map((item) => <option key={item}>{item}</option>)}</select></div>
          </div>
        </div>
      </div>
      <div className="form-section report-section">
        <div className="section-heading"><span className="section-number">03</span><div><h2>Completion report</h2><p>Attach evidence for completed work.</p></div></div>
        <div className="field">
          <label htmlFor="report">Report file {isCompleted ? <span className="required">*</span> : <span className="optional">Required when status is Completed</span>}</label>
          <input key={reportInputKey} id="report" type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" aria-describedby="report-hint" onChange={(event) => setReportFile(event.target.files?.[0] || null)} />
          <div className="field-hint" id="report-hint">{existingReport ? <>A report is already attached. {task.report.url && <><a className="report-link" href={task.report.url} target="_blank" rel="noreferrer">View report ↗</a> · </>}</> : null}JPG, PNG, or PDF. Maximum file size: 5 MB.</div>
        </div>
      </div>
      <div className="form-footer">
        <span><span className="required">*</span> Required fields</span>
        <div className="form-buttons">{!task && <button className="button button-quiet" type="reset" onClick={() => { setStatus("Pending"); setIdea(""); setImageFile(null); setImageInputKey((key) => key + 1); setReportFile(null); setError(""); setAiError(""); setReportInputKey((key) => key + 1); }}>Clear form</button>}<button className="button button-dark" type="submit" disabled={isSubmitting}>{isSubmitting ? "Saving..." : task ? "Save changes" : "Create task"} <span aria-hidden="true">→</span></button></div>
        {error && <p className="submit-message form-alert" role="alert">{error}</p>}
      </div>
    </form>
  );
}

function TaskList({ tasks, isLoading, onEdit, onDelete, interactive = false }) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const visibleTasks = tasks.filter((task) => {
    const assignedNames = task.assignees?.length ? task.assignees.map((assignee) => `${assignee.name} ${assignee.email || ""}`).join(" ") : task.assignee || "";
    const matchesQuery = `${task.title} ${task.description || ""} ${assignedNames}`.toLowerCase().includes(query.trim().toLowerCase());
    return matchesQuery && (statusFilter === "All" || task.status === statusFilter);
  });

  if (isLoading) return <div className="task-list-empty">Loading your tasks...</div>;
  if (!tasks.length) {
    return <div className="task-list-empty"><span className="empty-icon">✳</span><strong>A fresh start.</strong><p>Your tasks will show up here once you create one.</p></div>;
  }
  return (
    <>
      {interactive && <div className="task-filters"><label className="task-search"><span className="sr-only">Search tasks</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tasks or teammates..." /></label><label className="task-status-filter"><span className="sr-only">Filter by status</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option>All</option>{statuses.map((status) => <option key={status}>{status}</option>)}</select></label><span className="filter-count">{visibleTasks.length} of {tasks.length}</span></div>}
      {visibleTasks.length ? <div className="task-list">
        {visibleTasks.map((task) => (
          <article className="task-list-item" key={task._id}>
            <span className={`task-status-mark status-${task.status?.toLowerCase().replaceAll(" ", "-")}`} aria-hidden="true">{task.status === "Completed" ? "✓" : "·"}</span>
            <div className="task-list-copy"><strong>{task.title}</strong><span>{task.assignees?.length ? task.assignees.map((assignee) => assignee.name).join(", ") : task.assignee || "Unassigned"}</span>{Boolean(task.assignees?.some((assignee) => assignee.email)) && <small className="task-assignee-emails">{task.assignees.map((assignee) => assignee.email).filter(Boolean).join(", ")}</small>}<span>Due {new Date(task.dueDate).toLocaleDateString(undefined, { timeZone: "UTC" })}</span></div>
            <span className={`priority-tag priority-${task.priority?.toLowerCase()}`}>{task.priority}</span>
            <span className="task-status-label">{task.status}</span>
            {task.image?.url && <a className="task-image-link" href={task.image.url} target="_blank" rel="noreferrer">Image ↗</a>}
            {task.report?.url && <a className="report-link" href={task.report.url} target="_blank" rel="noreferrer">Report ↗</a>}
            {interactive && <div className="task-actions"><button type="button" onClick={() => onEdit(task)} aria-label={`Edit ${task.title}`}>Edit</button><button type="button" onClick={() => onDelete(task)} aria-label={`Delete ${task.title}`}>Delete</button></div>}
          </article>
        ))}
      </div> : <div className="task-list-empty"><strong>No matching tasks.</strong><p>Try a different search or status filter.</p></div>}
    </>
  );
}

function ProjectForm({ users, usersLoading, onCreated, onCancel }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [manualTeammates, setManualTeammates] = useState([]);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const updateTeammate = (index, key, value) => {
    setManualTeammates((current) => current.map((teammate, teammateIndex) => teammateIndex === index
      ? { ...teammate, [key]: value }
      : teammate));
  };

  const toggleTeammate = (userId) => {
    setSelectedUserIds((current) => current.includes(userId)
      ? current.filter((id) => id !== userId)
      : current.length + manualTeammates.length < 20 ? [...current, userId] : current);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    const selectedTeammates = users
      .filter((member) => selectedUserIds.includes(String(member.id)))
      .map(({ name: teammateName, email }) => ({ name: teammateName, email }));
    const projectTeammates = [...selectedTeammates, ...manualTeammates.map(({ name: teammateName, email }) => ({
      name: teammateName.trim(),
      email: email.trim().toLowerCase(),
    }))];
    if (!projectTeammates.length) {
      setError("Select at least one teammate or add a contact by email.");
      return;
    }
    if (projectTeammates.length > 20) {
      setError("A project can have up to 20 teammates.");
      return;
    }
    const teammateEmails = projectTeammates.map((teammate) => teammate.email.toLowerCase());
    if (new Set(teammateEmails).size !== teammateEmails.length) {
      setError("Each teammate must have a unique email address.");
      return;
    }
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description, teammates: projectTeammates }),
      });
      const result = await readResponse(response);
      onCreated(result.project);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The project could not be created.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form className="project-form workspace-card" onSubmit={handleSubmit}>
      <div className="project-form-heading"><div><span className="eyebrow">PROJECT DETAILS</span><h2>Start a new project</h2><p>Add the people who will work on it. Their contact details will appear with the project.</p></div><button className="project-cancel" type="button" onClick={onCancel}>Cancel</button></div>
      <div className="project-fields">
        <label className="field"><span>Project name <b className="required">*</b></span><input name="name" minLength="3" maxLength="120" placeholder="e.g. Website refresh" required value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label className="field"><span>Description <small className="optional">Optional</small></span><textarea name="description" rows="3" maxLength="1000" placeholder="What are you building together?" value={description} onChange={(event) => setDescription(event.target.value)} /></label>
      </div>
      <div className="project-teammates-heading"><div><h3>Select teammates <b className="required">*</b></h3><p>Select multiple registered teammates for this project.</p></div><span className="selected-count">{selectedUserIds.length} selected</span></div>
      {usersLoading ? <div className="project-picker-message">Loading team members...</div> : users.length ? (
        <div className="project-user-picker">
          {users.map((member) => {
            const userId = String(member.id);
            return (
              <label className={`project-user-option${selectedUserIds.includes(userId) ? " selected" : ""}`} key={userId}>
                <input type="checkbox" checked={selectedUserIds.includes(userId)} onChange={() => toggleTeammate(userId)} disabled={!selectedUserIds.includes(userId) && selectedUserIds.length + manualTeammates.length >= 20} />
                <span className="project-member-avatar">{member.name.slice(0, 1).toUpperCase()}</span>
                <span className="project-user-details"><strong>{member.name}</strong><small>{member.email}</small></span>
                <span className="project-user-check" aria-hidden="true">✓</span>
              </label>
            );
          })}
        </div>
      ) : <div className="project-picker-message">No registered teammates found. Add their contact details below.</div>}
      <div className="project-teammates-heading manual-teammates-heading"><div><h3>Other contacts <small className="optional">Optional</small></h3><p>Add people who are not registered in this workspace.</p></div><button className="button button-quiet button-small" type="button" disabled={selectedUserIds.length + manualTeammates.length >= 20} onClick={() => setManualTeammates((current) => [...current, { name: "", email: "" }])}>＋ Add contact</button></div>
      <div className="project-teammates">
        {manualTeammates.map((teammate, index) => (
          <div className="project-teammate-row" key={`teammate-${index}`}>
            <label className="field"><span>Name</span><input autoComplete="name" minLength="2" maxLength="60" placeholder="Teammate name" required value={teammate.name} onChange={(event) => updateTeammate(index, "name", event.target.value)} /></label>
            <label className="field"><span>Email</span><input autoComplete="email" type="email" maxLength="254" placeholder="name@company.com" required value={teammate.email} onChange={(event) => updateTeammate(index, "email", event.target.value)} /></label>
            <button className="remove-teammate" type="button" onClick={() => setManualTeammates((current) => current.filter((_, teammateIndex) => teammateIndex !== index))} aria-label={`Remove contact ${index + 1}`}>×</button>
          </div>
        ))}
      </div>
      {error && <p className="form-alert project-error" role="alert">{error}</p>}
      <div className="project-form-footer"><span>Project details are visible only in your workspace.</span><button className="button button-dark" type="submit" disabled={isSubmitting}>{isSubmitting ? "Creating..." : "Create project"} <span aria-hidden="true">→</span></button></div>
    </form>
  );
}

function ProjectsPage({ projects, projectsLoading, users, usersLoading, onCreated }) {
  const [isCreating, setIsCreating] = useState(false);

  return (
    <div className="workspace-page">
      <div className="page-heading projects-heading"><div><span className="eyebrow">THE BIGGER PICTURE</span><h1>Projects</h1><p>Bring people and project details together in one place.</p></div><button className="button button-dark" type="button" onClick={() => setIsCreating((current) => !current)}>{isCreating ? "Close form" : "＋ New project"}</button></div>
      {isCreating && <ProjectForm users={users} usersLoading={usersLoading} onCancel={() => setIsCreating(false)} onCreated={(project) => { onCreated(project); setIsCreating(false); }} />}
      {projectsLoading ? <div className="project-empty workspace-card">Loading your projects...</div> : projects.length ? (
        <div className="project-grid">
          {projects.map((project) => (
            <article className="project-card workspace-card" key={project._id}>
              <div className="project-card-top"><span className="project-icon" aria-hidden="true">▧</span><span className="project-member-count">{project.teammates.length} {project.teammates.length === 1 ? "teammate" : "teammates"}</span></div>
              <h2>{project.name}</h2>
              <p className="project-description">{project.description || "No description added yet."}</p>
              <div className="project-member-list"><h3>Project teammates</h3>{project.teammates.map((teammate) => <div className="project-member" key={teammate.email}><span className="project-member-avatar">{teammate.name.slice(0, 1).toUpperCase()}</span><div><strong>{teammate.name}</strong><a href={`mailto:${teammate.email}`}>{teammate.email}</a></div></div>)}</div>
            </article>
          ))}
        </div>
      ) : (
        <section className="project-empty workspace-card"><span className="empty-icon">▧</span><h2>Give your next idea a home.</h2><p>Create a project, add teammate contact details, and keep everyone connected to the work.</p><button className="button button-dark" type="button" onClick={() => setIsCreating(true)}>Create a project <span aria-hidden="true">→</span></button></section>
      )}
    </div>
  );
}

function WorkspacePage({ page, user, tasks, tasksLoading, users, usersLoading, projects, projectsLoading, onProjectCreated, editingTask, onSaved, onEdit, onCancelEdit, onDelete, onLogout }) {
  const pageTitle = navigationItems.find((item) => item.id === page)?.label || "Dashboard";
  const firstName = user.name.split(" ")[0];
  const completedTasks = tasks.filter((task) => task.status === "Completed").length;
  const activeTasks = tasks.filter((task) => task.status === "In Progress").length;
  const pendingTasks = tasks.filter((task) => task.status === "Pending").length;
  const completionRate = tasks.length ? Math.round((completedTasks / tasks.length) * 100) : 0;
  const today = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date());

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <Brand />
        <div className="workspace-label">WORKSPACE</div>
        <nav className="navigation" aria-label="Workspace navigation">
          {navigationItems.map((item) => <a key={item.id} href={`#${item.id}`} className={`nav-item${page === item.id ? " active" : ""}`} aria-current={page === item.id ? "page" : undefined}><span className="nav-icon">{item.icon}</span>{item.label}{item.id === "tasks" && tasks.length > 0 && <span className="nav-count">{tasks.length}</span>}</a>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-spark">✳</div><strong>Need a hand?</strong><p>One clear next step is a good place to start.</p><a href="#tasks">Go to your tasks <span aria-hidden="true">↗</span></a></div>
          <div className="profile"><div className="profile-avatar">{user.name.slice(0, 1).toUpperCase()}</div><div className="profile-details"><strong>{user.name}</strong><span>{user.email}</span></div><button className="logout-button" type="button" onClick={onLogout}>Log out</button></div>
        </div>
      </aside>
      <section className="main-panel">
        <header className="topbar"><div className="breadcrumbs"><span>Workspace</span><span className="crumb-chevron">/</span><strong>{pageTitle}</strong></div><div className="topbar-right"><span className="mini-avatar">{user.name.slice(0, 1).toUpperCase()}</span><button className="logout-top-button" type="button" onClick={onLogout}>Log out</button></div></header>
        <div className="content">
          {page === "tasks" ? (
            <>
              <div className="page-heading"><div><span className="eyebrow">YOUR TEAM, IN SYNC</span><h1>{editingTask ? "Update task" : "Create a new task"}</h1><p>Break down the work and give your team a clear next step.</p></div><div className="heading-decoration" aria-hidden="true"><span>✳</span></div></div>
              {editingTask && <div className="editing-banner">Editing <strong>{editingTask.title}</strong><button type="button" onClick={onCancelEdit}>Cancel</button></div>}
              <TaskForm key={editingTask?._id || "new-task"} task={editingTask} users={usersLoading ? [] : users} usersLoading={usersLoading} onSaved={onSaved} />
              <section className="task-list-section"><div className="list-heading"><div><span className="eyebrow">KEEP THE MOMENTUM</span><h2>Your tasks <span>{tasks.length}</span></h2></div><a href="#overview">View overview <span aria-hidden="true">→</span></a></div><TaskList tasks={tasks} isLoading={tasksLoading} onEdit={onEdit} onDelete={onDelete} interactive /></section>
            </>
          ) : page === "team" ? (
            <div className="workspace-page"><div className="page-heading"><div><span className="eyebrow">GOOD WORK IS A TEAM SPORT</span><h1>Your team</h1><p>People who keep the work moving.</p></div></div><section className="workspace-card"><h2>Team members <span className="member-count">{users.length}</span></h2>{usersLoading ? <div className="team-loading">Loading team members...</div> : users.length ? <div className="team-list">{users.map((member) => <div className="team-member" key={member.id}><span className="profile-avatar">{member.name.slice(0, 1).toUpperCase()}</span><div><strong>{member.name}</strong><span>{member.email}</span></div></div>)}</div> : <div className="team-loading">No team members found.</div>}</section></div>
          ) : page === "projects" ? (
            <ProjectsPage projects={projects} projectsLoading={projectsLoading} users={users} usersLoading={usersLoading} onCreated={onProjectCreated} />
          ) : (
            <div className="workspace-page">
              <div className="dashboard-hero">
                <div className="dashboard-hero-copy">
                  <span className="dashboard-date"><i />{today}</span>
                  <h1>{page === "dashboard" ? `Good ${new Date().getHours() < 12 ? "morning" : new Date().getHours() < 18 ? "afternoon" : "evening"}, ${firstName}.` : "Here’s the bigger picture."}</h1>
                  <p>{tasksLoading ? "Checking your workspace..." : completionRate >= 70 ? "You’re in a strong flow. Keep the momentum going." : "Your next clear priority is one step away."}</p>
                </div>
                <a className="dashboard-create" href="#tasks"><span>＋</span><b>New task</b></a>
              </div>

              <div className="dashboard-grid">
                <section className="progress-card">
                  <div className="progress-card-copy">
                    <span className="dashboard-kicker">WEEKLY MOMENTUM</span>
                    <h2>{completionRate}% complete</h2>
                    <p>{completedTasks ? `${completedTasks} task${completedTasks === 1 ? "" : "s"} finished. Nice work.` : "A fresh workspace, ready for progress."}</p>
                  </div>
                  <div className="progress-ring" style={{ "--progress": `${completionRate * 3.6}deg` }} aria-label={`${completionRate}% complete`}><div><strong>{completionRate}%</strong><span>done</span></div></div>
                  <div className="progress-breakdown">
                    <span><i className="breakdown-dot completed" />Completed <b>{completedTasks}</b></span>
                    <span><i className="breakdown-dot active" />In progress <b>{activeTasks}</b></span>
                    <span><i className="breakdown-dot pending" />Pending <b>{pendingTasks}</b></span>
                  </div>
                </section>

                <section className="focus-card">
                  <span className="dashboard-kicker">TODAY’S FOCUS</span>
                  <h2>{activeTasks || pendingTasks ? "Move the work forward" : "Create your next win"}</h2>
                  <p>{activeTasks ? `${activeTasks} active task${activeTasks === 1 ? " is" : "s are"} waiting for attention.` : "Turn an idea into a clear, assignable next step."}</p>
                  <a href="#tasks">Open workspace <span aria-hidden="true">↗</span></a>
                  <div className="focus-decoration" aria-hidden="true"><span>✦</span></div>
                </section>
              </div>

              <div className="dashboard-stats">
                <article><span className="stat-icon stat-icon-all">▤</span><div><span>TOTAL TASKS</span><strong>{tasksLoading ? "—" : tasks.length.toString().padStart(2, "0")}</strong></div><small>All work</small></article>
                <article><span className="stat-icon stat-icon-active">◷</span><div><span>IN PROGRESS</span><strong>{tasksLoading ? "—" : activeTasks.toString().padStart(2, "0")}</strong></div><small>Keep moving</small></article>
                <article><span className="stat-icon stat-icon-done">✓</span><div><span>COMPLETED</span><strong>{tasksLoading ? "—" : completedTasks.toString().padStart(2, "0")}</strong></div><small>Nice work</small></article>
              </div>

              <section className="task-list-section dashboard-recent">
                <div className="list-heading"><div><span className="eyebrow">RECENT ACTIVITY</span><h2>Your tasks <span>{tasks.length}</span></h2></div><a href="#tasks">View all <span aria-hidden="true">→</span></a></div>
                <TaskList tasks={tasks.slice(0, 5)} isLoading={tasksLoading} />
              </section>
            </div>
          )}
          <footer className="main-footer"><span>© 2025 PulseWorks</span><span>Made for teams that do great work <b>✳</b></span></footer>
        </div>
      </section>
    </main>
  );
}

function App() {
  const [route, setRoute] = useState(getRoute);
  const [user, setUser] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);
  const [editingTask, setEditingTask] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [usersLoading, setUsersLoading] = useState(false);
  const [appError, setAppError] = useState("");

  const loadTasks = async () => {
    setTasksLoading(true);
    try {
      const response = await fetch("/api/tasks", { credentials: "include" });
      const result = await readResponse(response);
      setTasks(result.tasks);
      setAppError("");
    } catch (error) {
      setAppError(error instanceof Error ? error.message : "Your tasks could not be loaded.");
    } finally {
      setTasksLoading(false);
    }
  };

  const loadUsers = async () => {
    setUsersLoading(true);
    try {
      const response = await fetch("/api/users", { credentials: "include" });
      const result = await readResponse(response);
      setUsers(result.users);
    } catch (error) {
      setAppError(error instanceof Error ? error.message : "Team members could not be loaded.");
    } finally {
      setUsersLoading(false);
    }
  };

  const loadProjects = async () => {
    setProjectsLoading(true);
    try {
      const response = await fetch("/api/projects", { credentials: "include" });
      const result = await readResponse(response);
      setProjects(result.projects);
    } catch (error) {
      setAppError(error instanceof Error ? error.message : "Your projects could not be loaded.");
    } finally {
      setProjectsLoading(false);
    }
  };

  useEffect(() => {
    const updateRoute = () => setRoute(getRoute());
    window.addEventListener("hashchange", updateRoute);
    return () => window.removeEventListener("hashchange", updateRoute);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { credentials: "include" })
      .then(async (response) => {
        if (response.status === 401) return null;
        return readResponse(response);
      })
      .then((result) => {
        if (!active) return;
        if (result?.user) setUser(result.user);
      })
      .catch(() => {
        if (active) setAppError("Can’t reach the server right now. Check that the backend is running and try again.");
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (user) {
      loadTasks();
      loadUsers();
      loadProjects();
    } else {
      setTasks([]);
      setProjects([]);
      setUsers([]);
      setEditingTask(null);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    if (!user && !["home", "features", "login", "register"].includes(route)) window.location.hash = "login";
    if (user && ["login", "register", "home"].includes(route)) window.location.hash = "dashboard";
  }, [authLoading, route, user]);

  const handleAuthenticated = (authenticatedUser) => {
    setUser(authenticatedUser);
    setAppError("");
    window.location.hash = "dashboard";
  };

  const handleSavedTask = (task) => {
    setTasks((current) => editingTask
      ? current.map((item) => item._id === task._id ? task : item)
      : [task, ...current]);
    setEditingTask(null);
    setAppError("");
  };

  const handleCreatedProject = (project) => {
    setProjects((current) => [project, ...current]);
    setAppError("");
  };

  const handleDeleteTask = async (task) => {
    if (!window.confirm(`Delete "${task.title}"? This cannot be undone.`)) return;
    try {
      const response = await fetch(`/api/tasks/${task._id}`, { method: "DELETE", credentials: "include" });
      if (!response.ok) await readResponse(response);
      setTasks((current) => current.filter((item) => item._id !== task._id));
      setAppError("");
    } catch (error) {
      setAppError(error instanceof Error ? error.message : "The task could not be deleted.");
    }
  };

  const handleLogout = async () => {
    setAppError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
      if (!response.ok) await readResponse(response);
      setUser(null);
      setTasks([]);
      setProjects([]);
      setUsers([]);
      setEditingTask(null);
      window.location.hash = "home";
    } catch (error) {
      setAppError(error instanceof Error ? error.message : "Could not log out. Please try again.");
    }
  };

  if (authLoading) return <main className="loading-screen"><Brand /><span className="loading-pulse" />Preparing your workspace...</main>;
  if (user) {
    const page = navigationItems.some((item) => item.id === route) ? route : "dashboard";
    return <><WorkspacePage page={page} user={user} tasks={tasks} tasksLoading={tasksLoading} users={users} usersLoading={usersLoading} projects={projects} projectsLoading={projectsLoading} onProjectCreated={handleCreatedProject} editingTask={editingTask} onSaved={handleSavedTask} onEdit={setEditingTask} onCancelEdit={() => setEditingTask(null)} onDelete={handleDeleteTask} onLogout={handleLogout} />{appError && <div className="toast-message" role="alert">{appError}</div>}</>;
  }
  if (route === "login" || route === "register") return <AuthPage key={route} mode={route} onAuthenticated={handleAuthenticated} />;
  return <><LandingPage />{appError && <div className="toast-message public-toast" role="alert">{appError}</div>}</>;
}

export default App;
