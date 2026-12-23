import { expect, test } from "vitest";
import { parseChatSend } from "./chat.ts";

test("chat text is trimmed, 1 to 200 characters", () => {
  expect(parseChatSend({ channel: "near", text: " selam " })).toEqual({
    channel: "near",
    text: "selam",
  });
  expect(parseChatSend({ channel: "near", text: " " })).toBeNull();
  expect(parseChatSend({ channel: "near", text: "š".repeat(200) })?.text).toHaveLength(200);
  expect(parseChatSend({ channel: "world", text: "x".repeat(201) })).toBeNull();
  expect(parseChatSend({ channel: "admin", text: "x" })).toBeNull();
  expect(parseChatSend(undefined)).toBeNull();
});
