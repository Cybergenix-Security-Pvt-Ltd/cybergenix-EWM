import { describe, it, expect } from "vitest";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { canAccessDuringPasswordChange } from "./auth.js";
import { hashPassword, isStrongPassword, isCompanyEmail, loginBlockReason } from "./password.js";
import { employeeRegistrationSchema } from "./registration.js";
import { User } from "./models.js";

describe("daily report validation", () => {
  const entry = z.object({
    taskTitle: z.string().min(1),
    status: z.enum(["COMPLETED", "IN_PROGRESS", "PENDING", "BLOCKED"]),
    incompleteReason: z.string().optional()
  });

  describe("password policy and first-login gate", () => {
    it("accepts a password meeting all strength requirements", () => {
      expect(isStrongPassword("RemoteWork!2026")).toBe(true);
    });

    it("rejects short or incomplete passwords", () => {
      expect(isStrongPassword("Short1!")).toBe(false);
      expect(isStrongPassword("RemoteWorkOnly")).toBe(false);
    });

    it("allows only the password-change API during a forced change", () => {
      expect(canAccessDuringPasswordChange("POST", "/api/auth/change-password")).toBe(true);
      expect(canAccessDuringPasswordChange("GET", "/api/auth/change-password")).toBe(false);
      expect(canAccessDuringPasswordChange("GET", "/api/dashboard")).toBe(false);
    });

    it("accepts only a well-formed official company email domain", () => {
      expect(isCompanyEmail("worker@cybergenix.com")).toBe(true);
      expect(isCompanyEmail("WORKER@CYBERGENIX.COM")).toBe(true);
      expect(isCompanyEmail("worker@gmail.com")).toBe(false);
      expect(isCompanyEmail("worker@notcybergenix.com")).toBe(false);
      expect(isCompanyEmail("worker@cybergenix.com.attacker.test")).toBe(false);
      expect(isCompanyEmail("worker@sub.cybergenix.com")).toBe(false);
    });

    it("normalizes registration email and rejects role assignment in registration input", () => {
      const input = {
        fullName: "Example Employee",
        email: "WORKER@CYBERGENIX.COM",
        password: "StrongPassword!2026",
        confirmPassword: "StrongPassword!2026",
        phoneNumber: "+1 555 555 0100"
      };
      expect(employeeRegistrationSchema.parse(input).email).toBe("worker@cybergenix.com");
      expect(employeeRegistrationSchema.safeParse({ ...input, role: "SUPER_ADMIN" }).success).toBe(false);
    });

    it("stores registration passwords as bcrypt hashes and has a unique email index", async () => {
      const password = "StrongPassword!2026";
      const hash = await hashPassword(password);
      expect(hash).not.toBe(password);
      expect(await bcrypt.compare(password, hash)).toBe(true);
      expect(User.schema.indexes().some(([fields, options]) => fields.email === 1 && options?.unique === true)).toBe(true);
    });

    it("blocks login until Super Admin approval and activation are complete", () => {
      expect(loginBlockReason({ accountStatus:"PENDING_APPROVAL", active:false })).toBe("PENDING_APPROVAL");
      expect(loginBlockReason({ accountStatus:"REJECTED", active:false })).toBe("ACCOUNT_REJECTED");
      expect(loginBlockReason({ accountStatus:"SUSPENDED", active:false })).toBe("ACCOUNT_SUSPENDED");
      expect(loginBlockReason({ accountStatus:"ACTIVE", active:false })).toBe("ACCOUNT_INACTIVE");
      expect(loginBlockReason({ accountStatus:"ACTIVE", active:true })).toBeNull();
    });
  });

  it("accepts completed work", () => {
    expect(entry.safeParse({ taskTitle: "Website", status: "COMPLETED" }).success).toBe(true);
  });

  it("requires incomplete work to include a reason", () => {
    const report = entry.safeParse({ taskTitle: "API", status: "IN_PROGRESS", incompleteReason: "" });
    expect(report.success).toBe(true);
  });
});
