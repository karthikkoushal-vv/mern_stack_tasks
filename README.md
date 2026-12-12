# PulseWorks · Team & Task Workspace

A full-stack MERN workspace organized cleanly into **`frontend/`** (React + Vite) and **`backend/`** (Express + MongoDB + Socket.IO + Winston).

## Project Structure

```text
├── frontend/   # React 19 + Vite UI, Socket.IO client, Admin Activity Logs & Task Proof Upload
├── backend/    # Express 5 API, Mongoose models, Socket.IO server, Winston + MongoDB Audit Logs
├── .gitignore
└── README.md
```

## Requirements

- Node.js 20 or newer
- MongoDB (local instance or MongoDB Atlas)
- Optional: Cloudinary credentials (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) for task, status proof, and profile image uploads
- Optional: Google Gemini API key (`GEMINI_API_KEY`, `GEMINI_MODEL`) for AI task summarization

## Environment Variables (`backend/.env`)

Copy `backend/.env.example` to `backend/.env`:

- `PORT` — API & static server port (default `4000`)
- `CLIENT_ORIGIN` — Comma-separated allowed frontend origin(s), e.g. `http://localhost:5173`
- `MONGODB_URI` — MongoDB connection string
- `JWT_SECRET` — Random secret of at least 32 characters
- `NODE_ENV` — `development` or `production`
- `LOG_LEVEL` — Optional Winston log level (`error`, `warn`, `info`, `debug`)
- `FORCE_HTTPS` — Set `true` in production behind HTTPS to enforce `upgrade-insecure-requests`

## Run Locally (Development)

```powershell
npm --prefix frontend install
npm --prefix backend install
npm --prefix backend run dev
npm --prefix frontend run dev
```

Open `http://localhost:5173` (Vite proxies `/api` and `/socket.io` to `http://localhost:4000`).

## Production Build & Deployment

```powershell
npm --prefix frontend install && npm --prefix frontend run build
npm --prefix backend install && npm --prefix backend start
```

The backend automatically serves `frontend/dist` and handles `/api` and `/socket.io` on `PORT` (`http://localhost:4000`).

### Render Deployment

The repository includes `render.yaml` for a single web service that builds the React frontend and serves it from the Express backend.

Before deploying:

1. Create a hosted MongoDB database (for example, MongoDB Atlas).
2. Set `MONGODB_URI` in Render to the hosted Atlas connection string. Use the database name, for example `mongodb+srv://USER:URL_ENCODED_PASSWORD@CLUSTER.mongodb.net/pulseworks`. Replace any Atlas password reserved characters with URL-encoded values and do not leave placeholder `< >` characters in the URI.
3. Set `NODE_ENV=production` and a random `JWT_SECRET` of at least 32 characters.
4. Optionally set `CLIENT_ORIGIN` to the public frontend origin. When the frontend and backend share the same Render URL, this variable can be left blank.

Do not use `mongodb://127.0.0.1:27017/pulseworks` on Render because `127.0.0.1` refers to the Render instance itself, not a local database.
