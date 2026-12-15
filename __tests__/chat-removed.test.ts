jest.mock("@/app/lib/prisma", () => ({ prisma: {} }));

import { REMOVED_MESSAGE_TEXT, visibleChatText } from "@/app/lib/chat-removed";

describe("visibleChatText", () => {
  it("returns the real text when the message is not removed", () => {
    expect(visibleChatText("hello", null)).toBe("hello");
    expect(visibleChatText("hello", undefined)).toBe("hello");
  });

  it("returns the notice, never the original text, when support removed the message", () => {
    const out = visibleChatText("something bad", new Date());
    expect(out).toBe(REMOVED_MESSAGE_TEXT);
    expect(out).not.toContain("something bad");
  });
});
