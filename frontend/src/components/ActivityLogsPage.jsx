import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { apiClient, formatDateTime, getErrorMessage } from "../utils/api.js";

const KNOWN_ACTIONS = [
  "LOGIN_SUCCESS",
  "LOGIN_FAILED",
  "REGISTER_SUCCESS",
  "LOGOUT",
  "UNAUTHORIZED_ACCESS",
  "TASK_CREATED",
  "TASK_ASSIGNED",
  "TASK_REASSIGNED",
  "TASK_STATUS_CHANGED",
  "TASK_COMPLETED",
  "TASK_UPDATED",
  "TASK_DELETED",
  "TASK_COMMENTED",
  "EMPLOYEE_CREATED",
  "EMPLOYEE_UPDATED",
  "EMPLOYEE_DEACTIVATED",
  "EMPLOYEE_ACTIVATED",
  "EMPLOYEE_DELETED",
  "TEAM_CREATED",
  "TEAM_UPDATED",
  "TEAM_DELETED",
  "PROJECT_CREATED",
  "PROJECT_UPDATED",
  "PROJECT_DELETED",
  "AI_SUMMARY_GENERATED",
];

function formatActionLabel(action) {
  return String(action || "").replaceAll("_", " ");
}

function LogDetailDialog({ log, onClose }) {
  const dialogRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (log && !dialog.open) {
      dialog.showModal();
    } else if (!log && dialog.open) {
      dialog.close();
    }

    if (!log || "closedBy" in HTMLDialogElement.prototype) return undefined;

    const isOutside = (event) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left
        || event.clientX > rect.right
        || event.clientY < rect.top
        || event.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const onDown = (event) => { pressedOutside = isOutside(event); };
    const onUp = (event) => {
      if (pressedOutside && isOutside(event)) dialog.close();
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, [log]);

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
      {log && (
        <div className="dialog-body">
          <div className="dialog-header">
            <div>
              <span className="eyebrow">AUDIT RECORD</span>
              <h1 id={titleId}>{formatActionLabel(log.action)}</h1>
              <p className="mono-sub">{log.logId}</p>
            </div>
            <form method="dialog">
              <button className="btn btn-outline btn-sm" type="submit" value="close" autoFocus>Close</button>
            </form>
          </div>

          <div className="log-badges-row">
            <span className={`log-level-badge level-${log.level}`}>{log.level.toUpperCase()}</span>
            <span className={`role-pill role-${String(log.userRole || "anonymous").toLowerCase()}`}>{log.userRole}</span>
            <span className="log-action-pill">{log.action}</span>
          </div>

          <div className="log-detail-grid">
            <div><span>Timestamp (Local)</span><strong>{formatDateTime(log.timestamp)}</strong></div>
            <div><span>Timestamp (UTC ISO)</span><strong>{log.timestamp ? new Date(log.timestamp).toISOString() : "—"}</strong></div>
            <div><span>User Name</span><strong>{log.userName || "—"}</strong></div>
            <div><span>User Email</span><strong>{log.userEmail || "—"}</strong></div>
            <div><span>User ID</span><strong className="mono-text">{log.userId || "—"}</strong></div>
            <div><span>Related Task</span><strong>{log.taskTitle ? `${log.taskTitle}${log.taskId ? ` (${log.taskId})` : ""}` : log.taskId || "—"}</strong></div>
            <div><span>Request</span><strong className="mono-text">{log.method || log.endpoint ? `${log.method || ""} ${log.endpoint || ""}`.trim() : "—"}</strong></div>
            <div><span>IP Address</span><strong className="mono-text">{log.ipAddress || "—"}</strong></div>
          </div>

          <div className="log-detail-block">
            <span>Description</span>
            <p>{log.description}</p>
          </div>

          <div className="log-detail-block">
            <span>Sanitized Metadata</span>
            <pre className="log-metadata-pre">
              {JSON.stringify(log.metadata && Object.keys(log.metadata).length ? log.metadata : {}, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </dialog>
  );
}

export function ActivityLogsPage({ latestLogEvent }) {
  const tableCaptionId = useId();
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [actionFilter, setActionFilter] = useState("all");
  const [levelFilter, setLevelFilter] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);

  const [logs, setLogs] = useState([]);
  const [availableActions, setAvailableActions] = useState(KNOWN_ACTIONS);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [summary, setSummary] = useState({ total: 0, info: 0, warn: 0, error: 0, debug: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedLog, setSelectedLog] = useState(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchLogs = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const params = { page, limit };
      if (search) params.search = search;
      if (roleFilter !== "all") params.role = roleFilter;
      if (actionFilter !== "all") params.action = actionFilter;
      if (levelFilter !== "all") params.level = levelFilter;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const { data } = await apiClient.get("/logs", { params });
      setLogs(data.logs || []);
      if (data.pagination) setPagination(data.pagination);
      if (data.summary) setSummary(data.summary);
      if (Array.isArray(data.filters?.actions) && data.filters.actions.length) {
        setAvailableActions(data.filters.actions);
      }
    } catch (err) {
      setError(getErrorMessage(err, "Could not load activity logs."));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page, limit, search, roleFilter, actionFilter, levelFilter, startDate, endDate]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  useEffect(() => {
    if (!latestLogEvent?.log) return;
    fetchLogs({ silent: true });
  }, [latestLogEvent, fetchLogs]);

  const resetFilters = () => {
    setSearchInput("");
    setSearch("");
    setRoleFilter("all");
    setActionFilter("all");
    setLevelFilter("all");
    setStartDate("");
    setEndDate("");
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    searchInput || roleFilter !== "all" || actionFilter !== "all" || levelFilter !== "all" || startDate || endDate,
  );
  const rangeStart = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const rangeEnd = Math.min(pagination.total, pagination.page * pagination.limit);

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <span className="eyebrow">SECURITY &amp; AUDIT TRAIL</span>
          <h1>Activity Logs</h1>
          <p>Immutable Winston &amp; MongoDB audit logs across authentication, tasks, and admin actions.</p>
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => fetchLogs()}>
          Refresh logs
        </button>
      </div>

      <section className="kpi-grid" aria-label="Log level totals">
        <article className="kpi-card">
          <div className="kpi-head"><span>MATCHING LOGS</span><i className="kpi-icon indigo">☷</i></div>
          <strong>{summary.total ?? 0}</strong>
          <small>Filtered audit entries</small>
        </article>
        <article className="kpi-card">
          <div className="kpi-head"><span>INFO EVENTS</span><i className="kpi-icon emerald">i</i></div>
          <strong>{summary.info ?? 0}</strong>
          <small>Standard operations</small>
        </article>
        <article className="kpi-card">
          <div className="kpi-head"><span>WARNINGS</span><i className="kpi-icon amber">!</i></div>
          <strong>{summary.warn ?? 0}</strong>
          <small>Failed logins &amp; blocks</small>
        </article>
        <article className="kpi-card">
          <div className="kpi-head"><span>ERRORS</span><i className="kpi-icon rose">×</i></div>
          <strong>{summary.error ?? 0}</strong>
          <small>Server &amp; API faults</small>
        </article>
      </section>

      <section className="surface-card" aria-label="Log filters">
        <div className="logs-filter-grid">
          <label className="form-field span-2">
            <span>Search user, email, action, or task</span>
            <input
              type="search"
              placeholder="e.g. alex@company.com, TASK_COMPLETED, UNAUTHORIZED..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </label>

          <label className="form-field">
            <span>Role</span>
            <select value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}>
              <option value="all">All roles</option>
              <option value="Admin">Admin</option>
              <option value="Manager">Manager</option>
              <option value="Employee">Employee</option>
              <option value="Anonymous">Anonymous</option>
            </select>
          </label>

          <label className="form-field">
            <span>Action type</span>
            <select value={actionFilter} onChange={(e) => { setActionFilter(e.target.value); setPage(1); }}>
              <option value="all">All actions</option>
              {availableActions.map((act) => (
                <option key={act} value={act}>{formatActionLabel(act)}</option>
              ))}
            </select>
          </label>

          <label className="form-field">
            <span>Log level</span>
            <select value={levelFilter} onChange={(e) => { setLevelFilter(e.target.value); setPage(1); }}>
              <option value="all">All levels</option>
              <option value="info">Info</option>
              <option value="warn">Warn</option>
              <option value="error">Error</option>
              <option value="debug">Debug</option>
            </select>
          </label>

          <label className="form-field">
            <span>From date</span>
            <input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setPage(1); }} />
          </label>

          <label className="form-field">
            <span>To date</span>
            <input type="date" value={endDate} onChange={(e) => { setEndDate(e.target.value); setPage(1); }} />
          </label>
        </div>

        <div className="logs-filter-foot">
          <span className="filter-summary">Showing {rangeStart}–{rangeEnd} of {pagination.total} entries</span>
          {hasActiveFilters && (
            <button type="button" className="btn btn-outline btn-xs" onClick={resetFilters}>Clear filters</button>
          )}
        </div>
      </section>

      {error && <div className="alert alert-error" role="alert">{error}</div>}

      <section className="surface-card table-surface">
        {loading ? (
          <p className="muted-empty" style={{ padding: "28px" }}>Loading activity logs…</p>
        ) : logs.length === 0 ? (
          <div className="empty-box" style={{ margin: "20px" }}>
            <strong>No activity logs match these filters</strong>
            <p>Try widening the date range or clearing your search filters.</p>
          </div>
        ) : (
          <>
            <div className="logs-table-wrapper" tabIndex={0} role="region" aria-labelledby={tableCaptionId}>
              <table className="logs-table">
                <caption id={tableCaptionId} className="sr-only">Admin audit trail of application activities</caption>
                <thead>
                  <tr>
                    <th scope="col">Timestamp</th>
                    <th scope="col">User</th>
                    <th scope="col">Role</th>
                    <th scope="col">Action</th>
                    <th scope="col">Description</th>
                    <th scope="col">Related Task</th>
                    <th scope="col">Level</th>
                    <th scope="col">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((entry) => (
                    <tr key={entry._id}>
                      <th scope="row" className="log-time-cell">{formatDateTime(entry.timestamp)}</th>
                      <td className="log-user-cell">
                        <strong>{entry.userName || (entry.userEmail ? entry.userEmail.split("@")[0] : "System / Guest")}</strong>
                        <span>{entry.userEmail || "No email"}</span>
                      </td>
                      <td>
                        <span className={`role-pill role-${String(entry.userRole || "anonymous").toLowerCase()}`}>
                          {entry.userRole}
                        </span>
                      </td>
                      <td><span className="log-action-pill">{entry.action}</span></td>
                      <td className="log-desc-cell" title={entry.description}>{entry.description}</td>
                      <td className="log-task-cell">
                        {entry.taskTitle ? entry.taskTitle : entry.taskId ? <span className="mono-text">{entry.taskId}</span> : <span className="muted-dash">—</span>}
                      </td>
                      <td><span className={`log-level-badge level-${entry.level}`}>{entry.level.toUpperCase()}</span></td>
                      <td>
                        <button type="button" className="btn btn-outline btn-xs" onClick={() => setSelectedLog(entry)}>
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="logs-pagination">
              <label className="logs-page-size">
                <span>Rows</span>
                <select value={limit} onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }}>
                  <option value={10}>10</option>
                  <option value={15}>15</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </label>

              <div className="logs-page-controls">
                <button
                  type="button"
                  className="btn btn-outline btn-xs"
                  disabled={!pagination.hasPrevPage}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  ← Previous
                </button>
                <span>Page {pagination.page} of {pagination.totalPages}</span>
                <button
                  type="button"
                  className="btn btn-outline btn-xs"
                  disabled={!pagination.hasNextPage}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next →
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      <LogDetailDialog log={selectedLog} onClose={() => setSelectedLog(null)} />
    </div>
  );
}
