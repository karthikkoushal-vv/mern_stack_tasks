import React, { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { formatDateTime, getInitials } from "../utils/api.js";

const NAV_ITEMS = [
  { to: "/dashboard", label: "Overview", icon: "⌂", roles: ["Admin", "Manager", "Employee"] },
  { to: "/tasks", label: "Tasks", icon: "▤", roles: ["Admin", "Manager", "Employee"] },
  { to: "/projects", label: "Projects", icon: "▧", roles: ["Admin", "Manager", "Employee"] },
  { to: "/teams", label: "Teams", icon: "◈", roles: ["Admin", "Manager", "Employee"] },
  { to: "/users", label: "Team Members", icon: "♙", roles: ["Admin", "Manager"] },
  { to: "/logs", label: "Activity Logs", icon: "☷", roles: ["Admin"] },
];

export function WorkspaceShell({
  user,
  tasksCount,
  activities,
  socketConnected,
  onMarkRead,
  onOpenProfile,
  onSignOut,
  children,
}) {
  const location = useLocation();
  const [notifOpen, setNotifOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const currentNav = visibleNav.find((item) => location.pathname.startsWith(item.to)) || visibleNav[0];
  const unreadCount = activities.filter((a) => !(a.readBy || []).includes(user.id)).length;

  return (
    <div className="workspace-shell">
      <aside className="ws-sidebar">
        <div className="ws-sidebar-top">
          <NavLink className="brand-logo brand-logo-light" to="/dashboard">
            <span className="brand-badge">P</span>
            <span>PulseWorks</span>
          </NavLink>
          <span className="sidebar-section-label">{user.role.toUpperCase()} PORTAL</span>
          <nav className="ws-nav" aria-label="Workspace navigation">
            {visibleNav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `ws-nav-item${isActive ? " active" : ""}`}
              >
                <span className="ws-nav-icon" aria-hidden="true">{item.icon}</span>
                <span className="ws-nav-text">{item.label}</span>
                {item.to === "/tasks" && tasksCount > 0 && (
                  <span className="ws-nav-badge">{tasksCount}</span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="ws-sidebar-bottom">
          <button type="button" className="ws-profile-card" onClick={onOpenProfile}>
            <div className="ws-avatar">
              {user.profileImage?.url ? <img src={user.profileImage.url} alt="" /> : getInitials(user.name)}
            </div>
            <div className="ws-profile-meta">
              <strong>{user.name}</strong>
              <span>{user.role} · Edit profile</span>
            </div>
          </button>
        </div>
      </aside>

      <div className="ws-main">
        <header className="ws-topbar">
          <div className="ws-breadcrumbs">
            <span>Workspace</span>
            <span aria-hidden="true">/</span>
            <strong>{currentNav?.label || "Overview"}</strong>
          </div>

          <div className="ws-topbar-actions">
            <span className={`live-pill ${socketConnected ? "live" : "offline"}`}>
              <i className={`status-dot ${socketConnected ? "online" : "offline"}`} />
              {socketConnected ? "Live sync" : "Reconnecting"}
            </span>

            <div className="notif-wrapper">
              <button
                type="button"
                className="icon-btn"
                aria-label="Notifications"
                aria-expanded={notifOpen}
                onClick={() => setNotifOpen((open) => !open)}
              >
                🔔
                {unreadCount > 0 && <span className="notif-badge">{unreadCount > 9 ? "9+" : unreadCount}</span>}
              </button>

              {notifOpen && (
                <div className="notif-popover" role="region" aria-label="Recent notifications">
                  <div className="notif-popover-head">
                    <strong>Notifications</strong>
                    <button type="button" className="text-cta" onClick={() => setNotifOpen(false)}>Close</button>
                  </div>
                  {activities.length === 0 ? (
                    <p className="muted-empty" style={{ padding: "12px" }}>No notifications yet.</p>
                  ) : (
                    <ul className="notif-list">
                      {activities.slice(0, 8).map((item) => {
                        const isRead = (item.readBy || []).includes(user.id);
                        return (
                          <li key={item._id} className={`notif-item${isRead ? " read" : ""}`}>
                            <p>{item.message}</p>
                            <div className="notif-item-foot">
                              <small>{formatDateTime(item.createdAt)}</small>
                              {!isRead && (
                                <button type="button" className="text-cta" onClick={() => onMarkRead(item._id)}>
                                  Mark read
                                </button>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <span className={`role-pill role-${user.role.toLowerCase()}`}>{user.role}</span>

            <button type="button" className="btn btn-outline btn-xs" onClick={onSignOut}>
              Sign out
            </button>
          </div>
        </header>

        <main className="ws-content">{children}</main>

        <footer className="ws-footer">
          <span>© {new Date().getFullYear()} PulseWorks</span>
          <span>Real-time MERN Workspace · Role-based RBAC &amp; Audit Logging</span>
        </footer>
      </div>
    </div>
  );
}
