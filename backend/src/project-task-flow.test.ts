import { beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import { app } from "./server.js";
import { signToken } from "./auth.js";
import { AuditLog, Notification, Project, ProjectActivity, Task, User } from "./models.js";

function auth(role: string) {
  const userId = new mongoose.Types.ObjectId();
  vi.spyOn(User, "findById").mockReturnValue({
    select: vi.fn().mockResolvedValue({
      _id: userId,
      id: userId.toString(),
      role,
      name: "Test Employee",
      active: true,
      accountStatus: "ACTIVE",
      mustChangePassword: false,
      authVersion: 0
    })
  } as never);
  return { userId, token: signToken({ id: userId.toString(), role, authVersion: 0 }) };
}

describe("role-aware project and task APIs", () => {
  beforeEach(() => vi.restoreAllMocks());

  it.each(["EMPLOYEE", "PROJECT_MANAGER", "ADMIN_HR", "SUPER_ADMIN"])("%s can create a project without acquiring an elevated role", async role => {
    const { userId, token } = auth(role);
    const projectId = new mongoose.Types.ObjectId();
    const savedProject = {
      _id: projectId,
      id: projectId.toString(),
      name: "Employee project",
      managerAssignmentStatus: "PENDING"
    };
    vi.spyOn(User, "countDocuments").mockResolvedValue(1 as never);
    vi.spyOn(User, "find").mockReturnValue(Promise.resolve([]) as never);
    vi.spyOn(Project, "create").mockResolvedValue(savedProject as never);
    vi.spyOn(ProjectActivity, "create").mockResolvedValue({} as never);
    vi.spyOn(AuditLog, "create").mockResolvedValue({} as never);

    const response = await request(app)
      .post("/api/projects")
      .set("Cookie", `token=${token}`)
      .send({ name: "Employee project", members: [] });

    expect(response.status).toBe(201);
    expect(Project.create).toHaveBeenCalledWith(expect.objectContaining({
      creator: userId.toString(),
      manager: undefined,
      managerAssignmentStatus: "PENDING"
    }));
    expect(ProjectActivity.create).toHaveBeenCalledWith(expect.objectContaining({ action: "PROJECT_CREATED" }));
  });

  it("does not let employees assign a project manager or elevate another employee", async () => {
    const { token } = auth("EMPLOYEE");
    const createProject = vi.spyOn(Project, "create");
    const response = await request(app)
      .post("/api/projects")
      .set("Cookie", `token=${token}`)
      .send({ name: "Restricted project", manager: new mongoose.Types.ObjectId().toString() });

    expect(response.status).toBe(403);
    expect(createProject).not.toHaveBeenCalled();
  });

  it("lets a project creator assign a task to themselves", async () => {
    const { userId, token } = auth("EMPLOYEE");
    const projectId = new mongoose.Types.ObjectId();
    const taskId = new mongoose.Types.ObjectId();
    vi.spyOn(Project, "findById").mockResolvedValue({
      _id: projectId,
      creator: userId,
      manager: undefined,
      members: [userId]
    } as never);
    vi.spyOn(User, "countDocuments").mockResolvedValue(1 as never);
    vi.spyOn(Task, "create").mockResolvedValue({ _id: taskId, id: taskId.toString() } as never);
    vi.spyOn(Notification, "updateOne").mockResolvedValue({} as never);
    vi.spyOn(AuditLog, "create").mockResolvedValue({} as never);

    const response = await request(app)
      .post("/api/tasks")
      .set("Cookie", `token=${token}`)
      .send({ project: projectId.toString(), title: "Work on my own task", assignees: [userId.toString()] });

    expect(response.status).toBe(201);
    expect(Task.create).toHaveBeenCalledWith(expect.objectContaining({
      creator: userId.toString(),
      assignees: [userId.toString()]
    }));
  });

  it("blocks an employee who is outside a project from creating its tasks", async () => {
    const { token } = auth("EMPLOYEE");
    const projectId = new mongoose.Types.ObjectId();
    const outsiderId = new mongoose.Types.ObjectId();
    vi.spyOn(Project, "findById").mockResolvedValue({
      _id: projectId,
      creator: new mongoose.Types.ObjectId(),
      manager: undefined,
      members: [new mongoose.Types.ObjectId()]
    } as never);
    const createTask = vi.spyOn(Task, "create");

    const response = await request(app)
      .post("/api/tasks")
      .set("Cookie", `token=${token}`)
      .send({ project: projectId.toString(), title: "Unauthorized task", assignees: [outsiderId.toString()] });

    expect(response.status).toBe(403);
    expect(createTask).not.toHaveBeenCalled();
  });
});
