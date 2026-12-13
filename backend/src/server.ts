import "./config.js";
import express from "express";
import http from "node:http";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { Server } from "socket.io";
import cron from "node-cron";
import { z } from "zod";
import { authenticate, authorize, signToken, type AuthRequest } from "./auth.js";
import {
  hashPassword, isStrongPassword, passwordSchemaMessage, isCompanyEmail, loginBlockReason
} from "./password.js";
import { getMongoUri } from "./config.js";
import {
  User, Department, Project, Task, DailyReport, Attendance, LeaveRequest,
  Notification, Event, Document, Conversation, Message, Announcement,
  AuditLog, CompanySettings, DocumentActivity, PendingDocumentUpload,
  ProjectActivity, TaskComment
} from "./models.js";
import {
  canAccessProject, canAssignEmployeeRole, canAssignProjectManager, canManageProject,
  canManageTask, canUpdateTask, isWorkAdmin
} from "./work-permissions.js";
import {
  authenticatedCloudinaryUrl, canAccessDocument, canManageDocument, cloudinarySettings,
  createSignedUploadParams, deleteCloudinaryAsset, documentAccessLevels, getCloudinaryAsset,
  maxDocumentSize, sanitizeDocumentFileName, validateDocumentFile
} from "./documents.js";
import { directConversationKey, startDirectConversationSchema } from "./chat.js";
import { employeeRegistrationSchema } from "./registration.js";

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:3000", credentials: true }));
app.use(express.json({ limit: "4mb" }));
app.use(cookieParser());
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 300 }));
const cookieSameSite = process.env.COOKIE_SAME_SITE === "none" ? "none" : "lax";
app.use((req, res, next) => {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method) && req.headers.origin) {
    const allowedOrigin = new URL(process.env.CLIENT_URL || "http://localhost:3000").origin;
    if (req.headers.origin !== allowedOrigin) return res.status(403).json({ error: "Request origin is not allowed" });
  }
  next();
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: process.env.CLIENT_URL || "http://localhost:3000", credentials: true } });

const PORT = Number(process.env.PORT || 4000);
const JWT_SECRET = process.env.JWT_SECRET || "development-only-secret";
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, message: { error: "Too many login attempts. Try again later." } });
const passwordResetLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, message: { error: "Too many password reset requests. Try again later." } });
const registrationLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, message: { error: "Too many registration attempts. Try again later." } });
const documentUploadLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 20, message: { error: "Too many document upload requests. Try again later." } });

function indiaDateString(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(date);
  const value = (type: string) => parts.find(part => part.type === type)?.value || "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

function audit(req: AuthRequest, action: string, entity?: string, metadata?: object) {
  void AuditLog.create({ actor: req.user?.id, action, entity, metadata, ip: req.ip });
}

async function notifySuperAdmins(title: string, message: string, dedupeKey: string) {
  const admins = await User.find({ role: "SUPER_ADMIN", active: true, accountStatus: "ACTIVE" }, "_id");
  await Promise.all(admins.map(async admin => {
    await Notification.updateOne(
      { recipient: admin._id, dedupeKey },
      { $setOnInsert: { recipient: admin._id, dedupeKey, type: "EMPLOYEE_APPROVAL", title, message, link: "/admin/approvals" } },
      { upsert: true }
    );
  }));
}

async function notifyWorkAdmins(title: string, message: string, dedupeKey: string, link: string) {
  const admins = await User.find({ role: { $in: ["SUPER_ADMIN", "ADMIN_HR"] }, active: true, accountStatus: "ACTIVE" }, "_id");
  await Promise.all(admins.map(admin => Notification.updateOne(
    { recipient: admin._id, dedupeKey },
    { $setOnInsert: { recipient: admin._id, dedupeKey, type: "PROJECT_MANAGER_ASSIGNMENT", title, message, link } },
    { upsert: true }
  )));
}

function uniqueIds(ids: string[]) {
  return [...new Set(ids)];
}

async function activeEmployees(ids: string[]) {
  const normalized = uniqueIds(ids);
  if (normalized.some(id => !mongoose.isValidObjectId(id))) return false;
  return await User.countDocuments({ _id: { $in: normalized }, active: true, accountStatus: "ACTIVE" }) === normalized.length;
}

function validDate(value?: string) {
  return value ? new Date(value) : undefined;
}

async function recordProjectActivity(projectId: mongoose.Types.ObjectId | string, actorId: string, action: string, description: string, metadata?: object) {
  await ProjectActivity.create({ project: projectId, actor: actorId, action, description, metadata });
}

app.post("/api/auth/register", registrationLimiter, async (req, res) => {
  const parsed = employeeRegistrationSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter valid registration details." });
  if (!isCompanyEmail(parsed.data.email)) return res.status(400).json({ error: "Registration is limited to official @cybergenix.com email addresses.", code: "COMPANY_EMAIL_REQUIRED" });
  if (!isStrongPassword(parsed.data.password)) return res.status(400).json({ error: passwordSchemaMessage });
  if (parsed.data.password !== parsed.data.confirmPassword) return res.status(400).json({ error: "Password and confirmation do not match." });
  const user = new User({
    employeeId: `CX-R-${new mongoose.Types.ObjectId().toString().slice(-8).toUpperCase()}`,
    name: parsed.data.fullName,
    email: parsed.data.email,
    phoneNumber: parsed.data.phoneNumber,
    passwordHash: await hashPassword(parsed.data.password),
    role: "EMPLOYEE",
    accountStatus: "PENDING_APPROVAL",
    active: false,
    mustChangePassword: false
  });
  try {
    await user.save();
  } catch (error: any) {
    if (error?.code === 11000) return res.status(409).json({ error: "An account with this company email already exists." });
    throw error;
  }
  await notifySuperAdmins("New employee registration", `${user.name} (${user.email}) registered and is waiting for approval.`, `employee-registration:${user.id}`);
  await AuditLog.create({ actor: user._id, action: "EMPLOYEE_REGISTER", entity: "User", entityId: user._id, ip: req.ip });
  res.status(201).json({ ok: true, email: user.email, status: user.accountStatus, message: "Your account is waiting for Super Admin approval." });
});

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.get("/healthz", (_req, res) => res.json({
  success: true,
  message: "Cybergenix EWM API is running"
}));
app.get("/health", (_req, res) => res.status(200).json({
  success: true,
  message: "CyGenix EWM API is running",
  timestamp: new Date().toISOString()
}));

app.post("/api/auth/login", loginLimiter, async (req, res) => {
  const parsed = z.object({ email: z.string().trim().email().transform(value => value.toLowerCase()), password: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid login details" });
  const user = await User.findOne({ email: parsed.data.email }).select("+passwordHash");
  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    return res.status(401).json({ error: "Invalid email or password" });
  }
  const blockReason = loginBlockReason(user as { accountStatus: "PENDING_APPROVAL" | "ACTIVE" | "REJECTED" | "SUSPENDED" | "DEACTIVATED"; active: boolean });
  if (blockReason) {
    const messages: Record<string, string> = {
      PENDING_APPROVAL: "Your account is waiting for Super Admin approval.",
      ACCOUNT_REJECTED: "Your registration was not approved. Contact your administrator.",
      ACCOUNT_SUSPENDED: "Your account is suspended. Contact your administrator.",
      ACCOUNT_INACTIVE: "Your account is not active. Contact your administrator."
    };
    return res.status(403).json({ error: messages[blockReason], code: blockReason });
  }
  const token = signToken({ id: user.id, role: user.role, authVersion: user.authVersion || 0 });
  res.cookie("token", token, { httpOnly: true, sameSite: cookieSameSite, secure: process.env.NODE_ENV === "production", maxAge: 8 * 60 * 60 * 1000 });
  res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role, employeeId: user.employeeId, mustChangePassword: user.mustChangePassword } });
});

app.post("/api/auth/logout", (_req, res) => {
  res.clearCookie("token");
  res.json({ ok: true });
});

app.post("/api/auth/change-password", passwordResetLimiter, authenticate, async (req: AuthRequest, res) => {
  const parsed = z.object({ currentPassword: z.string().min(1), newPassword: z.string(), confirmPassword: z.string() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Current, new and confirmation passwords are required" });
  if (!isStrongPassword(parsed.data.newPassword)) return res.status(400).json({ error: passwordSchemaMessage });
  if (parsed.data.newPassword !== parsed.data.confirmPassword) return res.status(400).json({ error: "New password and confirmation do not match" });
  const user = await User.findById(req.user!.id).select("+passwordHash");
  if (!user || !(await bcrypt.compare(parsed.data.currentPassword, user.passwordHash))) return res.status(400).json({ error: "Current password is incorrect" });
  if (await bcrypt.compare(parsed.data.newPassword, user.passwordHash)) return res.status(400).json({ error: "Choose a password different from your current password" });
  user.passwordHash = await hashPassword(parsed.data.newPassword);
  user.mustChangePassword = false;
  user.authVersion = (user.authVersion || 0) + 1;
  await user.save();
  const token = signToken({ id: user.id, role: user.role, authVersion: user.authVersion });
  res.cookie("token", token, { httpOnly: true, sameSite: cookieSameSite, secure: process.env.NODE_ENV === "production", maxAge: 8 * 60 * 60 * 1000 });
  await AuditLog.create({ actor: user.id, action: "CHANGE_PASSWORD", entity: "User", entityId: user._id, ip: req.ip });
  res.json({ ok: true, user: { id: user.id, role: user.role } });
});

app.post("/api/auth/request-password-reset", passwordResetLimiter, (_req, res) => {
  res.status(410).json({ error: "Password reset is managed by a Super Admin. Contact your company administrator." });
});

app.get("/api/auth/me", authenticate, async (req: AuthRequest, res) => {
  res.json({ user: await User.findById(req.user!.id).populate("department reportingManager", "name employeeId") });
});

app.get("/api/dashboard", authenticate, async (req: AuthRequest, res) => {
  const uid = req.user!.id;
  const today = new Date();
  const dayStart = new Date(indiaDateString(today) + "T00:00:00Z");
  const [tasks, report, attendance, projects, notifications, workLocationSetting] = await Promise.all([
    Task.find({ $or: [{ assignees: uid }, { creator: uid }] }),
    DailyReport.findOne({ employee: uid, workDate: dayStart, status: "SUBMITTED" }),
    Attendance.findOne({ employee: uid, date: indiaDateString(today) }),
    Project.find({ $or: [{ creator: uid }, { manager: uid }, { members: uid }], status: { $ne: "COMPLETED" } }),
    Notification.find({ recipient: uid, read: false }).sort({ createdAt: -1 }).limit(10),
    CompanySettings.findOne({ key: "workLocation" })
  ]);
  res.json({
    attendance,
    workLocation: attendance?.workLocation || workLocationSetting?.value || "WORK_FROM_HOME",
    reportStatus: report ? "SUBMITTED" : "MISSING",
    tasks: {
      total: tasks.length,
      completed: tasks.filter(t => t.status === "COMPLETED").length,
      inProgress: tasks.filter(t => t.status === "IN_PROGRESS").length,
      pending: tasks.filter(t => t.status === "PENDING").length,
      blocked: tasks.filter(t => t.status === "BLOCKED").length,
      overdue: tasks.filter(t => t.deadline && t.deadline < today && t.status !== "COMPLETED").length
    },
    activeProjects: projects.length,
    notifications
  });
});

app.get("/api/admin/dashboard", authenticate, authorize("SUPER_ADMIN", "ADMIN_HR"), async (_req, res) => {
  const today = indiaDateString();
  const dayStart = new Date(today + "T00:00:00Z");
  const [employees, active, pendingApprovals, present, reports, missing, projects, activeProjects, tasks, overdue, pendingLeaves, projectsCreatedByEmployees, pendingManagerAssignments] = await Promise.all([
    User.countDocuments(), User.countDocuments({ active: true, accountStatus: "ACTIVE" }), User.countDocuments({ accountStatus: "PENDING_APPROVAL" }), Attendance.countDocuments({ date: today }),
    DailyReport.countDocuments({ workDate: dayStart, status: "SUBMITTED" }),
    User.countDocuments({ active: true, role: "EMPLOYEE" }).then(async n => n - await DailyReport.countDocuments({ workDate: dayStart, status: "SUBMITTED" })),
    Project.countDocuments(), Project.countDocuments({ status: "ACTIVE" }), Task.countDocuments(),
    Task.countDocuments({ deadline: { $lt: new Date() }, status: { $ne: "COMPLETED" } }),
    LeaveRequest.countDocuments({ status: "PENDING" }),
    Project.countDocuments({ creator: { $exists: true } }),
    Project.countDocuments({ $or: [{ managerAssignmentStatus: "PENDING" }, { manager: { $exists: false } }] })
  ]);
  res.json({ employees, active, pendingApprovals, present, absent: Math.max(0, active - present), reports, missing: Math.max(0, missing), projects, activeProjects, tasks, overdue, pendingLeaves, projectsCreatedByEmployees, pendingManagerAssignments });
});

app.get("/api/departments", authenticate, async (_req, res) => res.json({ departments: await Department.find().populate("head", "name employeeId") }));
app.post("/api/departments", authenticate, authorize("SUPER_ADMIN", "ADMIN_HR"), async (req: AuthRequest, res) => {
  const parsed = z.object({ name: z.string().min(2), description: z.string().optional(), head: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid department" });
  const department = await Department.create(parsed.data);
  audit(req, "CREATE_DEPARTMENT", "Department", { id: department.id });
  res.status(201).json({ department });
});

app.get("/api/employees", authenticate, authorize("SUPER_ADMIN", "ADMIN_HR"), async (req, res) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
  const [employees, total] = await Promise.all([
    User.find().populate("department reportingManager", "name employeeId").sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    User.countDocuments()
  ]);
  res.json({ employees, page, total, pages: Math.ceil(total / limit) });
});
app.patch("/api/employees/:id", authenticate, authorize("SUPER_ADMIN", "ADMIN_HR"), async (req: AuthRequest, res) => {
  const allowed = z.object({
    name: z.string().trim().min(1).max(120).optional(),
    role: z.enum(["SUPER_ADMIN", "ADMIN_HR", "PROJECT_MANAGER", "EMPLOYEE"]).optional(),
    department: z.string().optional(),
    designation: z.string().trim().max(120).optional(),
    reportingManager: z.string().optional(),
    active: z.boolean().optional()
  }).strict().safeParse(req.body);
  if (!allowed.success) return res.status(400).json({ error: "Invalid update" });
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ error: "Employee not found" });
  if (req.user!.role !== "SUPER_ADMIN" && user.role === "SUPER_ADMIN") {
    return res.status(403).json({ error: "Only a Super Admin can manage a Super Admin account." });
  }
  if (allowed.data.role && !canAssignEmployeeRole(req.user!.role, user.role, allowed.data.role)) {
    return res.status(403).json({ error: "You are not allowed to assign that employee role." });
  }
  if (allowed.data.role && allowed.data.role !== user.role && (user.accountStatus !== "ACTIVE" || !user.active)) {
    return res.status(409).json({ error: "Only active, approved employees can be assigned a role." });
  }
  if (allowed.data.department && !mongoose.isValidObjectId(allowed.data.department)) {
    return res.status(400).json({ error: "Choose a valid department." });
  }
  if (allowed.data.reportingManager && !mongoose.isValidObjectId(allowed.data.reportingManager)) {
    return res.status(400).json({ error: "Choose a valid reporting manager." });
  }
  const previousRole = user.role;
  Object.assign(user, allowed.data);
  if (allowed.data.active === false) {
    user.accountStatus = "DEACTIVATED";
    user.authVersion = (user.authVersion || 0) + 1;
  } else if (allowed.data.active === true && user.accountStatus === "DEACTIVATED") {
    user.accountStatus = "ACTIVE";
  }
  await user.save();
  audit(req, "UPDATE_EMPLOYEE", "User", { id: user.id });
  if (allowed.data.role && allowed.data.role !== previousRole) {
    await AuditLog.create({
      actor: req.user!.id,
      action: "CHANGE_EMPLOYEE_ROLE",
      entity: "User",
      entityId: user._id,
      metadata: { from: previousRole, to: allowed.data.role },
      ip: req.ip
    });
  }
  res.json({ user });
});

app.get("/api/admin/employee-approvals", authenticate, authorize("SUPER_ADMIN"), async (_req, res) => {
  const employees = await User.find({ accountStatus: "PENDING_APPROVAL" })
    .select("name email phoneNumber accountStatus department designation reportingManager createdAt")
    .populate("department reportingManager", "name employeeId")
    .sort({ createdAt: 1 });
  res.json({ employees });
});

app.post("/api/admin/employee-approvals/:id/approve", authenticate, authorize("SUPER_ADMIN"), async (req: AuthRequest, res) => {
  const parsed = z.object({
    identityVerified: z.literal(true),
    department: z.string().optional(),
    designation: z.string().trim().max(120).optional(),
    reportingManager: z.string().optional()
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Confirm that you independently verified the employee's identity before approval." });
  const employee = await User.findOne({ _id: req.params.id, accountStatus: "PENDING_APPROVAL" });
  if (!employee) return res.status(404).json({ error: "Pending employee registration not found." });
  if (parsed.data.department && !(await Department.exists({ _id: parsed.data.department }))) return res.status(400).json({ error: "Selected department does not exist." });
  if (parsed.data.reportingManager) {
    const manager = await User.findOne({ _id: parsed.data.reportingManager, active: true, accountStatus: "ACTIVE" });
    if (!manager) return res.status(400).json({ error: "Selected reporting manager is not active." });
  }
  employee.role = "EMPLOYEE";
  employee.department = parsed.data.department ? new mongoose.Types.ObjectId(parsed.data.department) : undefined;
  employee.designation = parsed.data.designation;
  employee.reportingManager = parsed.data.reportingManager ? new mongoose.Types.ObjectId(parsed.data.reportingManager) : undefined;
  employee.accountStatus = "ACTIVE";
  employee.active = true;
  employee.identityVerifiedAt = new Date();
  employee.identityVerifiedBy = new mongoose.Types.ObjectId(req.user!.id);
  employee.authVersion = (employee.authVersion || 0) + 1;
  await employee.save();
  await Notification.updateOne(
    { recipient: employee._id, dedupeKey: `account-approved:${employee.id}` },
    { $setOnInsert: { recipient: employee._id, dedupeKey: `account-approved:${employee.id}`, type: "ACCOUNT_APPROVED", title: "Employee account approved", message: "Your account is active. You can now sign in.", link: "/login" } },
    { upsert: true }
  );
  await AuditLog.create({ actor: req.user!.id, action: "APPROVE_EMPLOYEE_REGISTRATION", entity: "User", entityId: employee._id, metadata: { role: "EMPLOYEE", department: parsed.data.department, identityVerified: true }, ip: req.ip });
  res.json({ ok: true, employee: { id: employee.id, name: employee.name, email: employee.email, accountStatus: employee.accountStatus } });
});

app.post("/api/admin/employee-approvals/:id/reject", authenticate, authorize("SUPER_ADMIN"), async (req: AuthRequest, res) => {
  const parsed = z.object({ reason: z.string().trim().min(3).max(500) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter a rejection reason of at least three characters." });
  const employee = await User.findOne({ _id: req.params.id, accountStatus: "PENDING_APPROVAL" });
  if (!employee) return res.status(404).json({ error: "Pending employee registration not found." });
  employee.accountStatus = "REJECTED";
  employee.active = false;
  employee.rejectedAt = new Date();
  employee.rejectedBy = new mongoose.Types.ObjectId(req.user!.id);
  employee.rejectionReason = parsed.data.reason;
  employee.authVersion = (employee.authVersion || 0) + 1;
  await employee.save();
  await Notification.updateOne(
    { recipient: employee._id, dedupeKey: `account-rejected:${employee.id}` },
    { $setOnInsert: { recipient: employee._id, dedupeKey: `account-rejected:${employee.id}`, type: "ACCOUNT_REJECTED", title: "Registration not approved", message: parsed.data.reason } },
    { upsert: true }
  );
  await AuditLog.create({ actor: req.user!.id, action: "REJECT_EMPLOYEE_REGISTRATION", entity: "User", entityId: employee._id, metadata: { reason: parsed.data.reason }, ip: req.ip });
  res.json({ ok: true });
});

app.post("/api/admin/employees/:id/suspend", authenticate, authorize("SUPER_ADMIN"), async (req: AuthRequest, res) => {
  const parsed = z.object({ reason: z.string().trim().min(3).max(500) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter a suspension reason." });
  const employee = await User.findById(req.params.id);
  if (!employee) return res.status(404).json({ error: "Employee not found." });
  if (employee.role === "SUPER_ADMIN") return res.status(400).json({ error: "A Super Admin account cannot be suspended through this endpoint." });
  employee.accountStatus = "SUSPENDED";
  employee.active = false;
  employee.suspendedAt = new Date();
  employee.suspendedBy = new mongoose.Types.ObjectId(req.user!.id);
  employee.authVersion = (employee.authVersion || 0) + 1;
  await employee.save();
  await Notification.updateOne(
    { recipient: employee._id, dedupeKey: `account-suspended:${employee.id}:${employee.authVersion}` },
    { $setOnInsert: { recipient: employee._id, dedupeKey: `account-suspended:${employee.id}:${employee.authVersion}`, type: "ACCOUNT_SUSPENDED", title: "Account suspended", message: parsed.data.reason } },
    { upsert: true }
  );
  await AuditLog.create({ actor: req.user!.id, action: "SUSPEND_EMPLOYEE", entity: "User", entityId: employee._id, metadata: { reason: parsed.data.reason }, ip: req.ip });
  res.json({ ok: true });
});

app.post("/api/admin/employees/:id/reactivate", authenticate, authorize("SUPER_ADMIN"), async (req: AuthRequest, res) => {
  const employee = await User.findById(req.params.id);
  if (!employee) return res.status(404).json({ error: "Employee not found." });
  if (employee.accountStatus !== "SUSPENDED" && employee.accountStatus !== "DEACTIVATED") {
    return res.status(409).json({ error: "Only suspended or deactivated accounts can be reactivated." });
  }
  employee.accountStatus = "ACTIVE";
  employee.active = true;
  employee.suspendedAt = undefined;
  employee.suspendedBy = undefined;
  employee.authVersion = (employee.authVersion || 0) + 1;
  await employee.save();
  await Notification.updateOne(
    { recipient: employee._id, dedupeKey: `account-reactivated:${employee.id}:${employee.authVersion}` },
    { $setOnInsert: { recipient: employee._id, dedupeKey: `account-reactivated:${employee.id}:${employee.authVersion}`, type: "ACCOUNT_REACTIVATED", title: "Account reactivated", message: "Your account is active again.", link: "/login" } },
    { upsert: true }
  );
  await AuditLog.create({ actor: req.user!.id, action: "REACTIVATE_EMPLOYEE", entity: "User", entityId: employee._id, ip: req.ip });
  res.json({ ok: true });
});

app.post("/api/employees/:id/reset-password", authenticate, authorize("SUPER_ADMIN"), passwordResetLimiter, async (req: AuthRequest, res) => {
  const parsed = z.object({ newPassword: z.string(), confirmPassword: z.string() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter a new password and matching confirmation." });
  if (!isStrongPassword(parsed.data.newPassword)) return res.status(400).json({ error: passwordSchemaMessage });
  if (parsed.data.newPassword !== parsed.data.confirmPassword) return res.status(400).json({ error: "Password and confirmation do not match." });
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ error: "Employee not found" });
  user.passwordHash = await hashPassword(parsed.data.newPassword);
  user.mustChangePassword = true;
  user.authVersion = (user.authVersion || 0) + 1;
  await user.save();
  await AuditLog.create({ actor: req.user!.id, action: "ADMIN_RESET_PASSWORD", entity: "User", entityId: user._id, ip: req.ip, metadata: { mustChangePassword: true } });
  res.json({ ok: true, message: "Password reset. The employee must change it at next login; existing sessions were revoked." });
});

app.post("/api/employees/:id/force-password-change", authenticate, authorize("SUPER_ADMIN"), async (req: AuthRequest, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ error: "Employee not found" });
  user.mustChangePassword = true;
  user.authVersion = (user.authVersion || 0) + 1;
  await user.save();
  await AuditLog.create({ actor: req.user!.id, action: "FORCE_PASSWORD_CHANGE", entity: "User", entityId: user._id, ip: req.ip });
  res.json({ ok: true, message: "Password change required at next login; existing sessions were revoked." });
});

app.get("/api/project-options", authenticate, async (req: AuthRequest, res) => {
  const employees = await User.find({ active: true, accountStatus: "ACTIVE" })
    .select("name email employeeId role department")
    .populate("department", "name")
    .sort({ name: 1 });
  res.json({
    employees,
    canAssignManager: canAssignProjectManager(req.user!.role),
    managerCandidates: employees.filter(employee => ["SUPER_ADMIN", "ADMIN_HR", "PROJECT_MANAGER"].includes(employee.role))
  });
});

app.get("/api/projects", authenticate, async (req: AuthRequest, res) => {
  const query = isWorkAdmin(req.user!.role) ? {} : {
    $or: [{ creator: req.user!.id }, { manager: req.user!.id }, { members: req.user!.id }]
  };
  res.json({
    projects: await Project.find(query)
      .populate("creator manager members", "name employeeId role")
      .sort({ updatedAt: -1 })
  });
});

app.get("/api/projects/discover", authenticate, async (req: AuthRequest, res) => {
  const projectFilter: Record<string, unknown> = {
    status: { $in: ["PLANNED", "ACTIVE"] },
    $nor: [{ creator: req.user!.id }, { manager: req.user!.id }, { members: req.user!.id }]
  };
  const projects = await Project.find(projectFilter)
    .select("name creator manager status priority")
    .populate("creator manager", "name employeeId")
    .sort({ createdAt: -1 })
    .limit(100);
  res.json({ projects });
});

app.post("/api/projects", authenticate, async (req: AuthRequest, res) => {
  const dateInput = z.string().refine(value => !Number.isNaN(Date.parse(value)));
  const parsed = z.object({
    name: z.string().trim().min(2).max(160),
    description: z.string().trim().max(4000).optional(),
    manager: z.string().optional(),
    members: z.array(z.string()).max(100).default([]),
    status: z.enum(["PLANNED", "ACTIVE", "ON_HOLD", "COMPLETED"]).optional(),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
    startDate: dateInput.optional(),
    deadline: dateInput.optional()
  }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter valid project details." });
  if (parsed.data.manager && !canAssignProjectManager(req.user!.role)) {
    return res.status(403).json({ error: "Project manager assignment requires an administrator." });
  }
  const memberIds = uniqueIds([...parsed.data.members, req.user!.id]);
  if (parsed.data.manager) memberIds.push(parsed.data.manager);
  if (!(await activeEmployees(memberIds))) return res.status(400).json({ error: "All project members must be active, approved employees." });
  let managerId: string | undefined;
  if (parsed.data.manager) {
    if (!mongoose.isValidObjectId(parsed.data.manager)) return res.status(400).json({ error: "Choose a valid project manager." });
    const manager = await User.findOne({
      _id: parsed.data.manager,
      active: true,
      accountStatus: "ACTIVE",
      role: { $in: ["SUPER_ADMIN", "ADMIN_HR", "PROJECT_MANAGER"] }
    }).select("_id");
    if (!manager) return res.status(400).json({ error: "The selected project manager must be an active administrator or Project Manager." });
    managerId = manager.id;
  }
  const project = await Project.create({
    name: parsed.data.name,
    description: parsed.data.description,
    creator: req.user!.id,
    creatorRole: "PROJECT_CREATOR",
    manager: managerId,
    managerAssignmentStatus: managerId ? "ASSIGNED" : "PENDING",
    members: memberIds,
    status: parsed.data.status,
    priority: parsed.data.priority,
    startDate: validDate(parsed.data.startDate),
    deadline: validDate(parsed.data.deadline)
  });
  await recordProjectActivity(project._id, req.user!.id, "PROJECT_CREATED", `${req.user!.name || "Employee"} created the project.`);
  audit(req, "CREATE_PROJECT", "Project", { id: project.id, managerId: managerId || null, managerAssignmentStatus: project.managerAssignmentStatus });
  for (const memberId of uniqueIds(memberIds.filter(id => id !== req.user!.id))) {
    await Notification.updateOne(
      { recipient: memberId, dedupeKey: `project-invited:${project.id}` },
      { $setOnInsert: { recipient: memberId, dedupeKey: `project-invited:${project.id}`, type: "PROJECT_INVITATION", title: "Added to a project", message: project.name, link: "/projects" } },
      { upsert: true }
    );
  }
  if (!managerId) {
    await notifyWorkAdmins("Project manager assignment needed", `${req.user!.name || "An employee"} created "${project.name}" without an assigned manager.`, `project-manager-assignment:${project.id}`, "/admin/project-work");
  }
  res.status(201).json({ project });
});

app.patch("/api/projects/:id", authenticate, async (req: AuthRequest, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid project ID." });
  const project = await Project.findById(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found." });
  if (!canManageProject(req.user!.role, req.user!.id, project)) return res.status(403).json({ error: "You cannot manage this project." });
  const dateInput = z.string().refine(value => !Number.isNaN(Date.parse(value)));
  const parsed = z.object({
    name: z.string().trim().min(2).max(160).optional(),
    description: z.string().trim().max(4000).optional(),
    manager: z.string().nullable().optional(),
    members: z.array(z.string()).max(100).optional(),
    status: z.enum(["PLANNED", "ACTIVE", "ON_HOLD", "COMPLETED"]).optional(),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
    startDate: dateInput.nullable().optional(),
    deadline: dateInput.nullable().optional(),
    progress: z.number().min(0).max(100).optional()
  }).strict().safeParse(req.body);
  if (!parsed.success || Object.keys(parsed.data || {}).length === 0) return res.status(400).json({ error: "Enter valid project changes." });
  const hasManagerUpdate = Object.prototype.hasOwnProperty.call(parsed.data, "manager");
  if (hasManagerUpdate && !canAssignProjectManager(req.user!.role)) return res.status(403).json({ error: "Project manager assignment requires an administrator." });
  const nextManager = parsed.data.manager || undefined;
  if (nextManager) {
    if (!mongoose.isValidObjectId(nextManager)) return res.status(400).json({ error: "Choose a valid project manager." });
    const manager = await User.findOne({
      _id: nextManager,
      active: true,
      accountStatus: "ACTIVE",
      role: { $in: ["SUPER_ADMIN", "ADMIN_HR", "PROJECT_MANAGER"] }
    }).select("_id");
    if (!manager) return res.status(400).json({ error: "The selected project manager must be an active administrator or Project Manager." });
  }
  const nextMembers = parsed.data.members ? uniqueIds(parsed.data.members) : project.members.map((value: mongoose.Types.ObjectId) => value.toString());
  if (nextManager) nextMembers.push(nextManager);
  const dedupedMembers = uniqueIds(nextMembers);
  const previousMembers = new Set(project.members.map((value: mongoose.Types.ObjectId) => value.toString()));
  if (parsed.data.members !== undefined && !(await activeEmployees(dedupedMembers))) return res.status(400).json({ error: "All project members must be active, approved employees." });
  if (parsed.data.name !== undefined) project.name = parsed.data.name;
  if (parsed.data.description !== undefined) project.description = parsed.data.description;
  if (parsed.data.members !== undefined || hasManagerUpdate) project.members = dedupedMembers.map(id => new mongoose.Types.ObjectId(id));
  if (parsed.data.status !== undefined) project.status = parsed.data.status;
  if (parsed.data.priority !== undefined) project.priority = parsed.data.priority;
  if (parsed.data.progress !== undefined) project.progress = parsed.data.progress;
  if (parsed.data.startDate !== undefined) project.startDate = parsed.data.startDate ? validDate(parsed.data.startDate) : undefined;
  if (parsed.data.deadline !== undefined) project.deadline = parsed.data.deadline ? validDate(parsed.data.deadline) : undefined;
  const previousManager = project.manager?.toString() || "";
  if (hasManagerUpdate) {
    project.manager = nextManager ? new mongoose.Types.ObjectId(nextManager) : undefined;
    project.managerAssignmentStatus = nextManager ? "ASSIGNED" : "PENDING";
  }
  await project.save();
  await recordProjectActivity(project._id, req.user!.id, "PROJECT_UPDATED", "Project details or team membership updated.");
  if (parsed.data.members !== undefined) {
    for (const memberId of dedupedMembers) {
      if (memberId === req.user!.id || previousMembers.has(memberId)) continue;
      await Notification.updateOne(
        { recipient: memberId, dedupeKey: `project-invited:${project.id}:${memberId}` },
        { $setOnInsert: { recipient: memberId, dedupeKey: `project-invited:${project.id}:${memberId}`, type: "PROJECT_INVITATION", title: "Added to a project", message: project.name, link: "/projects" } },
        { upsert: true }
      );
    }
  }
  if (hasManagerUpdate && previousManager !== (nextManager || "")) {
    await recordProjectActivity(project._id, req.user!.id, nextManager ? "PROJECT_MANAGER_ASSIGNED" : "PROJECT_MANAGER_UNASSIGNED", nextManager ? "A project manager was assigned." : "Project manager assignment was removed.", { managerId: nextManager || null });
    await AuditLog.create({ actor: req.user!.id, action: "PROJECT_MANAGER_ASSIGNMENT", entity: "Project", entityId: project._id, metadata: { from: previousManager || null, to: nextManager || null }, ip: req.ip });
    if (nextManager) {
      await Notification.updateOne(
        { recipient: nextManager, dedupeKey: `project-manager-assigned:${project.id}:${nextManager}` },
        { $setOnInsert: { recipient: nextManager, dedupeKey: `project-manager-assigned:${project.id}:${nextManager}`, type: "PROJECT_MANAGER_ASSIGNED", title: "Assigned as Project Manager", message: project.name, link: "/projects" } },
        { upsert: true }
      );
    }
    if (!nextManager) await notifyWorkAdmins("Project manager assignment needed", `Project "${project.name}" needs a project manager.`, `project-manager-assignment:${project.id}`, "/admin/project-work");
  }
  if (parsed.data.members !== undefined) audit(req, "PROJECT_TEAM_UPDATED", "Project", { id: project.id, memberIds: dedupedMembers });
  res.json({ project });
});

app.post("/api/projects/:id/join", authenticate, async (req: AuthRequest, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid project ID." });
  const project = await Project.findById(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found." });
  if (!["PLANNED", "ACTIVE"].includes(project.status)) return res.status(409).json({ error: "Only planned or active projects can be joined." });
  if (canAccessProject(req.user!.role, req.user!.id, project)) return res.json({ project });
  project.members.push(new mongoose.Types.ObjectId(req.user!.id));
  await project.save();
  await recordProjectActivity(project._id, req.user!.id, "PROJECT_MEMBER_JOINED", `${req.user!.name || "Employee"} joined the project.`);
  audit(req, "PROJECT_MEMBER_JOINED", "Project", { id: project.id });
  res.json({ project });
});

app.get("/api/projects/:id/activity", authenticate, async (req: AuthRequest, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid project ID." });
  const project = await Project.findById(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found." });
  if (!canAccessProject(req.user!.role, req.user!.id, project)) return res.status(403).json({ error: "You cannot view this project." });
  const activity = await ProjectActivity.find({ project: project._id }).populate("actor", "name employeeId role").sort({ createdAt: -1 }).limit(100);
  res.json({ activity });
});

app.get("/api/tasks", authenticate, async (req: AuthRequest, res) => {
  const projectIds = isWorkAdmin(req.user!.role) ? undefined : await Project.find({
    $or: [{ creator: req.user!.id }, { manager: req.user!.id }, { members: req.user!.id }]
  }).distinct("_id");
  const query = projectIds ? { project: { $in: projectIds } } : {};
  res.json({
    tasks: await Task.find(query)
      .populate("project assignees creator parentTask", "name title employeeId")
      .sort({ deadline: 1, createdAt: -1 })
  });
});

app.post("/api/tasks", authenticate, async (req: AuthRequest, res) => {
  const dateInput = z.string().refine(value => !Number.isNaN(Date.parse(value)));
  const parsed = z.object({
    project: z.string(),
    title: z.string().trim().min(2).max(200),
    description: z.string().trim().max(4000).optional(),
    parentTask: z.string().optional(),
    assignees: z.array(z.string()).max(100).default([]),
    status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "BLOCKED"]).optional(),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
    startDate: dateInput.optional(),
    deadline: dateInput.optional(),
    dueDate: dateInput.optional(),
    completionPercentage: z.number().min(0).max(100).optional(),
    attachments: z.array(z.string().url().max(2048).refine(value => new URL(value).protocol === "https:")).max(10).default([])
  }).strict().safeParse(req.body);
  if (!parsed.success || !mongoose.isValidObjectId(parsed.data?.project || "")) return res.status(400).json({ error: "Enter valid task details." });
  if (parsed.data.deadline && parsed.data.dueDate) return res.status(400).json({ error: "Provide either deadline or dueDate, not both." });
  const project = await Project.findById(parsed.data.project);
  if (!project) return res.status(404).json({ error: "Project not found." });
  if (!canAccessProject(req.user!.role, req.user!.id, project)) return res.status(403).json({ error: "Join the project before creating tasks." });
  if (parsed.data.parentTask) {
    if (!mongoose.isValidObjectId(parsed.data.parentTask)) return res.status(400).json({ error: "Invalid parent task." });
    const parent = await Task.findOne({ _id: parsed.data.parentTask, project: project._id }).select("_id");
    if (!parent) return res.status(400).json({ error: "A subtask must belong to the same project as its parent task." });
  }
  const assigneeIds = uniqueIds(parsed.data.assignees);
  if (!(await activeEmployees(assigneeIds))) return res.status(400).json({ error: "Assignees must be active, approved employees." });
  if (assigneeIds.some(id => !canAccessProject("EMPLOYEE", id, project))) {
    return res.status(400).json({ error: "Every assignee must have access to the selected project." });
  }
  const task = await Task.create({
    project: project._id,
    creator: req.user!.id,
    parentTask: parsed.data.parentTask,
    title: parsed.data.title,
    description: parsed.data.description,
    assignees: assigneeIds,
    status: parsed.data.status,
    priority: parsed.data.priority,
    startDate: validDate(parsed.data.startDate),
    deadline: validDate(parsed.data.dueDate || parsed.data.deadline),
    completionPercentage: parsed.data.completionPercentage,
    attachments: parsed.data.attachments
  });
  for (const assignee of assigneeIds) {
    await Notification.updateOne(
      { recipient: assignee, dedupeKey: `task-assigned:${task.id}` },
      { $setOnInsert: { recipient: assignee, dedupeKey: `task-assigned:${task.id}`, type: "TASK_ASSIGNED", title: "New task assigned", message: parsed.data.title, link: "/my-tasks" } },
      { upsert: true }
    );
  }
  await AuditLog.create({ actor: req.user!.id, action: "CREATE_TASK", entity: "Task", entityId: task._id, metadata: { projectId: project.id, assigneeIds }, ip: req.ip });
  res.status(201).json({ task });
});

app.patch("/api/tasks/:id", authenticate, async (req: AuthRequest, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid task ID." });
  const task = await Task.findById(req.params.id);
  if (!task) return res.status(404).json({ error: "Task not found." });
  const project = await Project.findById(task.project);
  if (!project) return res.status(404).json({ error: "Task project not found." });
  if (!canAccessProject(req.user!.role, req.user!.id, project) || !canUpdateTask(req.user!.role, req.user!.id, task, project)) {
    return res.status(403).json({ error: "You cannot update this task." });
  }
  const dateInput = z.string().refine(value => !Number.isNaN(Date.parse(value)));
  const parsed = z.object({
    title: z.string().trim().min(2).max(200).optional(),
    description: z.string().trim().max(4000).optional(),
    assignees: z.array(z.string()).max(100).optional(),
    status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "BLOCKED"]).optional(),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
    startDate: dateInput.nullable().optional(),
    deadline: dateInput.nullable().optional(),
    dueDate: dateInput.nullable().optional(),
    completionPercentage: z.number().min(0).max(100).optional(),
    attachments: z.array(z.string().url().max(2048).refine(value => new URL(value).protocol === "https:")).max(10).optional()
  }).strict().safeParse(req.body);
  if (!parsed.success || Object.keys(parsed.data || {}).length === 0) return res.status(400).json({ error: "Enter valid task changes." });
  if (parsed.data.deadline !== undefined && parsed.data.dueDate !== undefined) return res.status(400).json({ error: "Provide either deadline or dueDate, not both." });
  const previousAssignees = new Set(task.assignees.map((id: mongoose.Types.ObjectId) => id.toString()));
  const managerFields = [  "title", "description", "assignees", "priority", "startDate", "deadline", "dueDate", "attachments"];
  if (managerFields.some(field => Object.prototype.hasOwnProperty.call(parsed.data, field)) && !canManageTask(req.user!.role, req.user!.id, task, project)) {
    return res.status(403).json({ error: "Only the task creator, project manager, or administrator can change task details and assignments." });
  }
  if (parsed.data.assignees) {
    const assigneeIds = uniqueIds(parsed.data.assignees);
    if (!(await activeEmployees(assigneeIds)) || assigneeIds.some(id => !canAccessProject("EMPLOYEE", id, project))) {
      return res.status(400).json({ error: "Assignees must be active employees with access to this project." });
    }
    task.assignees = assigneeIds.map(id => new mongoose.Types.ObjectId(id));
  }
  if (parsed.data.title !== undefined) task.title = parsed.data.title;
  if (parsed.data.description !== undefined) task.description = parsed.data.description;
  if (parsed.data.priority !== undefined) task.priority = parsed.data.priority;
  if (parsed.data.status !== undefined) task.status = parsed.data.status;
  if (parsed.data.startDate !== undefined) task.startDate = parsed.data.startDate ? validDate(parsed.data.startDate) : undefined;
  const taskDueDate = parsed.data.dueDate !== undefined ? parsed.data.dueDate : parsed.data.deadline;
  if (taskDueDate !== undefined) task.deadline = taskDueDate ? validDate(taskDueDate) : undefined;
  if (parsed.data.completionPercentage !== undefined) task.completionPercentage = parsed.data.completionPercentage;
  if (parsed.data.attachments !== undefined) task.attachments = parsed.data.attachments;
  if (task.status === "COMPLETED") task.completionPercentage = 100;
  await task.save();
  if (parsed.data.assignees) {
    const assignmentVersion = task.updatedAt?.getTime() || Date.now();
    for (const assigneeId of uniqueIds(parsed.data.assignees).filter(id => !previousAssignees.has(id))) {
      const dedupeKey = `task-assignment:${task.id}:${assigneeId}:${assignmentVersion}`;
      await Notification.updateOne(
        { recipient: assigneeId, dedupeKey },
        { $setOnInsert: { recipient: assigneeId, dedupeKey, type: "TASK_ASSIGNED", title: "Task assignment updated", message: task.title, link: "/my-tasks" } },
        { upsert: true }
      );
    }
  }
  await AuditLog.create({
    actor: req.user!.id,
    action: parsed.data.assignees ? "TASK_ASSIGNMENT_UPDATED" : "UPDATE_TASK",
    entity: "Task",
    entityId: task._id,
    metadata: { projectId: project.id, status: task.status, completionPercentage: task.completionPercentage },
    ip: req.ip
  });
  res.json({ task });
});

app.get("/api/tasks/:id/comments", authenticate, async (req: AuthRequest, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid task ID." });
  const task = await Task.findById(req.params.id);
  if (!task) return res.status(404).json({ error: "Task not found." });
  const project = await Project.findById(task.project);
  if (!project || !canAccessProject(req.user!.role, req.user!.id, project)) return res.status(403).json({ error: "You cannot access this task." });
  const comments = await TaskComment.find({ task: task._id }).populate("author", "name employeeId role").sort({ createdAt: 1 });
  res.json({ comments });
});

app.post("/api/tasks/:id/comments", authenticate, async (req: AuthRequest, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid task ID." });
  const parsed = z.object({ body: z.string().trim().min(1).max(2000) }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter a comment of up to 2,000 characters." });
  const task = await Task.findById(req.params.id);
  if (!task) return res.status(404).json({ error: "Task not found." });
  const project = await Project.findById(task.project);
  if (!project || !canAccessProject(req.user!.role, req.user!.id, project)) return res.status(403).json({ error: "You cannot comment on this task." });
  const comment = await TaskComment.create({ task: task._id, author: req.user!.id, body: parsed.data.body });
  await AuditLog.create({ actor: req.user!.id, action: "TASK_COMMENT_ADDED", entity: "Task", entityId: task._id, metadata: { projectId: project.id }, ip: req.ip });
  res.status(201).json({ comment: await comment.populate("author", "name employeeId role") });
});

app.get("/api/admin/project-work", authenticate, authorize("SUPER_ADMIN", "ADMIN_HR"), async (req: AuthRequest, res) => {
  const query = z.object({
    creator: z.string().optional(),
    manager: z.string().optional(),
    department: z.string().optional(),
    employee: z.string().optional(),
    project: z.string().optional(),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
    projectStatus: z.enum(["PLANNED", "ACTIVE", "ON_HOLD", "COMPLETED"]).optional(),
    taskStatus: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "BLOCKED"]).optional()
  }).safeParse(req.query);
  if (!query.success) return res.status(400).json({ error: "Invalid work filters." });
  const filters = query.data;
  for (const [label, value] of Object.entries({
    creator: filters.creator,
    manager: filters.manager,
    department: filters.department,
    employee: filters.employee,
    project: filters.project
  })) {
    if (value && !mongoose.isValidObjectId(value)) return res.status(400).json({ error: `Invalid ${label} filter.` });
  }
  const departmentMembers = filters.department && mongoose.isValidObjectId(filters.department)
    ? await User.find({ department: filters.department, active: true, accountStatus: "ACTIVE" }).distinct("_id")
    : undefined;
  const projectQuery: Record<string, unknown> = {};
  if (filters.creator) projectQuery.creator = filters.creator;
  if (filters.manager) projectQuery.manager = filters.manager;
  if (filters.project) projectQuery._id = filters.project;
  if (departmentMembers) projectQuery.$or = [
    { creator: { $in: departmentMembers } }, { manager: { $in: departmentMembers } }, { members: { $in: departmentMembers } }
  ];
  if (filters.priority) projectQuery.priority = filters.priority;
  if (filters.projectStatus) projectQuery.status = filters.projectStatus;
  const projects = await Project.find(projectQuery).populate("creator manager members", "name employeeId role department").sort({ updatedAt: -1 }).limit(200);
  const taskQuery: Record<string, unknown> = { project: { $in: projects.map(project => project._id) } };
  if (filters.employee) taskQuery.assignees = filters.employee;
  if (filters.priority) taskQuery.priority = filters.priority;
  if (filters.taskStatus) taskQuery.status = filters.taskStatus;
  const tasks = await Task.find(taskQuery).populate("project creator assignees", "name employeeId role").sort({ updatedAt: -1 }).limit(500);
  const workload = await Task.aggregate([
    { $match: { project: { $in: projects.map(project => project._id) }, status: { $ne: "COMPLETED" }, ...(filters.employee ? { assignees: new mongoose.Types.ObjectId(filters.employee) } : {}) } },
    { $unwind: "$assignees" },
    { $group: { _id: "$assignees", assignedTasks: { $sum: 1 }, overdueTasks: { $sum: { $cond: [{ $and: [{ $ne: ["$deadline", null] }, { $lt: ["$deadline", new Date()] }] }, 1, 0] } } } },
    { $sort: { assignedTasks: -1 } },
    { $limit: 100 }
  ]);
  const workloadEmployees = await User.find({ _id: { $in: workload.map(item => item._id) } }).select("name employeeId");
  const workloadById = new Map(workloadEmployees.map(employee => [employee.id, employee]));
  const workloadWithEmployees = workload.map(item => ({
    ...item,
    _id: workloadById.get(item._id.toString()) || item._id
  }));
  const projectIds = projects.map(project => project._id);
  const [projectActivity, taskActivity, projectsCreatedByEmployees, pendingManagerAssignments] = await Promise.all([
    ProjectActivity.find({ project: { $in: projectIds } }).populate("actor", "name employeeId").populate("project", "name").sort({ createdAt: -1 }).limit(50),
    AuditLog.find({ entity: "Task", action: { $in: ["CREATE_TASK", "UPDATE_TASK", "TASK_ASSIGNMENT_UPDATED", "TASK_COMMENT_ADDED"] }, entityId: { $in: tasks.map(task => task._id) } }).populate("actor", "name employeeId").sort({ createdAt: -1 }).limit(50),
    Project.countDocuments({ ...projectQuery, creator: { $exists: true } }),
    Project.countDocuments({ ...projectQuery, managerAssignmentStatus: "PENDING" })
  ]);
  const taskNames = new Map(tasks.map(task => [task.id, task.title]));
  const taskActivityWithNames = taskActivity.map(item => ({
    ...item.toObject(),
    taskTitle: taskNames.get(item.entityId?.toString() || "") || "Task"
  }));
  res.json({
    allProjects: await Project.countDocuments(),
    allTasks: await Task.countDocuments(),
    projectsCreatedByEmployees,
    pendingManagerAssignments,
    projects,
    tasks,
    workload: workloadWithEmployees,
    projectActivity,
    taskActivity: taskActivityWithNames
  });
});

app.get("/api/daily-reports", authenticate, async (req: AuthRequest, res) => {
  const query: any = ["SUPER_ADMIN", "ADMIN_HR", "PROJECT_MANAGER"].includes(req.user!.role) ? {} : { employee: req.user!.id };
  res.json({ reports: await DailyReport.find(query).populate("employee", "name employeeId").sort({ workDate: -1 }).limit(100) });
});
app.post("/api/daily-reports", authenticate, async (req: AuthRequest, res) => {
  const entrySchema = z.object({
    project: z.string().optional(), task: z.string().optional(), taskTitle: z.string().min(1),
    workDescription: z.string().optional(), status: z.enum(["COMPLETED", "IN_PROGRESS", "PENDING", "BLOCKED"]),
    completionPercentage: z.number().min(0).max(100).default(0),
    incompleteDescription: z.string().optional(), incompleteReason: z.string().optional(),
    blockers: z.string().optional(), tomorrowPlan: z.string().optional(), isCarryForward: z.boolean().optional()
  });
  const parsed = z.object({ workDate: z.string(), status: z.enum(["DRAFT", "SUBMITTED"]), entries: z.array(entrySchema).min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "A report needs at least one task entry" });
  for (const entry of parsed.data.entries) {
    if (entry.status !== "COMPLETED" && !entry.incompleteReason?.trim()) return res.status(400).json({ error: `A reason is required for incomplete task: ${entry.taskTitle}` });
  }
  const workDate = new Date(parsed.data.workDate + "T00:00:00Z");
  const existing = await DailyReport.findOne({ employee: req.user!.id, workDate });
  if (existing?.status === "SUBMITTED" && parsed.data.status === "SUBMITTED") return res.status(409).json({ error: "A submitted report already exists for this date" });

  const report = existing || new DailyReport({ employee: req.user!.id, workDate });
  if (existing) report.changeHistory.push({ at: new Date(), changes: req.body });
  report.status = parsed.data.status;
  report.entries = parsed.data.entries as any;
  if (parsed.data.status === "SUBMITTED") report.submittedAt = new Date();
  await report.save();

  if (parsed.data.status === "SUBMITTED") {
    for (const entry of parsed.data.entries) {
      if (entry.task) {
        await Task.findByIdAndUpdate(entry.task, {
          status: entry.status,
          completionPercentage: entry.completionPercentage
        });
      }
      if (entry.task && entry.status !== "COMPLETED") {
        const original = await Task.findById(entry.task);
        if (original) {
          const rootId = original.originalTask || original._id;
          const duplicate = await Task.findOne({ originalTask: rootId, assignees: req.user!.id, status: { $ne: "COMPLETED" }, createdAt: { $gte: workDate } });
          if (!duplicate) {
            await Task.create({
              project: original.project,
              title: original.title,
              description: original.description,
              assignees: original.assignees,
              status: entry.status,
              priority: original.priority,
              deadline: original.deadline,
              completionPercentage: entry.completionPercentage,
              carryForwardFrom: original._id,
              originalTask: rootId,
              carryForwardCount: (original.carryForwardCount || 0) + 1,
              carryForwardHistory: [{ date: workDate, reason: entry.incompleteReason, reportId: report.id }]
            });
          }
          await Notification.updateOne(
            { recipient: req.user!.id, dedupeKey: `carry-forward:${rootId}:${parsed.data.workDate}` },
            { $setOnInsert: { recipient: req.user!.id, dedupeKey: `carry-forward:${rootId}:${parsed.data.workDate}`, type: "TASK_CARRIED_FORWARD", title: "Task carried forward", message: original.title, link: "/my-tasks" } },
            { upsert: true }
          );
        }
      }
    }
  }
  audit(req, parsed.data.status === "SUBMITTED" ? "SUBMIT_DAILY_REPORT" : "SAVE_DAILY_REPORT_DRAFT", "DailyReport", { id: report.id });
  res.status(existing ? 200 : 201).json({ report });
});

app.post("/api/attendance/check-in", authenticate, async (req: AuthRequest, res) => {
  const today = indiaDateString();
  const existing = await Attendance.findOne({ employee: req.user!.id, date: today });
  if (existing?.checkIn) return res.status(409).json({ error: "Already checked in today" });
  const setting = await CompanySettings.findOne({ key: "workLocation" });
  const workLocation = setting?.value || "WORK_FROM_HOME";
  const attendance = await Attendance.findOneAndUpdate(
    { employee: req.user!.id, date: today },
    { $set: { checkIn: new Date(), status: "FULL_DAY", workLocation } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  res.json({ attendance });
});
app.post("/api/attendance/check-out", authenticate, async (req: AuthRequest, res) => {
  const today = indiaDateString();
  const attendance = await Attendance.findOne({ employee: req.user!.id, date: today });
  if (!attendance?.checkIn) return res.status(400).json({ error: "Check-in required before check-out" });
  if (attendance.checkOut) return res.status(409).json({ error: "Already checked out today" });
  const checkOut = new Date();
  attendance.checkOut = checkOut;
  attendance.workingMinutes = Math.max(0, Math.round((checkOut.getTime() - attendance.checkIn.getTime()) / 60000));
  await attendance.save();
  res.json({ attendance });
});
app.get("/api/attendance", authenticate, async (req: AuthRequest, res) => {
  const query: any = ["SUPER_ADMIN", "ADMIN_HR"].includes(req.user!.role) ? {} : { employee: req.user!.id };
  if (typeof req.query.month === "string") query.date = { $regex: `^${req.query.month}` };
  const limit = Math.min(500, Math.max(1, Number(req.query.limit || 100)));
  const page = Math.max(1, Number(req.query.page || 1));
  const [attendance, total] = await Promise.all([
    Attendance.find(query).populate("employee", "name employeeId").sort({ date: -1 }).skip((page - 1) * limit).limit(limit),
    Attendance.countDocuments(query)
  ]);
  res.json({ attendance, page, total, pages: Math.ceil(total / limit) });
});
app.patch("/api/attendance/:id", authenticate, authorize("SUPER_ADMIN", "ADMIN_HR"), async (req: AuthRequest, res) => {
  const parsed = z.object({
    checkIn: z.string().datetime().nullable().optional(),
    checkOut: z.string().datetime().nullable().optional(),
    status: z.enum(["FULL_DAY", "HALF_DAY", "ABSENT", "LEAVE", "WEEKEND"]).optional(),
    workLocation: z.enum(["WORK_FROM_HOME", "HYBRID", "OFFICE"]).optional(),
    correctionReason: z.string().min(3)
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Provide a valid correction and reason" });
  const attendance = await Attendance.findById(req.params.id);
  if (!attendance) return res.status(404).json({ error: "Attendance record not found" });
  const checkIn = parsed.data.checkIn !== undefined ? (parsed.data.checkIn ? new Date(parsed.data.checkIn) : undefined) : attendance.checkIn;
  const checkOut = parsed.data.checkOut !== undefined ? (parsed.data.checkOut ? new Date(parsed.data.checkOut) : undefined) : attendance.checkOut;
  if (checkOut && !checkIn) return res.status(400).json({ error: "Check-in is required before check-out" });
  if (checkIn && checkOut && checkOut < checkIn) return res.status(400).json({ error: "Check-out cannot be before check-in" });
  if (parsed.data.checkIn !== undefined) attendance.checkIn = checkIn;
  if (parsed.data.checkOut !== undefined) attendance.checkOut = checkOut;
  if (parsed.data.status) attendance.status = parsed.data.status;
  if (parsed.data.workLocation) attendance.workLocation = parsed.data.workLocation;
  attendance.correctionReason = parsed.data.correctionReason;
  attendance.correctedBy = new mongoose.Types.ObjectId(req.user!.id);
  attendance.workingMinutes = attendance.checkIn && attendance.checkOut
    ? Math.max(0, Math.round((attendance.checkOut.getTime() - attendance.checkIn.getTime()) / 60000))
    : 0;
  await attendance.save();
  await AuditLog.create({ actor: req.user!.id, action: "CORRECT_ATTENDANCE", entity: "Attendance", entityId: attendance._id, metadata: { reason: parsed.data.correctionReason }, ip: req.ip });
  res.json({ attendance });
});
app.get("/api/admin/settings/work-location", authenticate, authorize("SUPER_ADMIN", "ADMIN_HR"), async (_req, res) => {
  const setting = await CompanySettings.findOne({ key: "workLocation" });
  res.json({ workLocation: setting?.value || "WORK_FROM_HOME" });
});
app.put("/api/admin/settings/work-location", authenticate, authorize("SUPER_ADMIN", "ADMIN_HR"), async (req: AuthRequest, res) => {
  const parsed = z.object({ workLocation: z.enum(["WORK_FROM_HOME", "HYBRID", "OFFICE"]) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Choose a supported work location" });
  await CompanySettings.findOneAndUpdate({ key: "workLocation" }, { $set: { value: parsed.data.workLocation } }, { upsert: true, new: true });
  await AuditLog.create({ actor: req.user!.id, action: "UPDATE_WORK_LOCATION", entity: "CompanySettings", metadata: { workLocation: parsed.data.workLocation }, ip: req.ip });
  res.json({ workLocation: parsed.data.workLocation });
});

app.get("/api/leaves", authenticate, async (req: AuthRequest, res) => {
  const query: any = ["SUPER_ADMIN", "ADMIN_HR", "PROJECT_MANAGER"].includes(req.user!.role) ? {} : { employee: req.user!.id };
  res.json({ leaves: await LeaveRequest.find(query).populate("employee reviewedBy", "name employeeId").sort({ createdAt: -1 }) });
});
app.post("/api/leaves", authenticate, async (req: AuthRequest, res) => {
  const parsed = z.object({ category: z.enum(["CASUAL", "SICK", "EARNED", "UNPAID", "OTHER"]), startDate: z.string(), endDate: z.string(), reason: z.string().min(3), documents: z.array(z.string()).optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid leave application" });
  const start = new Date(parsed.data.startDate);
  const end = new Date(parsed.data.endDate);
  if (end < start) return res.status(400).json({ error: "End date cannot be before start date" });
  const overlap = await LeaveRequest.findOne({ employee: req.user!.id, status: { $ne: "REJECTED" }, startDate: { $lte: end }, endDate: { $gte: start } });
  if (overlap) return res.status(409).json({ error: "Leave overlaps an existing application" });
  const leave = await LeaveRequest.create({ ...parsed.data, employee: req.user!.id });
  await Notification.create({ recipient: req.user!.id, type: "LEAVE_SUBMITTED", title: "Leave application submitted", message: `${parsed.data.category} leave pending review`, link: "/leaves", dedupeKey: `leave-submitted:${leave.id}` });
  res.status(201).json({ leave });
});
app.patch("/api/leaves/:id/review", authenticate, authorize("SUPER_ADMIN", "ADMIN_HR", "PROJECT_MANAGER"), async (req: AuthRequest, res) => {
  const parsed = z.object({ status: z.enum(["APPROVED", "REJECTED"]), rejectionReason: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid review" });
  if (parsed.data.status === "REJECTED" && !parsed.data.rejectionReason) return res.status(400).json({ error: "A rejection reason is required" });
  const leave = await LeaveRequest.findByIdAndUpdate(req.params.id, { status: parsed.data.status, rejectionReason: parsed.data.rejectionReason, reviewedBy: req.user!.id }, { new: true });
  if (!leave) return res.status(404).json({ error: "Leave not found" });
  await Notification.create({ recipient: leave.employee, type: `LEAVE_${parsed.data.status}`, title: `Leave ${parsed.data.status.toLowerCase()}`, message: parsed.data.rejectionReason || "Your leave application was reviewed", link: "/leaves", dedupeKey: `leave-review:${leave.id}` });
  res.json({ leave });
});

app.get("/api/notifications", authenticate, async (req: AuthRequest, res) => res.json({ notifications: await Notification.find({ recipient: req.user!.id }).sort({ createdAt: -1 }).limit(100) }));
app.post("/api/notifications/read-all", authenticate, async (req: AuthRequest, res) => {
  await Notification.updateMany({ recipient: req.user!.id, read: false }, { $set: { read: true } });
  res.json({ ok: true });
});

app.get("/api/events", authenticate, async (_req, res) => res.json({ events: await Event.find().sort({ start: 1 }) }));
app.post("/api/events", authenticate, authorize("SUPER_ADMIN", "ADMIN_HR", "PROJECT_MANAGER"), async (req: AuthRequest, res) => {
  const parsed = z.object({ title: z.string().min(2), description: z.string().optional(), start: z.string(), end: z.string(), type: z.enum(["MEETING", "HOLIDAY", "DEADLINE", "LEAVE", "ANNOUNCEMENT"]).optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid event" });
  res.status(201).json({ event: await Event.create({ ...parsed.data, createdBy: req.user!.id }) });
});

app.get("/api/announcements", authenticate, async (_req, res) => res.json({ announcements: await Announcement.find({ published: true }).populate("author", "name").sort({ createdAt: -1 }) }));
app.post("/api/announcements", authenticate, authorize("SUPER_ADMIN", "ADMIN_HR"), async (req: AuthRequest, res) => {
  const parsed = z.object({ title: z.string().min(2), body: z.string().min(2) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid announcement" });
  res.status(201).json({ announcement: await Announcement.create({ ...parsed.data, author: req.user!.id }) });
});

app.get("/api/conversations/employee-options", authenticate, async (req: AuthRequest, res) => {
  const employees = await User.find({
    _id: { $ne: req.user!.id },
    active: true,
    accountStatus: "ACTIVE"
  }).select("name employeeId role").sort({ name: 1 });
  res.json({ employees });
});

app.get("/api/conversations", authenticate, async (req: AuthRequest, res) => {
  const conversations = await Conversation.find({
    $or: [{ members: req.user!.id }, { type: "GENERAL" }]
  }).populate("members", "name employeeId").sort({ updatedAt: -1 });
  res.json({ conversations });
});

app.post("/api/conversations", authenticate, async (req: AuthRequest, res) => {
  const parsed = startDirectConversationSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Choose an active employee to start a chat." });
  if (parsed.data.employeeId === req.user!.id) return res.status(400).json({ error: "You cannot start a chat with yourself." });

  const employee = await User.findOne({
    _id: parsed.data.employeeId,
    active: true,
    accountStatus: "ACTIVE"
  }).select("_id");
  if (!employee) return res.status(404).json({ error: "That employee is no longer active." });

  const members = [req.user!.id, employee.id];
  const directKey = directConversationKey(req.user!.id, employee.id);
  let conversation = await Conversation.findOne({ type: "DIRECT", members: { $all: members, $size: 2 } });
  let created = false;

  if (!conversation) {
    try {
      conversation = await Conversation.findOneAndUpdate(
        { type: "DIRECT", directKey },
        { $setOnInsert: { type: "DIRECT", directKey, members } },
        { new: true, upsert: true }
      );
      created = true;
    } catch (error) {
      if (!(error instanceof Error) || !("code" in error) || error.code !== 11000) throw error;
      conversation = await Conversation.findOne({ type: "DIRECT", directKey });
      if (!conversation) throw error;
    }
  }

  await conversation.populate("members", "name employeeId");
  res.status(created ? 201 : 200).json({ conversation });
});

app.post("/api/conversations/:id/messages", authenticate, async (req: AuthRequest, res) => {
  const conversation = await Conversation.findById(req.params.id);
  if (!conversation || (conversation.type !== "GENERAL" && !conversation.members.some((id: any) => id.toString() === req.user!.id))) return res.status(403).json({ error: "Conversation membership required" });
  const parsed = z.object({ text: z.string().trim().min(1).max(4000), replyTo: z.string().optional() }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Message cannot be empty" });
  const message = await Message.create({ conversation: conversation.id, sender: req.user!.id, ...parsed.data });
  const populatedMessage = await message.populate("sender", "name employeeId");
  await Conversation.updateOne({ _id: conversation.id }, { $set: { updatedAt: message.createdAt } });
  io.to(conversation.id).emit("message:new", { conversationId: conversation.id, message: populatedMessage });
  res.status(201).json({ message: populatedMessage });
});
app.get("/api/conversations/:id/messages", authenticate, async (req: AuthRequest, res) => {
  const conversation = await Conversation.findById(req.params.id);
  if (!conversation || (conversation.type !== "GENERAL" && !conversation.members.some((id: any) => id.toString() === req.user!.id))) return res.status(403).json({ error: "Conversation membership required" });
  res.json({ messages: await Message.find({ conversation: conversation.id }).populate("sender", "name employeeId").sort({ createdAt: 1 }).limit(100) });
});

class DocumentRequestError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

function documentUser(req: AuthRequest) {
  return {
    id: req.user!.id,
    role: req.user!.role,
    department: req.user!.department
  };
}

function documentActivity(documentId: unknown, req: AuthRequest, action: string, description?: string, metadata?: Record<string, unknown>) {
  return DocumentActivity.create({
    documentId,
    employeeId: req.user!.id,
    employeeName: req.user!.name || "Employee",
    action,
    timestamp: new Date(),
    description,
    metadata
  });
}

function sendCloudinaryError(res: import("express").Response, error: unknown) {
  const message = error instanceof Error ? error.message : "";
  const isConfigurationError = message.startsWith("Configure CLOUDINARY_");
  return res.status(isConfigurationError ? 503 : 502).json({
    error: isConfigurationError ? message : "Cloudinary could not complete the document operation. Please try again."
  });
}

async function validateDocumentAccessSettings(input: {
  accessLevel: typeof documentAccessLevels[number];
  departmentId?: string;
  projectId?: string;
  allowedEmployees?: string[];
}, user: ReturnType<typeof documentUser>) {
  const isAdmin = user.role === "SUPER_ADMIN" || user.role === "ADMIN_HR";
  if (input.accessLevel === "SUPER_ADMIN_ONLY" && user.role !== "SUPER_ADMIN") {
    throw new DocumentRequestError("Only Super Admin can create Super Admin-only documents.", 403);
  }
  if (input.accessLevel === "ADMIN_ONLY" && !isAdmin) {
    throw new DocumentRequestError("Only Admin or Super Admin can create Admin-only documents.", 403);
  }

  let departmentId = input.departmentId || undefined;
  if (input.accessLevel === "DEPARTMENT_ONLY" && !departmentId) departmentId = user.department;
  if (departmentId) {
    if (!mongoose.isValidObjectId(departmentId)) throw new DocumentRequestError("Invalid department.");
    if (!await Department.exists({ _id: departmentId })) throw new DocumentRequestError("Department not found.", 404);
    if (!isAdmin && departmentId !== user.department) throw new DocumentRequestError("You can only share documents with your own department.", 403);
  }
  if (input.accessLevel === "DEPARTMENT_ONLY" && !departmentId) {
    throw new DocumentRequestError("Choose a department for department-only access.");
  }

  let projectId = input.projectId || undefined;
  if (projectId) {
    if (!mongoose.isValidObjectId(projectId)) throw new DocumentRequestError("Invalid project.");
    const project = await Project.findById(projectId).select("manager members");
    if (!project) throw new DocumentRequestError("Project not found.", 404);
    const isProjectMember = project.creator?.toString() === user.id || project.manager?.toString() === user.id || project.members.some((id: mongoose.Types.ObjectId) => id.toString() === user.id);
    if (!isAdmin && !isProjectMember) throw new DocumentRequestError("You are not a member of this project.", 403);
  }
  if (input.accessLevel === "PROJECT_MEMBERS" && !projectId) {
    throw new DocumentRequestError("Choose a project for project-member access.");
  }

  const allowedEmployees = [...new Set(input.allowedEmployees || [])];
  if (allowedEmployees.length > 100) throw new DocumentRequestError("You can select up to 100 employees.");
  if (allowedEmployees.some(id => !mongoose.isValidObjectId(id))) throw new DocumentRequestError("Invalid employee selection.");
  if (allowedEmployees.length) {
    const activeEmployees = await User.find({
      _id: { $in: allowedEmployees },
      active: true,
      accountStatus: "ACTIVE"
    }).select("_id");
    if (activeEmployees.length !== allowedEmployees.length) {
      throw new DocumentRequestError("Selected employees must have active, verified accounts.");
    }
  }
  if (input.accessLevel === "SELECTED_EMPLOYEES" && !allowedEmployees.includes(user.id)) allowedEmployees.push(user.id);
  return { departmentId, projectId, allowedEmployees };
}

function visibleDocumentFilter(user: ReturnType<typeof documentUser>, projectIds: unknown[] = []) {
  if (user.role === "SUPER_ADMIN") return { deletedAt: null };
  const access: Record<string, unknown>[] = [
    { accessLevel: "ALL_EMPLOYEES" },
    { accessLevel: "SELECTED_EMPLOYEES", allowedEmployees: user.id },
    { uploadedBy: user.id, accessLevel: { $ne: "SUPER_ADMIN_ONLY" } }
  ];
  if (user.role === "ADMIN_HR") access.push({ accessLevel: "ADMIN_ONLY" });
  if (user.department) access.push({ accessLevel: "DEPARTMENT_ONLY", departmentId: user.department });
  if (projectIds.length) access.push({ accessLevel: "PROJECT_MEMBERS", projectId: { $in: projectIds } });
  return { deletedAt: null, $or: access };
}

async function accessibleProjectIds(user: ReturnType<typeof documentUser>) {
  return Project.find({ $or: [{ creator: user.id }, { manager: user.id }, { members: user.id }] }).distinct("_id");
}

const documentQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  q: z.string().max(120).optional(),
  category: z.string().max(80).optional(),
  projectId: z.string().optional(),
  departmentId: z.string().optional(),
  uploader: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  sort: z.enum(["newest", "oldest", "name"]).default("newest")
});

async function listDocuments(req: AuthRequest, res: import("express").Response, adminOnly = false) {
  const parsed = documentQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: "Invalid document filters." });
  const user = documentUser(req);
  const baseFilter = adminOnly
    ? { deletedAt: null }
    : visibleDocumentFilter(user, await accessibleProjectIds(user));
  const filter: Record<string, unknown> = { ...baseFilter };
  const { page, limit, q, category, projectId, departmentId, uploader, from, to, sort } = parsed.data;
  if (q?.trim()) {
    const escaped = q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$and = [{ $or: [{ name: { $regex: escaped, $options: "i" } }, { originalFileName: { $regex: escaped, $options: "i" } }, { description: { $regex: escaped, $options: "i" } }] }];
  }
  if (category) filter.category = category;
  if (projectId) {
    if (!mongoose.isValidObjectId(projectId)) return res.status(400).json({ error: "Invalid project filter." });
    filter.projectId = projectId;
  }
  if (departmentId) {
    if (!mongoose.isValidObjectId(departmentId)) return res.status(400).json({ error: "Invalid department filter." });
    filter.departmentId = departmentId;
  }
  if (uploader) {
    if (!mongoose.isValidObjectId(uploader)) return res.status(400).json({ error: "Invalid uploader filter." });
    filter.uploadedBy = uploader;
  }
  if (from || to) {
    const createdAt: Record<string, Date> = {};
    if (from) {
      const date = new Date(from);
      if (Number.isNaN(date.getTime())) return res.status(400).json({ error: "Invalid start date filter." });
      createdAt.$gte = date;
    }
    if (to) {
      const date = new Date(to);
      if (Number.isNaN(date.getTime())) return res.status(400).json({ error: "Invalid end date filter." });
      date.setUTCHours(23, 59, 59, 999);
      createdAt.$lte = date;
    }
    filter.createdAt = createdAt;
  }
  const sortBy: Record<string, 1 | -1> = sort === "oldest" ? { createdAt: 1 } : sort === "name" ? { name: 1 } : { createdAt: -1 };
  const [documents, total, categories, uploaderIds] = await Promise.all([
    Document.find(filter).populate("uploadedBy", "name employeeId").populate("projectId", "name").populate("departmentId", "name")
      .sort(sortBy).skip((page - 1) * limit).limit(limit),
    Document.countDocuments(filter),
    Document.distinct("category", baseFilter),
    Document.distinct("uploadedBy", baseFilter)
  ]);
  const uploaders = await User.find({ _id: { $in: uploaderIds } }).select("name employeeId").sort({ name: 1 });
  let storage;
  if (adminOnly) {
    [storage] = await Document.aggregate([
      { $match: { deletedAt: null } },
      { $group: { _id: null, fileCount: { $sum: 1 }, totalBytes: { $sum: "$fileSize" } } }
    ]);
  }
  res.json({ documents, page, limit, total, pages: Math.ceil(total / limit), categories, uploaders, ...(adminOnly ? { storage: storage || { fileCount: 0, totalBytes: 0 } } : {}) });
}

app.get("/api/documents/employee-options", authenticate, async (_req, res) => {
  const employees = await User.find({ active: true, accountStatus: "ACTIVE" })
    .select("name employeeId department").sort({ name: 1 });
  res.json({ employees });
});

app.post("/api/documents/upload-signature", authenticate, documentUploadLimiter, async (req: AuthRequest, res) => {
  const schema = z.object({
    name: z.string().trim().min(1).max(160),
    description: z.string().max(2000).optional(),
    category: z.string().trim().min(1).max(80),
    originalFileName: z.string().min(1).max(255),
    mimeType: z.string().min(1).max(160),
    fileSize: z.number().int().positive().max(maxDocumentSize),
    projectId: z.string().optional(),
    departmentId: z.string().optional(),
    accessLevel: z.enum(documentAccessLevels).default("ALL_EMPLOYEES"),
    allowedEmployees: z.array(z.string()).max(100).default([])
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid document upload details." });
  const file = validateDocumentFile(parsed.data.originalFileName, parsed.data.mimeType, parsed.data.fileSize);
  const user = documentUser(req);
  let access;
  try {
    access = await validateDocumentAccessSettings(parsed.data, user);
  } catch (error) {
    if (error instanceof DocumentRequestError) return res.status(error.status).json({ error: error.message });
    throw error;
  }
  try {
    const signed = createSignedUploadParams(file.resourceType, file.extension);
    const { assetPublicId, ...uploadParams } = signed;
    const pending = await PendingDocumentUpload.create({
      owner: user.id,
      publicId: assetPublicId,
      resourceType: file.resourceType,
      originalFileName: file.safeFileName,
      mimeType: file.mimeType,
      fileSize: parsed.data.fileSize,
      name: parsed.data.name,
      description: parsed.data.description,
      category: parsed.data.category,
      ...access,
      accessLevel: parsed.data.accessLevel,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000)
    });
    res.json({ uploadId: pending.id, ...uploadParams });
  } catch (error) {
    sendCloudinaryError(res, error);
  }
});

app.post("/api/documents/confirm-upload", authenticate, documentUploadLimiter, async (req: AuthRequest, res) => {
  const parsed = z.object({ uploadId: z.string() }).safeParse(req.body);
  if (!parsed.success || !mongoose.isValidObjectId(parsed.data?.uploadId)) return res.status(400).json({ error: "Invalid upload confirmation." });
  const pending = await PendingDocumentUpload.findOne({
    _id: parsed.data.uploadId,
    owner: req.user!.id,
    expiresAt: { $gt: new Date() }
  });
  if (!pending) return res.status(404).json({ error: "Upload authorization expired or was not found. Request a new upload." });
  try {
    const asset = await getCloudinaryAsset(pending.publicId, pending.resourceType as "image" | "raw");
    if (asset.public_id !== pending.publicId || asset.type !== "authenticated" || asset.resource_type !== pending.resourceType || asset.bytes !== pending.fileSize) {
      return res.status(409).json({ error: "The uploaded asset did not match the authorized file details." });
    }
    const document = await Document.create({
      name: pending.name,
      description: pending.description,
      category: pending.category,
      originalFileName: pending.originalFileName,
      fileType: pending.originalFileName.split(".").pop()!.toLowerCase(),
      mimeType: pending.mimeType,
      fileSize: asset.bytes,
      cloudinaryAssetId: asset.asset_id,
      cloudinaryPublicId: asset.public_id,
      resourceType: asset.resource_type,
      deliveryType: asset.type,
      uploadedBy: pending.owner,
      projectId: pending.projectId,
      departmentId: pending.departmentId,
      accessLevel: pending.accessLevel,
      allowedEmployees: pending.allowedEmployees
    });
    await documentActivity(document.id, req, "DOCUMENT_UPLOADED", "Document uploaded to Cloudinary.", {
      fileType: document.fileType,
      fileSize: document.fileSize,
      resourceType: document.resourceType
    });
    await pending.deleteOne();
    return res.status(201).json({ document });
  } catch (error) {
    sendCloudinaryError(res, error);
  }
});

app.get("/api/documents", authenticate, async (req: AuthRequest, res) => listDocuments(req, res));
app.get("/api/admin/documents", authenticate, authorize("SUPER_ADMIN"), async (req: AuthRequest, res) => listDocuments(req, res, true));

app.get("/api/documents/:id/preview", authenticate, async (req: AuthRequest, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid document ID." });
  const document = await Document.findOne({ _id: req.params.id, deletedAt: null });
  if (!document) return res.status(404).json({ error: "Document not found." });
  if (!await canAccessDocument(document, documentUser(req))) return res.status(403).json({ error: "You do not have permission to view this document." });
  if (document.resourceType !== "image") return res.status(415).json({ error: "This file type cannot be previewed in the browser." });
  try {
    const url = authenticatedCloudinaryUrl(document.cloudinaryPublicId, "image", document.fileType);
    await documentActivity(document.id, req, "DOCUMENT_VIEWED", "Short-lived preview link issued.", { linkIssued: true, expiresInSeconds: 300 });
    res.json({ url, expiresInSeconds: 300 });
  } catch (error) {
    sendCloudinaryError(res, error);
  }
});

app.get("/api/documents/:id/download", authenticate, async (req: AuthRequest, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid document ID." });
  const document = await Document.findOne({ _id: req.params.id, deletedAt: null });
  if (!document) return res.status(404).json({ error: "Document not found." });
  if (!await canAccessDocument(document, documentUser(req))) return res.status(403).json({ error: "You do not have permission to download this document." });
  try {
    const url = authenticatedCloudinaryUrl(document.cloudinaryPublicId, document.resourceType, document.fileType);
    await documentActivity(document.id, req, "DOCUMENT_DOWNLOADED", "Short-lived download link issued; file save completion is not confirmed.", {
      linkIssued: true,
      expiresInSeconds: 300,
      completedSaveConfirmed: false
    });
    res.json({ url, expiresInSeconds: 300, completedSaveConfirmed: false });
  } catch (error) {
    sendCloudinaryError(res, error);
  }
});

app.get("/api/documents/:id/activity", authenticate, async (req: AuthRequest, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid document ID." });
  const document = await Document.findOne({ _id: req.params.id, deletedAt: null });
  if (!document) return res.status(404).json({ error: "Document not found." });
  if (!await canAccessDocument(document, documentUser(req))) return res.status(403).json({ error: "You do not have permission to view this activity." });
  const activity = await DocumentActivity.find({ documentId: document.id }).sort({ timestamp: -1 }).limit(200);
  res.json({ activity });
});

app.get("/api/documents/:id", authenticate, async (req: AuthRequest, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid document ID." });
  const document = await Document.findOne({ _id: req.params.id, deletedAt: null })
    .populate("uploadedBy", "name employeeId").populate("projectId", "name").populate("departmentId", "name");
  if (!document) return res.status(404).json({ error: "Document not found." });
  if (!await canAccessDocument(document, documentUser(req))) return res.status(403).json({ error: "You do not have permission to view this document." });
  await documentActivity(document.id, req, "DOCUMENT_VIEWED", "Document details viewed.");
  res.json({ document });
});

app.put("/api/documents/:id", authenticate, async (req: AuthRequest, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid document ID." });
  const document = await Document.findOne({ _id: req.params.id, deletedAt: null });
  if (!document) return res.status(404).json({ error: "Document not found." });
  if (!canManageDocument(document, documentUser(req))) return res.status(403).json({ error: "Only the uploader or Super Admin can manage this document." });
  const schema = z.object({
    name: z.string().trim().min(1).max(160).optional(),
    description: z.string().max(2000).optional(),
    category: z.string().trim().min(1).max(80).optional(),
    projectId: z.string().optional(),
    departmentId: z.string().optional(),
    accessLevel: z.enum(documentAccessLevels).optional(),
    allowedEmployees: z.array(z.string()).max(100).optional()
  }).refine(value => Object.keys(value).length > 0);
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid document updates." });
  const changes = parsed.data;
  const permissionsChanged = changes.accessLevel !== undefined || changes.departmentId !== undefined ||
    changes.projectId !== undefined || changes.allowedEmployees !== undefined;
  if (permissionsChanged) {
    const user = documentUser(req);
    try {
      const access = await validateDocumentAccessSettings({
        accessLevel: changes.accessLevel || document.accessLevel,
        departmentId: changes.departmentId ?? document.departmentId?.toString(),
        projectId: changes.projectId ?? document.projectId?.toString(),
        allowedEmployees: changes.allowedEmployees ?? document.allowedEmployees.map((id: mongoose.Types.ObjectId) => id.toString())
      }, user);
      document.accessLevel = changes.accessLevel || document.accessLevel;
      document.departmentId = access.departmentId as typeof document.departmentId;
      document.projectId = access.projectId as typeof document.projectId;
      document.allowedEmployees = access.allowedEmployees as typeof document.allowedEmployees;
    } catch (error) {
      if (error instanceof DocumentRequestError) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  }
  const renamed = changes.name !== undefined && changes.name !== document.name;
  if (changes.name !== undefined) document.name = changes.name;
  if (changes.description !== undefined) document.description = changes.description;
  if (changes.category !== undefined) document.category = changes.category;
  await document.save();
  await documentActivity(document.id, req, "DOCUMENT_UPDATED", "Document metadata updated.");
  if (renamed) await documentActivity(document.id, req, "DOCUMENT_RENAMED", "Document name changed.");
  if (permissionsChanged) await documentActivity(document.id, req, "PERMISSION_CHANGED", "Document access permissions changed.", { accessLevel: document.accessLevel });
  res.json({ document });
});

app.delete("/api/documents/:id", authenticate, async (req: AuthRequest, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid document ID." });
  const document = await Document.findOne({ _id: req.params.id, deletedAt: null });
  if (!document) return res.status(404).json({ error: "Document not found." });
  if (!canManageDocument(document, documentUser(req))) return res.status(403).json({ error: "Only the uploader or Super Admin can delete this document." });
  try {
    const result = await deleteCloudinaryAsset(document.cloudinaryPublicId, document.resourceType);
    if (result.result !== "ok") return res.status(502).json({ error: "Cloudinary did not confirm document deletion." });
    await documentActivity(document.id, req, "DOCUMENT_DELETED", "Document deleted from Cloudinary.");
    document.deletedAt = new Date();
    await document.save();
    res.json({ success: true });
  } catch (error) {
    sendCloudinaryError(res, error);
  }
});

io.use((socket, next) => {
  const cookieToken = socket.handshake.headers.cookie?.split(";")
    .map(cookie => cookie.trim())
    .find(cookie => cookie.startsWith("token="))
    ?.slice("token=".length);
  const raw = socket.handshake.auth?.token || cookieToken;
  if (!raw) return next(new Error("Authentication required"));
  void (async () => {
    try {
    const payload = jwt.verify(raw, JWT_SECRET) as { id: string; authVersion?: number };
    const user = await User.findById(payload.id).select("active accountStatus mustChangePassword authVersion");
    if (!user || !user.active || user.accountStatus !== "ACTIVE" || user.mustChangePassword || (payload.authVersion ?? 0) !== (user.authVersion || 0)) {
      return next(new Error("Session is no longer authorized"));
    }
    socket.data.userId = payload.id;
    next();
    } catch {
      next(new Error("Invalid socket session"));
    }
  })();
});
io.on("connection", socket => {
  socket.on("conversation:join", async (conversationId: string) => {
    const conversation = await Conversation.findById(conversationId);
    if (conversation && (conversation.type === "GENERAL" || conversation.members.some((id: any) => id.toString() === socket.data.userId))) socket.join(conversationId);
  });
});

cron.schedule("0 21 * * *", async () => {
  const activeUsers = await User.find({ active: true, role: "EMPLOYEE" }, "_id");
  const today = indiaDateString();
  const dayStart = new Date(today + "T00:00:00Z");
  for (const user of activeUsers) {
    const report = await DailyReport.findOne({ employee: user.id, workDate: dayStart, status: "SUBMITTED" });
    if (!report) {
      await Notification.updateOne(
        { recipient: user.id, dedupeKey: `missing-report:${today}` },
        { $setOnInsert: { recipient: user.id, dedupeKey: `missing-report:${today}`, type: "MISSING_DAILY_REPORT", title: "Daily report missing", message: "Submit your work report for today", link: "/daily-reports/new" } },
        { upsert: true }
      );
    }
  }
}, { timezone: "Asia/Kolkata" });

app.use((_req, res) => res.status(404).json({ error: "Endpoint not found" }));

export async function start() {
  await mongoose.connect(getMongoUri());
  const legacyPending = await User.collection.updateMany(
    { accountStatus: "PENDING_VERIFICATION" },
    {
      $set: { accountStatus: "PENDING_APPROVAL", active: false },
      $unset: { emailVerified: "", emailVerifiedAt: "", emailVerificationCodeHash: "", emailVerificationExpiresAt: "" }
    }
  );
  if (legacyPending.modifiedCount) console.info("Moved legacy registrations to pending Super Admin approval.");
  server.listen(PORT, () => console.log(`Cybergenix API listening on http://localhost:${PORT}`));
}

if (process.env.NODE_ENV !== "test") {
  void start().catch(error => {
    console.error("Unable to start server:", error.message);
    process.exit(1);
  });
}

export { app, server };
