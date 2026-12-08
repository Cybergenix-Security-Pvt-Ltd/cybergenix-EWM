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
