# PulseWorks task workspace

## Requirements

- Node.js 20 or newer
- MongoDB running locally, or a MongoDB Atlas connection string
- Cloudinary account credentials to enable task image uploads

## Configure the API

From this directory, install the API dependencies and create its environment file:

```powershell
cd server
npm install
Copy-Item .env.example .env
```

Edit `server/.env` and set `MONGODB_URI` and a private random `JWT_SECRET` of at least 32 characters. To enable image attachments, also set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`. For AI task drafting, set `GEMINI_API_KEY` and `GEMINI_MODEL` (for example, `gemini-3.5-flash-lite`). Keep this file private; it is ignored by Git.

## Run locally

Open two terminals. In the first, start the API:

```powershell
cd server
npm run dev
```

In the second, from the project directory, start the frontend:

```powershell
npm run dev
```

Open the Vite URL shown in the second terminal (usually `http://localhost:5173`). The Vite development server proxies `/api` requests to the API on port 4000.

## Use the app

Start at the landing page and choose **Get started** to register, or **Log in** if you already have an account. Successful registration and login create a secure session and open the signed-in workspace. From there, use the Tasks page to create, search, filter, edit, and delete tasks; each task can be assigned to multiple registered teammates. The Team page uses the registered-user list. Use Projects to create projects and select multiple registered teammates, or add other contacts by name and email. Teammate details are displayed on the task or project and do not send invitations. Logging out returns to the landing page.

The API must be running and MongoDB must be reachable for registration, login, and task creation. Completed tasks require a JPG, PNG, or PDF completion report; Cloudinary credentials must be configured for file uploads.

## API

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/users` (requires a signed-in user; returns user IDs, names, and emails)
- `GET /api/projects`, `POST /api/projects` (requires a signed-in user; projects are private to their creator)
- `GET /api/tasks`, `POST /api/tasks`, `PUT /api/tasks/:id`, `DELETE /api/tasks/:id`

Task endpoints require a signed-in user and only return or modify that user's tasks. Passwords are bcrypt-hashed; the session uses an HttpOnly, SameSite=Strict cookie. Task images accept PNG, JPEG, WebP, or GIF up to 5 MB; after a successful Cloudinary upload, their URL is saved at `image.url` on the task. Completion reports accept JPG, PNG, or PDF up to 5 MB and are stored in the `pulseworks/reports` Cloudinary folder at `report.url`. A report is required for tasks marked Completed. The authenticated `POST /api/ai/draft-task` endpoint uses the configured Gemini model to suggest a task title, description, and priority; it is limited to 10 requests per 15 minutes.
