import axios from "axios";

let activeSocketId = "";

export function setActiveSocketId(socketId) {
  activeSocketId = socketId || "";
}

export function getActiveSocketId() {
  return activeSocketId;
}

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API ? `${import.meta.env.VITE_API}/api` : "/api",
  withCredentials: true,
});

apiClient.interceptors.request.use((config) => {
  if (activeSocketId) {
    config.headers = config.headers || {};
    config.headers["X-Socket-ID"] = activeSocketId;
  }
  return config;
});

export function getErrorMessage(error, fallback = "Something went wrong. Please try again.") {
  if (axios.isAxiosError(error)) {
    return error.response?.data?.message || error.message || fallback;
  }
  if (error instanceof Error) return error.message || fallback;
  return fallback;
}

export function formatShortDate(value) {
  if (!value) return "—";
  const datePart = typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
  const parsed = new Date(`${datePart}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function formatDateTime(value) {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "PW";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}
