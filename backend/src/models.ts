import mongoose, { Schema } from "mongoose";

const timestamps = { timestamps: true };

export const User = mongoose.models.User || mongoose.model("User", new Schema({
  employeeId: { type: String, required: true, unique: true, index: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  phoneNumber: { type: String, trim: true },
  accountStatus: { type: String, enum: ["PENDING_APPROVAL", "ACTIVE", "REJECTED", "SUSPENDED", "DEACTIVATED"], default: "ACTIVE", index: true },
  identityVerifiedAt: Date,
  identityVerifiedBy: { type: Schema.Types.ObjectId, ref: "User" },
  rejectedAt: Date,
  rejectedBy: { type: Schema.Types.ObjectId, ref: "User" },
  rejectionReason: String,
  suspendedAt: Date,
  suspendedBy: { type: Schema.Types.ObjectId, ref: "User" },
  role: { type: String, enum: ["SUPER_ADMIN", "ADMIN_HR", "PROJECT_MANAGER", "EMPLOYEE"], default: "EMPLOYEE", index: true },
  department: { type: Schema.Types.ObjectId, ref: "Department" },
  designation: String,
  reportingManager: { type: Schema.Types.ObjectId, ref: "User" },
  profilePhoto: String,
  active: { type: Boolean, default: true, index: true },
  mustChangePassword: { type: Boolean, default: false },
  authVersion: { type: Number, default: 0 }
}, timestamps));

export const Department = mongoose.models.Department || mongoose.model("Department", new Schema({
  name: { type: String, required: true, unique: true, trim: true },
  description: String,
  head: { type: Schema.Types.ObjectId, ref: "User" }
}, timestamps));

export const Project = mongoose.models.Project || mongoose.model("Project", new Schema({
  name: { type: String, required: true, trim: true },
  description: String,
  creator: { type: Schema.Types.ObjectId, ref: "User", index: true },
  creatorRole: { type: String, enum: ["PROJECT_CREATOR"], default: "PROJECT_CREATOR" },
  manager: { type: Schema.Types.ObjectId, ref: "User" },
  managerAssignmentStatus: { type: String, enum: ["PENDING", "ASSIGNED"], index: true },
  members: [{ type: Schema.Types.ObjectId, ref: "User" }],
  status: { type: String, enum: ["PLANNED", "ACTIVE", "ON_HOLD", "COMPLETED"], default: "PLANNED", index: true },
  priority: { type: String, enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"], default: "MEDIUM" },
  startDate: Date,
  deadline: Date,
  progress: { type: Number, min: 0, max: 100, default: 0 }
}, timestamps));

export const ProjectActivity = mongoose.models.ProjectActivity || mongoose.model("ProjectActivity", new Schema({
  project: { type: Schema.Types.ObjectId, ref: "Project", required: true, index: true },
  actor: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  action: { type: String, required: true, index: true },
  description: { type: String, maxlength: 500 },
  metadata: Schema.Types.Mixed
}, timestamps));

export const Task = mongoose.models.Task || mongoose.model("Task", new Schema({
  project: { type: Schema.Types.ObjectId, ref: "Project", required: true, index: true },
  creator: { type: Schema.Types.ObjectId, ref: "User", index: true },
  parentTask: { type: Schema.Types.ObjectId, ref: "Task", index: true },
  title: { type: String, required: true, trim: true },
  description: String,
  assignees: [{ type: Schema.Types.ObjectId, ref: "User", index: true }],
  status: { type: String, enum: ["PENDING", "IN_PROGRESS", "COMPLETED", "BLOCKED"], default: "PENDING", index: true },
  priority: { type: String, enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"], default: "MEDIUM" },
  startDate: Date,
  deadline: Date,
  attachments: [{ type: String, maxlength: 2048 }],
  completionPercentage: { type: Number, min: 0, max: 100, default: 0 },
  carryForwardFrom: { type: Schema.Types.ObjectId, ref: "Task" },
  originalTask: { type: Schema.Types.ObjectId, ref: "Task" },
  carryForwardCount: { type: Number, default: 0 },
  carryForwardHistory: [{ date: Date, reason: String, reportId: Schema.Types.ObjectId }]
}, timestamps));

export const TaskComment = mongoose.models.TaskComment || mongoose.model("TaskComment", new Schema({
  task: { type: Schema.Types.ObjectId, ref: "Task", required: true, index: true },
  author: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  body: { type: String, required: true, trim: true, maxlength: 2000 }
}, { timestamps: true }));

const dailyReportSchema = new Schema({
  employee: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  workDate: { type: Date, required: true, index: true },
  submittedAt: Date,
  status: { type: String, enum: ["DRAFT", "SUBMITTED"], default: "DRAFT", index: true },
  entries: [{
    project: { type: Schema.Types.ObjectId, ref: "Project" },
    task: { type: Schema.Types.ObjectId, ref: "Task" },
    taskTitle: { type: String, required: true },
    workDescription: String,
    status: { type: String, enum: ["COMPLETED", "IN_PROGRESS", "PENDING", "BLOCKED"], required: true },
    completionPercentage: { type: Number, min: 0, max: 100, default: 0 },
    incompleteDescription: String,
    incompleteReason: String,
    blockers: String,
    tomorrowPlan: String,
    carryForwardCount: { type: Number, default: 0 },
    isCarryForward: { type: Boolean, default: false },
    attachments: [String]
  }],
  changeHistory: [{ at: Date, changes: Schema.Types.Mixed }]
}, timestamps);
dailyReportSchema.index({ employee: 1, workDate: 1 }, { unique: true });
export const DailyReport = mongoose.models.DailyReport || mongoose.model("DailyReport", dailyReportSchema);

const attendanceSchema = new Schema({
  employee: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  date: { type: String, required: true, index: true },
  checkIn: Date,
  checkOut: Date,
  status: { type: String, enum: ["FULL_DAY", "HALF_DAY", "ABSENT", "LEAVE", "WEEKEND"], default: "FULL_DAY" },
  lateMinutes: { type: Number, default: 0 },
  earlyDepartureMinutes: { type: Number, default: 0 },
  workingMinutes: { type: Number, default: 0 },
  workLocation: { type: String, enum: ["WORK_FROM_HOME", "HYBRID", "OFFICE"], default: "WORK_FROM_HOME" },
  correctionReason: String,
  correctedBy: { type: Schema.Types.ObjectId, ref: "User" }
}, timestamps);
attendanceSchema.index({ employee: 1, date: 1 }, { unique: true });
export const Attendance = mongoose.models.Attendance || mongoose.model("Attendance", attendanceSchema);

export const LeaveRequest = mongoose.models.LeaveRequest || mongoose.model("LeaveRequest", new Schema({
  employee: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  category: { type: String, enum: ["CASUAL", "SICK", "EARNED", "UNPAID", "OTHER"], required: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  reason: { type: String, required: true },
  documents: [String],
  status: { type: String, enum: ["PENDING", "APPROVED", "REJECTED"], default: "PENDING", index: true },
  reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
  rejectionReason: String
}, timestamps));

const notificationSchema = new Schema({
  recipient: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  type: { type: String, required: true },
  title: { type: String, required: true },
  message: String,
  link: String,
  read: { type: Boolean, default: false, index: true },
  dedupeKey: { type: String, index: true }
}, timestamps);
notificationSchema.index({ recipient: 1, dedupeKey: 1 }, { unique: true, sparse: true });
export const Notification = mongoose.models.Notification || mongoose.model("Notification", notificationSchema);

export const Event = mongoose.models.Event || mongoose.model("Event", new Schema({
  title: { type: String, required: true },
  description: String,
  start: { type: Date, required: true },
  end: { type: Date, required: true },
  type: { type: String, enum: ["MEETING", "HOLIDAY", "DEADLINE", "LEAVE", "ANNOUNCEMENT"], default: "MEETING" },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true }
}, timestamps));

const documentSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, maxlength: 2000 },
  category: { type: String, required: true, trim: true, maxlength: 80, index: true },
  originalFileName: { type: String, required: true, maxlength: 255 },
  fileType: { type: String, required: true, lowercase: true },
  mimeType: { type: String, required: true },
  fileSize: { type: Number, required: true, min: 1 },
  cloudinaryAssetId: { type: String, required: true, unique: true },
  cloudinaryPublicId: { type: String, required: true, unique: true, index: true },
  resourceType: { type: String, enum: ["raw", "image"], required: true },
  deliveryType: { type: String, enum: ["authenticated"], default: "authenticated", required: true },
  uploadedBy: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  projectId: { type: Schema.Types.ObjectId, ref: "Project", index: true },
  departmentId: { type: Schema.Types.ObjectId, ref: "Department", index: true },
  accessLevel: { type: String, enum: ["SUPER_ADMIN_ONLY", "ADMIN_ONLY", "ALL_EMPLOYEES", "DEPARTMENT_ONLY", "PROJECT_MEMBERS", "SELECTED_EMPLOYEES"], required: true, index: true },
  allowedEmployees: [{ type: Schema.Types.ObjectId, ref: "User", index: true }],
  tags: [String],
  deletedAt: { type: Date, default: null, index: true }
}, timestamps);
documentSchema.index({ name: "text", description: "text", originalFileName: "text" });
documentSchema.index({ accessLevel: 1, departmentId: 1, projectId: 1, createdAt: -1 });
export const Document = mongoose.models.Document || mongoose.model("Document", documentSchema);

export const DocumentActivity = mongoose.models.DocumentActivity || mongoose.model("DocumentActivity", new Schema({
  documentId: { type: Schema.Types.ObjectId, ref: "Document", required: true, index: true },
  employeeId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  employeeName: { type: String, required: true, maxlength: 120 },
  action: { type: String, enum: ["DOCUMENT_UPLOADED", "DOCUMENT_VIEWED", "DOCUMENT_DOWNLOADED", "DOCUMENT_UPDATED", "DOCUMENT_RENAMED", "PERMISSION_CHANGED", "DOCUMENT_DELETED"], required: true, index: true },
  timestamp: { type: Date, required: true, default: Date.now, index: true },
  description: { type: String, maxlength: 500 },
  metadata: Schema.Types.Mixed
}, { versionKey: false }));

const pendingDocumentUploadSchema = new Schema({
  owner: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  publicId: { type: String, required: true, unique: true },
  resourceType: { type: String, enum: ["raw", "image"], required: true },
  originalFileName: { type: String, required: true },
  mimeType: { type: String, required: true },
  fileSize: { type: Number, required: true },
  name: { type: String, required: true },
  description: String,
  category: { type: String, required: true },
  projectId: { type: Schema.Types.ObjectId, ref: "Project" },
  departmentId: { type: Schema.Types.ObjectId, ref: "Department" },
  accessLevel: { type: String, required: true },
  allowedEmployees: [{ type: Schema.Types.ObjectId, ref: "User" }],
  expiresAt: { type: Date, required: true, expires: 0 }
}, timestamps);
export const PendingDocumentUpload = mongoose.models.PendingDocumentUpload || mongoose.model("PendingDocumentUpload", pendingDocumentUploadSchema);

const conversationSchema = new Schema({
  name: String,
  type: { type: String, enum: ["DIRECT", "GROUP", "PROJECT", "DEPARTMENT", "GENERAL"], required: true },
  members: [{ type: Schema.Types.ObjectId, ref: "User" }],
  project: { type: Schema.Types.ObjectId, ref: "Project" },
  directKey: { type: String }
}, timestamps);
conversationSchema.index({ directKey: 1 }, { unique: true, sparse: true });
export const Conversation = mongoose.models.Conversation || mongoose.model("Conversation", conversationSchema);

export const Message = mongoose.models.Message || mongoose.model("Message", new Schema({
  conversation: { type: Schema.Types.ObjectId, ref: "Conversation", required: true, index: true },
  sender: { type: Schema.Types.ObjectId, ref: "User", required: true },
  text: { type: String, required: true },
  replyTo: { type: Schema.Types.ObjectId, ref: "Message" },
  editedAt: Date,
  deletedAt: Date
}, timestamps));

export const Announcement = mongoose.models.Announcement || mongoose.model("Announcement", new Schema({
  title: { type: String, required: true },
  body: { type: String, required: true },
  author: { type: Schema.Types.ObjectId, ref: "User", required: true },
  published: { type: Boolean, default: true }
}, timestamps));

export const AuditLog = mongoose.models.AuditLog || mongoose.model("AuditLog", new Schema({
  actor: { type: Schema.Types.ObjectId, ref: "User" },
  action: { type: String, required: true },
  entity: String,
  entityId: Schema.Types.ObjectId,
  metadata: Schema.Types.Mixed,
  ip: String
}, timestamps));

export const CompanySettings = mongoose.models.CompanySettings || mongoose.model("CompanySettings", new Schema({
  key: { type: String, required: true, unique: true },
  value: Schema.Types.Mixed
}, timestamps));
