export type WorkRole = "SUPER_ADMIN" | "ADMIN_HR" | "PROJECT_MANAGER" | "EMPLOYEE" | string;

type IdLike = string | { toString(): string } | { _id?: { toString(): string }; id?: string };

function id(value: IdLike | null | undefined): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  if ("_id" in value && value._id) return value._id.toString();
  return value.toString();
}

function containsId(values: IdLike[] | undefined, userId: string) {
  return Boolean(values?.some(value => id(value) === userId));
}

export type ProjectAccessRecord = {
  creator?: IdLike;
  manager?: IdLike | null;
  members?: IdLike[];
};

export type TaskAccessRecord = {
  creator?: IdLike;
  assignees?: IdLike[];
};

export function isWorkAdmin(role: WorkRole) {
  return role === "SUPER_ADMIN" || role === "ADMIN_HR";
}

export function canAccessProject(role: WorkRole, userId: string, project: ProjectAccessRecord) {
  return isWorkAdmin(role)
    || id(project.creator) === userId
    || id(project.manager) === userId
    || containsId(project.members, userId);
}

export function canManageProject(role: WorkRole, userId: string, project: ProjectAccessRecord) {
  return isWorkAdmin(role) || id(project.creator) === userId || id(project.manager) === userId;
}

export function canManageTask(role: WorkRole, userId: string, task: TaskAccessRecord, project: ProjectAccessRecord) {
  return canManageProject(role, userId, project) || id(task.creator) === userId;
}

export function canUpdateTask(role: WorkRole, userId: string, task: TaskAccessRecord, project: ProjectAccessRecord) {
  return canManageTask(role, userId, task, project) || containsId(task.assignees, userId);
}

export function canAssignProjectManager(role: WorkRole) {
  return isWorkAdmin(role);
}

export function canAssignEmployeeRole(actorRole: WorkRole, targetRole: WorkRole, nextRole: WorkRole) {
  if (actorRole === "SUPER_ADMIN") return true;
  if (actorRole !== "ADMIN_HR" || targetRole === "SUPER_ADMIN" || nextRole === "SUPER_ADMIN") return false;
  return nextRole === "EMPLOYEE" || nextRole === "PROJECT_MANAGER";
}
