import { describe, expect, it } from "vitest";
import {
  canAccessProject, canAssignEmployeeRole, canAssignProjectManager, canManageProject, canManageTask, canUpdateTask
} from "./work-permissions.js";

const creator = "employee-creator";
const manager = "project-manager";
const member = "employee-member";
const assigned = "employee-assignee";

const project = { creator, manager, members: [creator, manager, member, assigned] };
const task = { creator: member, assignees: [assigned] };

describe("project and task permissions", () => {
  it.each(["SUPER_ADMIN", "ADMIN_HR"])("%s has company-wide project and task oversight", role => {
    expect(canAccessProject(role, "outside-user", project)).toBe(true);
    expect(canManageProject(role, "outside-user", project)).toBe(true);
    expect(canManageTask(role, "outside-user", task, project)).toBe(true);
  });

  it("allows a project creator to manage the project without granting system roles", () => {
    expect(canManageProject("EMPLOYEE", creator, project)).toBe(true);
    expect(canAssignProjectManager("EMPLOYEE")).toBe(false);
    expect(canAssignEmployeeRole("EMPLOYEE", "EMPLOYEE", "PROJECT_MANAGER")).toBe(false);
  });

  it("lets a project manager manage assigned projects but not global roles", () => {
    expect(canAccessProject("PROJECT_MANAGER", manager, project)).toBe(true);
    expect(canManageProject("PROJECT_MANAGER", manager, project)).toBe(true);
    expect(canAssignProjectManager("PROJECT_MANAGER")).toBe(false);
    expect(canAssignEmployeeRole("PROJECT_MANAGER", "EMPLOYEE", "ADMIN_HR")).toBe(false);
  });

  it("lets an employee member create and update their assigned work, not manage others' tasks", () => {
    expect(canAccessProject("EMPLOYEE", member, project)).toBe(true);
    expect(canManageProject("EMPLOYEE", member, project)).toBe(false);
    expect(canManageTask("EMPLOYEE", member, task, project)).toBe(true);
    expect(canUpdateTask("EMPLOYEE", assigned, task, project)).toBe(true);
    expect(canUpdateTask("EMPLOYEE", member, { creator: "another-user", assignees: [] }, project)).toBe(false);
  });

  it("enforces permitted role assignment for Admin and Super Admin", () => {
    expect(canAssignEmployeeRole("ADMIN_HR", "EMPLOYEE", "PROJECT_MANAGER")).toBe(true);
    expect(canAssignEmployeeRole("ADMIN_HR", "EMPLOYEE", "ADMIN_HR")).toBe(false);
    expect(canAssignEmployeeRole("ADMIN_HR", "SUPER_ADMIN", "EMPLOYEE")).toBe(false);
    expect(canAssignEmployeeRole("SUPER_ADMIN", "ADMIN_HR", "SUPER_ADMIN")).toBe(true);
  });

  it("does not grant access to users outside project membership", () => {
    expect(canAccessProject("EMPLOYEE", "outside-user", project)).toBe(false);
    expect(canManageProject("EMPLOYEE", "outside-user", project)).toBe(false);
  });
});
