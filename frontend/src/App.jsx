import React, { useCallback, useEffect, useRef, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { io as createSocket } from "socket.io-client";
import { ActivityLogsPage } from "./components/ActivityLogsPage.jsx";
import { AuthPage } from "./components/AuthPages.jsx";
import { DashboardView } from "./components/DashboardView.jsx";
import { LandingPage } from "./components/LandingPage.jsx";
import { ProfileModal } from "./components/ProfileModal.jsx";
import { ProjectsView } from "./components/ProjectsView.jsx";
import { TasksView } from "./components/TasksView.jsx";
import { TeamsView } from "./components/TeamsView.jsx";
import { UsersView } from "./components/UsersView.jsx";
import { WorkspaceShell } from "./components/WorkspaceShell.jsx";
import { apiClient, getErrorMessage, setActiveSocketId } from "./utils/api.js";

function RequireAuth({ user, allowedRoles, children }) {
  if (!user) return <Navigate to="/login" replace />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

function AppRoutes() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);
  const [users, setUsers] = useState([]);
  const [activities, setActivities] = useState([]);

  const [loading, setLoading] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [latestLogEvent, setLatestLogEvent] = useState(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [openCreateTask, setOpenCreateTask] = useState(false);
  const [toast, setToast] = useState(null);
  const socketRef = useRef(null);

  const notify = useCallback((type, message) => {
    setToast(message ? { type, message } : null);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    let mounted = true;
    apiClient.get("/auth/me")
      .then(({ data }) => {
        if (mounted) setUser(data.user);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setAuthChecked(true);
      });
    return () => { mounted = false; };
  }, []);

  const loadTasks = useCallback(async () => {
    const { data } = await apiClient.get("/tasks");
    setTasks(data.tasks || []);
  }, []);

  const loadProjects = useCallback(async () => {
    const { data } = await apiClient.get("/projects");
    setProjects(data.projects || []);
  }, []);

  const loadTeams = useCallback(async () => {
    const { data } = await apiClient.get("/teams");
    setTeams(data.teams || []);
  }, []);

  const loadUsers = useCallback(async () => {
    const { data } = await apiClient.get("/users", { params: { limit: 100 } });
    setUsers(data.users || []);
  }, []);

  const loadActivities = useCallback(async () => {
    const { data } = await apiClient.get("/activity");
    setActivities(data.activities || []);
  }, []);

  const loadWorkspaceData = useCallback(async (currentUser) => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const requests = [loadTasks(), loadProjects(), loadTeams(), loadActivities()];
      if (currentUser.role === "Admin" || currentUser.role === "Manager") {
        requests.push(loadUsers());
      } else {
        setUsers([]);
      }
      await Promise.all(requests);
    } catch (err) {
      notify("error", getErrorMessage(err, "Could not load workspace data."));
    } finally {
      setLoading(false);
    }
  }, [loadTasks, loadProjects, loadTeams, loadActivities, loadUsers, notify]);

  useEffect(() => {
    if (user) {
      loadWorkspaceData(user);
    } else {
      setTasks([]);
      setProjects([]);
      setTeams([]);
      setUsers([]);
      setActivities([]);
      setLatestLogEvent(null);
    }
  }, [user, loadWorkspaceData]);

  useEffect(() => {
    if (!user) {
      setSocketConnected(false);
      setActiveSocketId("");
      return undefined;
    }

    const socket = createSocket(window.location.origin, { withCredentials: true });
    socketRef.current = socket;

    const upsertTask = (task) => {
      if (!task?._id) return;
      setTasks((current) => {
        const exists = current.some((item) => item._id === task._id);
        return exists
          ? current.map((item) => (item._id === task._id ? task : item))
          : [task, ...current];
      });
    };

    const onConnect = () => {
      setSocketConnected(true);
      setActiveSocketId(socket.id || "");
    };
    const onDisconnect = () => {
      setSocketConnected(false);
      setActiveSocketId("");
    };
    const onNotification = (activity) => {
      if (!activity?._id) return;
      setActivities((current) => [activity, ...current.filter((item) => item._id !== activity._id)].slice(0, 30));
      if (activity.message) notify("info", activity.message);
    };
    const onTaskCreated = ({ task } = {}) => upsertTask(task);
    const onTaskUpdated = ({ task } = {}) => {
      if (!task?._id) return;
      if (user.role === "Employee" && String(task.assigneeId?._id || task.assigneeId || "") !== String(user.id)) {
        setTasks((current) => current.filter((item) => item._id !== task._id));
        return;
      }
      upsertTask(task);
    };
    const onTaskDeleted = ({ taskId } = {}) => {
      if (!taskId) return;
      setTasks((current) => current.filter((item) => item._id !== taskId));
    };
    const onTeamsChanged = () => { loadTeams().catch(() => {}); };
    const onProjectsChanged = () => { loadProjects().catch(() => {}); };
    const onUsersChanged = () => {
      if (user.role === "Admin" || user.role === "Manager") {
        loadUsers().catch(() => {});
      }
    };
    const onNewLog = ({ log } = {}) => {
      if (!log || user.role !== "Admin") return;
      setLatestLogEvent({ log, receivedAt: Date.now() });
      if (log.action === "UNAUTHORIZED_ACCESS" || log.level === "error") {
        notify("error", log.description);
      }
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("notification", onNotification);
    socket.on("task:created", onTaskCreated);
    socket.on("task:updated", onTaskUpdated);
    socket.on("task:deleted", onTaskDeleted);
    socket.on("workspace:teamsChanged", onTeamsChanged);
    socket.on("workspace:projectsChanged", onProjectsChanged);
    socket.on("workspace:usersChanged", onUsersChanged);
    if (user.role === "Admin") {
      socket.on("log:new", onNewLog);
    }

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("notification", onNotification);
      socket.off("task:created", onTaskCreated);
      socket.off("task:updated", onTaskUpdated);
      socket.off("task:deleted", onTaskDeleted);
      socket.off("workspace:teamsChanged", onTeamsChanged);
      socket.off("workspace:projectsChanged", onProjectsChanged);
      socket.off("workspace:usersChanged", onUsersChanged);
      socket.off("log:new", onNewLog);
      socket.disconnect();
      if (socketRef.current === socket) socketRef.current = null;
      setActiveSocketId("");
      setSocketConnected(false);
    };
  }, [user, loadTeams, loadProjects, loadUsers, notify]);

  const handleTaskSaved = (task, isEdit) => {
    setTasks((current) => (isEdit
      ? current.map((item) => (item._id === task._id ? task : item))
      : [task, ...current]));
    notify("success", isEdit ? "Task updated." : "Task created.");
  };

  const handleTaskDeleted = (taskId) => {
    setTasks((current) => current.filter((item) => item._id !== taskId));
  };

  const handleStatusChange = async (task, nextStatus, statusImageFile = null, removeStatusImage = false) => {
    const previous = task.status;
    setTasks((current) => current.map((item) => (item._id === task._id ? { ...item, status: nextStatus } : item)));
    try {
      let payload;
      if (statusImageFile || removeStatusImage) {
        payload = new FormData();
        payload.append("status", nextStatus);
        if (statusImageFile) payload.append("statusImage", statusImageFile);
        if (removeStatusImage) payload.append("removeStatusImage", "true");
      } else {
        payload = { status: nextStatus };
      }

      const { data } = await apiClient.patch(`/tasks/${task._id}/status`, payload);
      setTasks((current) => current.map((item) => (item._id === task._id ? data.task : item)));
      notify(
        "success",
        statusImageFile
          ? "Status and proof picture updated."
          : nextStatus === "Completed"
            ? "Task marked Completed!"
            : `Task moved to ${nextStatus}.`,
      );
      return true;
    } catch (err) {
      setTasks((current) => current.map((item) => (item._id === task._id ? { ...item, status: previous } : item)));
      notify("error", getErrorMessage(err, "Could not update task status."));
      return false;
    }
  };

  const handleMarkRead = async (activityId) => {
    try {
      await apiClient.post(`/activity/${activityId}/read`);
      setActivities((current) => current.map((item) => (
        item._id === activityId
          ? { ...item, readBy: [...(item.readBy || []), user.id] }
          : item
      )));
    } catch {
      // Ignore transient mark-read errors
    }
  };

  const handleSignOut = async () => {
    try {
      await apiClient.post("/auth/logout");
      setUser(null);
      notify("success", "Signed out securely.");
      navigate("/login", { replace: true });
    } catch (err) {
      notify("error", getErrorMessage(err, "Could not sign out."));
    }
  };

  if (!authChecked) {
    return (
      <div className="boot-screen">
        <div className="boot-spinner" />
        <p>Preparing PulseWorks workspace…</p>
      </div>
    );
  }

  return (
    <>
      <Routes>
        <Route path="/" element={<LandingPage user={user} />} />
        <Route
          path="/login"
          element={user
            ? <Navigate to="/dashboard" replace />
            : <AuthPage mode="login" onAuthenticated={(u, msg) => { setUser(u); notify("success", msg); }} />}
        />
        <Route
          path="/register"
          element={user
            ? <Navigate to="/dashboard" replace />
            : <AuthPage mode="register" onAuthenticated={(u, msg) => { setUser(u); notify("success", msg); }} />}
        />

        <Route
          path="/dashboard"
          element={
            <RequireAuth user={user}>
              <WorkspaceShell
                user={user}
                tasksCount={tasks.length}
                activities={activities}
                socketConnected={socketConnected}
                onMarkRead={handleMarkRead}
                onOpenProfile={() => setProfileOpen(true)}
                onSignOut={handleSignOut}
              >
                <DashboardView
                  user={user}
                  tasks={tasks}
                  projects={projects}
                  teams={teams}
                  activities={activities}
                  loading={loading}
                  socketConnected={socketConnected}
                  onStatusChange={handleStatusChange}
                  onNewTaskClick={() => {
                    setOpenCreateTask(true);
                    navigate("/tasks");
                  }}
                />
              </WorkspaceShell>
            </RequireAuth>
          }
        />

        <Route
          path="/tasks"
          element={
            <RequireAuth user={user}>
              <WorkspaceShell
                user={user}
                tasksCount={tasks.length}
                activities={activities}
                socketConnected={socketConnected}
                onMarkRead={handleMarkRead}
                onOpenProfile={() => setProfileOpen(true)}
                onSignOut={handleSignOut}
              >
                <TasksView
                  user={user}
                  tasks={tasks}
                  users={users}
                  teams={teams}
                  projects={projects}
                  loading={loading}
                  openCreateInitially={openCreateTask}
                  onConsumeOpenCreate={() => setOpenCreateTask(false)}
                  onTaskSaved={handleTaskSaved}
                  onTaskDeleted={handleTaskDeleted}
                  onStatusChange={handleStatusChange}
                  onNotify={notify}
                />
              </WorkspaceShell>
            </RequireAuth>
          }
        />

        <Route
          path="/projects"
          element={
            <RequireAuth user={user}>
              <WorkspaceShell
                user={user}
                tasksCount={tasks.length}
                activities={activities}
                socketConnected={socketConnected}
                onMarkRead={handleMarkRead}
                onOpenProfile={() => setProfileOpen(true)}
                onSignOut={handleSignOut}
              >
                <ProjectsView
                  user={user}
                  projects={projects}
                  teams={teams}
                  users={users}
                  loading={loading}
                  onRefresh={loadProjects}
                  onNotify={notify}
                />
              </WorkspaceShell>
            </RequireAuth>
          }
        />

        <Route
          path="/teams"
          element={
            <RequireAuth user={user}>
              <WorkspaceShell
                user={user}
                tasksCount={tasks.length}
                activities={activities}
                socketConnected={socketConnected}
                onMarkRead={handleMarkRead}
                onOpenProfile={() => setProfileOpen(true)}
                onSignOut={handleSignOut}
              >
                <TeamsView
                  user={user}
                  teams={teams}
                  users={users}
                  loading={loading}
                  onRefresh={loadTeams}
                  onNotify={notify}
                />
              </WorkspaceShell>
            </RequireAuth>
          }
        />

        <Route
          path="/users"
          element={
            <RequireAuth user={user} allowedRoles={["Admin", "Manager"]}>
              <WorkspaceShell
                user={user}
                tasksCount={tasks.length}
                activities={activities}
                socketConnected={socketConnected}
                onMarkRead={handleMarkRead}
                onOpenProfile={() => setProfileOpen(true)}
                onSignOut={handleSignOut}
              >
                <UsersView
                  currentUser={user}
                  users={users}
                  loading={loading}
                  onRefresh={loadUsers}
                  onNotify={notify}
                />
              </WorkspaceShell>
            </RequireAuth>
          }
        />

        <Route
          path="/logs"
          element={
            <RequireAuth user={user} allowedRoles={["Admin"]}>
              <WorkspaceShell
                user={user}
                tasksCount={tasks.length}
                activities={activities}
                socketConnected={socketConnected}
                onMarkRead={handleMarkRead}
                onOpenProfile={() => setProfileOpen(true)}
                onSignOut={handleSignOut}
              >
                <ActivityLogsPage latestLogEvent={latestLogEvent} />
              </WorkspaceShell>
            </RequireAuth>
          }
        />

        <Route path="*" element={<Navigate to={user ? "/dashboard" : "/"} replace />} />
      </Routes>

      <ProfileModal
        open={profileOpen}
        user={user}
        onClose={() => setProfileOpen(false)}
        onUserUpdated={(updated) => setUser(updated)}
        onNotify={notify}
      />

      {toast && (
        <div
          className={`toast toast-${toast.type}`}
          role={toast.type === "error" ? "alert" : "status"}
        >
          <span>{toast.message}</span>
          <button type="button" aria-label="Dismiss notification" onClick={() => setToast(null)}>×</button>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
