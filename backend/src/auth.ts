import type { Request, Response, NextFunction } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { User } from "./models.js";

export type AuthUser = { id: string; role: string; name?: string; department?: string; authVersion?: number };
export type AuthRequest = Request & { user?: AuthUser };

export function canAccessDuringPasswordChange(method: string, path: string) {
  return method === "POST" && path === "/api/auth/change-password";
}

export function signToken(user: AuthUser) {
  return jwt.sign(user, process.env.JWT_SECRET || "development-only-secret", { expiresIn: "8h" });
}

export async function authenticate(req: AuthRequest, res: Response, next: NextFunction) {
  const token = req.cookies?.token || (req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7) : undefined);
  if (!token) return res.status(401).json({ error: "Authentication required" });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || "development-only-secret") as JwtPayload & AuthUser;
    const user = await User.findById(payload.id).select("name role department active accountStatus mustChangePassword authVersion");
    if (!user || !user.active || user.accountStatus !== "ACTIVE" || (payload.authVersion ?? 0) !== (user.authVersion ?? 0)) {
      return res.status(401).json({ error: "Session is no longer valid" });
    }
    if (user.mustChangePassword && !canAccessDuringPasswordChange(req.method, req.path)) {
      return res.status(403).json({ error: "Password change required", code: "PASSWORD_CHANGE_REQUIRED" });
    }
    req.user = { id: user.id, name: user.name, role: user.role, department: user.department?.toString(), authVersion: user.authVersion };
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired session" });
  }
}

export function authorize(...roles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) return res.status(403).json({ error: "Insufficient permissions" });
    next();
  };
}
