import { z } from "zod";

export const employeeRegistrationSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().transform(value => value.toLowerCase()),
  password: z.string(),
  confirmPassword: z.string(),
  phoneNumber: z.string().trim().min(7).max(24)
}).strict();
