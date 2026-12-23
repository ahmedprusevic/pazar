import { expect, test } from "vitest";
import { LinkStatus } from "./link-status.ts";

test("silence from the server is noticed before the connection formally breaks", () => {
  const link = new LinkStatus(0);
  link.heard(1000);
  expect(link.at(2400)).toBe("connected");
  expect(link.at(2600)).toBe("reconnecting");
  link.heard(2700);
  expect(link.at(2800)).toBe("connected");
});

test("a drop lasts until the return, and a lost connection stays lost", () => {
  const link = new LinkStatus(0);
  link.drop();
  link.heard(100);
  expect(link.at(100)).toBe("reconnecting");
  link.restore(200);
  expect(link.at(300)).toBe("connected");
  link.lose();
  link.restore(400);
  link.heard(400);
  expect(link.at(400)).toBe("lost");
});
