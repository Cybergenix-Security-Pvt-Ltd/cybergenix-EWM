import { beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import request from "supertest";
import { app } from "./server.js";
import { signToken } from "./auth.js";
import { AuditLog, Department, Notification, User } from "./models.js";

const password = "StrongPassword!2026";

function mockUserLookup(user: Record<string, unknown>) {
  vi.spyOn(User, "findOne").mockReturnValue({
    select: vi.fn().mockResolvedValue(user)
  } as never);
}

function mockAuthenticatedUser(user: Record<string, unknown>) {
  vi.spyOn(User, "findById").mockReturnValue({
    select: vi.fn().mockResolvedValue(user)
  } as never);
  return signToken({ id: String(user.id || user._id), role: String(user.role), authVersion: Number(user.authVersion || 0) });
}

describe("email-independent employee account flow", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("creates a hashed pending employee without a session or email service", async () => {
    let savedUser: Record<string, unknown> | undefined;
    vi.spyOn(User.prototype, "save").mockImplementation(async function () {
      savedUser = this as unknown as Record<string, unknown>;
      return this;
    });
    vi.spyOn(User, "find").mockReturnValue(Promise.resolve([{ _id: new mongoose.Types.ObjectId() }]) as never);
    vi.spyOn(Notification, "updateOne").mockReturnValue(Promise.resolve({}) as never);
    vi.spyOn(AuditLog, "create").mockReturnValue(Promise.resolve({}) as never);

    const response = await request(app).post("/api/auth/register").send({
      fullName: "Example Employee",
      email: "WORKER@CYBERGENIX.COM",
      password,
      confirmPassword: password,
      phoneNumber: "+1 555 555 0100"
    });

    expect(response.status).toBe(201);
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(response.body.status).toBe("PENDING_APPROVAL");
    expect(savedUser?.email).toBe("worker@cybergenix.com");
    expect(savedUser?.role).toBe("EMPLOYEE");
    expect(savedUser?.active).toBe(false);
    expect(savedUser?.accountStatus).toBe("PENDING_APPROVAL");
    expect(savedUser?.passwordHash).not.toBe(password);
    expect(await bcrypt.compare(password, String(savedUser?.passwordHash))).toBe(true);
    expect(response.body).not.toHaveProperty("password");
  });

  it("rejects external email domains and role injection before creating an account", async () => {
    const save = vi.spyOn(User.prototype, "save");
    const outsideDomain = await request(app).post("/api/auth/register").send({
      fullName: "Example Employee",
      email: "worker@gmail.com",
      password,
      confirmPassword: password,
      phoneNumber: "+1 555 555 0100"
    });
    const injectedRole = await request(app).post("/api/auth/register").send({
      fullName: "Example Employee",
      email: "worker@cybergenix.com",
      password,
      confirmPassword: password,
      phoneNumber: "+1 555 555 0100",
      role: "SUPER_ADMIN"
    });

    expect(outsideDomain.status).toBe(400);
    expect(injectedRole.status).toBe(400);
    expect(save).not.toHaveBeenCalled();
  });

  it("directs password reset to Super Admin instead of attempting email delivery", async () => {
    const response = await request(app).post("/api/auth/request-password-reset").send({ email: "worker@cybergenix.com" });
    expect(response.status).toBe(410);
    expect(response.body.error).toContain("Super Admin");
  });

  it("returns a conflict when the database reports a duplicate company email", async () => {
    vi.spyOn(User.prototype, "save").mockRejectedValue(Object.assign(new Error("duplicate"), { code: 11000 }));
    const response = await request(app).post("/api/auth/register").send({
      fullName: "Example Employee",
      email: "worker@cybergenix.com",
      password,
      confirmPassword: password,
      phoneNumber: "+1 555 555 0100"
    });
    expect(response.status).toBe(409);
  });

  it("blocks login while pending and only issues a session for an active account", async () => {
    const pending = { passwordHash: await bcrypt.hash(password, 4), accountStatus: "PENDING_APPROVAL", active: false };
    mockUserLookup(pending);
    const pendingResponse = await request(app).post("/api/auth/login").send({ email: "WORKER@CYBERGENIX.COM", password });
    expect(pendingResponse.status).toBe(403);
    expect(pendingResponse.body.code).toBe("PENDING_APPROVAL");
    expect(pendingResponse.headers["set-cookie"]).toBeUndefined();

    vi.restoreAllMocks();
    mockUserLookup({
      _id: new mongoose.Types.ObjectId(),
      name: "Example Employee",
      email: "worker@cybergenix.com",
      employeeId: "CX-1000",
      passwordHash: await bcrypt.hash(password, 4),
      accountStatus: "ACTIVE",
      active: true,
      role: "EMPLOYEE",
      mustChangePassword: false,
      authVersion: 0
    });
    const activeResponse = await request(app).post("/api/auth/login").send({ email: "WORKER@CYBERGENIX.COM", password });
    expect(activeResponse.status).toBe(200);
    expect(activeResponse.headers["set-cookie"]).toBeDefined();
  });

  it("requires a Super Admin identity-verification attestation before approving a registration", async () => {
    const adminId = new mongoose.Types.ObjectId();
    const token = mockAuthenticatedUser({
      _id: adminId,
      id: adminId.toString(),
      role: "SUPER_ADMIN",
      name: "Super Admin",
      active: true,
      accountStatus: "ACTIVE",
      mustChangePassword: false,
      authVersion: 0
    });
    const response = await request(app)
      .post(`/api/admin/employee-approvals/${new mongoose.Types.ObjectId()}/approve`)
      .set("Cookie", `token=${token}`)
      .send({});
    expect(response.status).toBe(400);
  });

  it("prevents non-Super Admin users from approving registrations", async () => {
    const employeeId = new mongoose.Types.ObjectId();
    const token = mockAuthenticatedUser({
      _id: employeeId,
      id: employeeId.toString(),
      role: "EMPLOYEE",
      name: "Example Employee",
      active: true,
      accountStatus: "ACTIVE",
      mustChangePassword: false,
      authVersion: 0
    });
    const response = await request(app)
      .post(`/api/admin/employee-approvals/${new mongoose.Types.ObjectId()}/approve`)
      .set("Cookie", `token=${token}`)
      .send({ identityVerified: true });
    expect(response.status).toBe(403);
  });

  it("records identity verification and grants only the Employee role on approval", async () => {
    const adminId = new mongoose.Types.ObjectId();
    const employeeId = new mongoose.Types.ObjectId();
    const token = mockAuthenticatedUser({
      _id: adminId,
      id: adminId.toString(),
      role: "SUPER_ADMIN",
      name: "Super Admin",
      active: true,
      accountStatus: "ACTIVE",
      mustChangePassword: false,
      authVersion: 0
    });
    const employee: {
      _id: mongoose.Types.ObjectId;
      id: string;
      name: string;
      email: string;
      role: string;
      accountStatus: string;
      active: boolean;
      authVersion: number;
      identityVerifiedBy?: mongoose.Types.ObjectId;
      identityVerifiedAt?: Date;
      save: ReturnType<typeof vi.fn>;
    } = {
      _id: employeeId,
      id: employeeId.toString(),
      name: "Example Employee",
      email: "worker@cybergenix.com",
      role: "ADMIN_HR",
      accountStatus: "PENDING_APPROVAL",
      active: false,
      authVersion: 0,
      save: vi.fn().mockResolvedValue(undefined)
    };
    vi.spyOn(User, "findOne").mockReturnValue(Promise.resolve(employee) as never);
    vi.spyOn(Department, "exists").mockReturnValue(Promise.resolve(null) as never);
    vi.spyOn(Notification, "updateOne").mockReturnValue(Promise.resolve({}) as never);
    vi.spyOn(AuditLog, "create").mockReturnValue(Promise.resolve({}) as never);

    const response = await request(app)
      .post(`/api/admin/employee-approvals/${employeeId}/approve`)
      .set("Cookie", `token=${token}`)
      .send({ identityVerified: true, designation: "Engineer" });

    expect(response.status).toBe(200);
    expect(employee.accountStatus).toBe("ACTIVE");
    expect(employee.active).toBe(true);
    expect(employee.role).toBe("EMPLOYEE");
    expect(employee.identityVerifiedBy?.toString()).toBe(adminId.toString());
    expect(employee.identityVerifiedAt).toBeInstanceOf(Date);
    expect(employee.save).toHaveBeenCalledOnce();
  });

  it("rejects pending registrations, records the administrator, and keeps the account inactive", async () => {
    const adminId = new mongoose.Types.ObjectId();
    const employeeId = new mongoose.Types.ObjectId();
    const token = mockAuthenticatedUser({
      _id: adminId,
      id: adminId.toString(),
      role: "SUPER_ADMIN",
      name: "Super Admin",
      active: true,
      accountStatus: "ACTIVE",
      mustChangePassword: false,
      authVersion: 0
    });
    const employee: {
      _id: mongoose.Types.ObjectId;
      id: string;
      name: string;
      accountStatus: string;
      active: boolean;
      authVersion: number;
      rejectionReason?: string;
      rejectedBy?: mongoose.Types.ObjectId;
      save: ReturnType<typeof vi.fn>;
    } = {
      _id: employeeId,
      id: employeeId.toString(),
      name: "Example Employee",
      accountStatus: "PENDING_APPROVAL",
      active: false,
      authVersion: 0,
      save: vi.fn().mockResolvedValue(undefined)
    };
    vi.spyOn(User, "findOne").mockReturnValue(Promise.resolve(employee) as never);
    vi.spyOn(Notification, "updateOne").mockReturnValue(Promise.resolve({}) as never);
    vi.spyOn(AuditLog, "create").mockReturnValue(Promise.resolve({}) as never);

    const response = await request(app)
      .post(`/api/admin/employee-approvals/${employeeId}/reject`)
      .set("Cookie", `token=${token}`)
      .send({ reason: "Unable to verify applicant identity." });

    expect(response.status).toBe(200);
    expect(employee.accountStatus).toBe("REJECTED");
    expect(employee.active).toBe(false);
    expect(employee.rejectionReason).toBe("Unable to verify applicant identity.");
    expect(employee.rejectedBy?.toString()).toBe(adminId.toString());
    expect(employee.save).toHaveBeenCalledOnce();
  });
});
