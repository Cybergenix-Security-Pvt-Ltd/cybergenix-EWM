import { describe, expect, it } from "vitest";
import { Conversation } from "./models.js";
import { directConversationKey, startDirectConversationSchema } from "./chat.js";

describe("direct chat creation", () => {
  it("uses the same key regardless of which employee starts the conversation", () => {
    const first = "111111111111111111111111";
    const second = "222222222222222222222222";

    expect(directConversationKey(first, second)).toBe(directConversationKey(second, first));
    expect(directConversationKey(first, second)).not.toBe(directConversationKey(first, "333333333333333333333333"));
  });

  it("requires a valid employee ID and rejects extra creation fields", () => {
    expect(startDirectConversationSchema.safeParse({ employeeId: "111111111111111111111111" }).success).toBe(true);
    expect(startDirectConversationSchema.safeParse({ employeeId: "not-an-id" }).success).toBe(false);
    expect(startDirectConversationSchema.safeParse({
      employeeId: "111111111111111111111111",
      type: "GENERAL"
    }).success).toBe(false);
  });

  it("enforces unique sparse keys for direct conversations", () => {
    expect(Conversation.schema.indexes()).toContainEqual([
      { directKey: 1 },
      expect.objectContaining({ unique: true, sparse: true })
    ]);
  });
});
