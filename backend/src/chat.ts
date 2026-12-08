import { z } from "zod";

export const startDirectConversationSchema = z.object({
  employeeId: z.string().regex(/^[a-f\d]{24}$/i)
}).strict();

export function directConversationKey(firstId: string, secondId: string) {
  return [firstId, secondId].sort().join(":");
}
