import bcrypt from "bcryptjs";

export const passwordSchemaMessage =
  "Use at least 12 characters with uppercase and lowercase letters, a number, and a symbol";

export type AccountStatus = "PENDING_APPROVAL" | "ACTIVE" | "REJECTED" | "SUSPENDED" | "DEACTIVATED";

export function isCompanyEmail(email: string) {
  return /^[^@\s]+@cybergenix\.com$/i.test(email.trim());
}

export function loginBlockReason(account: { accountStatus: AccountStatus; active: boolean }) {
  if (account.accountStatus === "PENDING_APPROVAL") return "PENDING_APPROVAL";
  if (account.accountStatus === "REJECTED") return "ACCOUNT_REJECTED";
  if (account.accountStatus === "SUSPENDED") return "ACCOUNT_SUSPENDED";
  if (account.accountStatus !== "ACTIVE" || !account.active) return "ACCOUNT_INACTIVE";
  return null;
}

export function isStrongPassword(password: string) {
  return password.length >= 12 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password);
}

export function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}
