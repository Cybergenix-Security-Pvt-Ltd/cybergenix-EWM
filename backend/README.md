# Cybergenix-EWM Backend

Express, TypeScript, Mongoose and Socket.IO API.

## Setup
1. Copy `.env.example` to `.env`.
2. Set a MongoDB URI and strong JWT secret.
3. Set `SUPER_ADMIN_EMAIL` and a strong `SUPER_ADMIN_PASSWORD`.
4. No email service is required.
5. Set `CLIENT_URL` to the frontend origin (HTTPS in production).
   When the frontend and API are on different sites (for example, `netlify.app` and `onrender.com`), set `COOKIE_SAME_SITE=none` so secure login cookies can be sent with credentialed API and Socket.IO requests. Keep `NODE_ENV=production` so cookies are marked Secure.
6. Run `npm install`.
7. Run `npm run seed`.
8. Run `npm run dev`.

The default attendance work location is `WORK_FROM_HOME`. Super Admin and HR can configure the company default for future check-ins. No location tracking or office verification is used.

Employee self-registration is restricted to valid `@cybergenix.com` addresses. Passwords are bcrypt-hashed, and registrations remain inactive until a Super Admin independently verifies the applicant's identity and approves the account. Approval assigns the Employee role. Super Admin accounts are created by the seed script only.

Super Admin can set a strong temporary password for an active employee. The application stores only its bcrypt hash, revokes existing sessions, and requires the employee to change it at the next sign-in. Provide temporary passwords only through an approved secure channel.
