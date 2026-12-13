# Cybergenix-EWM

Internal employee and workplace management MVP.

## Stack
- Next.js 16, React, TypeScript, Tailwind CSS
- Express 5, Mongoose, JWT cookies, Socket.IO
- MongoDB

## Setup
1. Copy `backend/.env.example` to `backend/.env`.
2. Set `MONGODB_URI`, a strong `JWT_SECRET`, and the super-admin environment variables.
3. Start MongoDB.
4. Install and seed:
   ```bash
   cd backend
   npm install
   npm run seed
   npm run dev
   ```
5. Start the frontend:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
6. Open `http://localhost:3000/login`.

## Deploy
The frontend is a Next.js app and can be deployed to Netlify. The Express API, MongoDB, and Socket.IO server must be hosted separately (for example, on Render or Railway); deploying only the frontend will not make login or other API features work.

1. Push this repository to GitHub and import it in Netlify. The root `netlify.toml` selects `frontend` and runs `npm run build`.
2. Deploy the backend as a Node service with `backend` as its root directory, `npm run build` as its build command, and `npm start` as its start command. Set Render's health check path to `/healthz`. Configure its production environment variables from `backend/.env.example`, including `MONGODB_URI`, a strong `JWT_SECRET`, `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, and `CLIENT_URL` set to the exact Netlify site origin (for example, `https://your-site.netlify.app`). Set `COOKIE_SAME_SITE=none` if the frontend and API are on different sites (such as `netlify.app` and `onrender.com`). Keep all secrets in the hosting provider's environment settings, never in Git.
3. In Netlify, set `NEXT_PUBLIC_API_URL` to the backend's public HTTPS origin (without a trailing slash), then redeploy. The same API URL is used for REST requests and live chat.
4. Run the backend seed command once (`npm run seed` from `backend`) after configuring its production database.

For production, use HTTPS for both services and restrict the MongoDB network access to the backend host where possible. If you add a custom frontend domain, update the backend's `CLIENT_URL` to that exact origin and redeploy it.

## Core API
- Authentication: `/api/auth/*`
- Dashboard: `/api/dashboard`, `/api/admin/dashboard`
- Employees and departments
- Projects and tasks: any active employee can create projects and tasks; creators are recorded separately from project managers. Projects support member invitations and manager-assignment review, while task assignees are restricted to active project members.
- Project and task administration: `/api/admin/project-work`; role assignments are managed in `/admin/roles` and enforced by backend authorization.
- Daily reports and carry-forward
- Attendance and leaves
- Notifications, calendar, announcements, chat and document uploads

## Security
Use HTTPS in production, a strong random JWT secret, MongoDB authentication and private document storage. Uploaded files are excluded from public static serving and are downloaded through the authenticated endpoint.

Employees self-register with an official `@cybergenix.com` address and set their own strong password. Passwords are bcrypt-hashed. Registration creates an inactive `PENDING_APPROVAL` account; only a Super Admin can approve it, after independently verifying the applicant's identity. Approval assigns the Employee role, and no email service is required. Super Admin password resets set a temporary password, revoke active sessions, and require a change at the next sign-in.

The default attendance location is `WORK_FROM_HOME`; no GPS or office verification is required. Super Admin/HR can change the company default to hybrid or office in the administration dashboard and can view/correct attendance records with an audited reason.

Employee self-registration accepts only valid `@cybergenix.com` addresses. No email ownership verification is performed: Super Admin must independently verify each applicant's identity before approval. Registration always creates an Employee and cannot grant administrative roles. Super Admin accounts are initialized only by the controlled seed script.

Work-management roles are independent of project ownership. Super Admin can assign any system role; Admin/HR can assign Employee or Project Manager, but cannot modify Super Admin accounts. Employees can update their assigned task progress and comment on tasks in projects they can access. Timestamps are stored in UTC and activity is shown in Asia/Kolkata time.
