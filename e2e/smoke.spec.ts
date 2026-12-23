import { expect, test } from "@playwright/test";
import { Person } from "./person.ts";

test("two people meet, walk, write and come back after a lost connection", async ({ browser }) => {
  const [a, b] = await Promise.all([
    Person.enter(browser, "Amina"),
    Person.enter(browser, "Šaćir"),
  ]);
  await expect.poll(() => a.sees("Šaćir")).not.toBeNull();
  await expect.poll(() => b.sees("Amina")).not.toBeNull();

  const before = (await b.sees("Amina"))!;
  await a.walkTo(before.x > 0 ? -5 : 5, 5);
  await expect
    .poll(async () => {
      const now = (await b.sees("Amina"))!;
      return Math.hypot(now.x - before.x, now.z - before.z);
    })
    .toBeGreaterThan(1);

  const field = a.page.getByLabel("Write a message");
  await field.fill("Selam <b>svima</b>");
  await field.press("Enter");
  await expect(b.page.getByRole("log")).toContainText("Selam <b>svima</b>");

  const place = await a.position();
  await a.dropConnection();
  await expect(a.page.getByText("Reconnecting")).toBeVisible();
  await expect(a.page.getByText("Reconnecting")).toBeHidden();
  const back = await a.position();
  expect(Math.hypot(back.x - place.x, back.z - place.z)).toBeLessThan(1);
  await expect.poll(() => b.sees("Amina")).not.toBeNull();

  // Closing the page is leaving, so nobody is left standing there.
  await a.page.goto("about:blank");
  await expect.poll(() => b.sees("Amina"), { timeout: 5000 }).toBeNull();
  expect([...a.errors, ...b.errors]).toEqual([]);
});

test("voices fade with distance and come from the right side", async ({ browser }) => {
  const [speaker, listener] = await Promise.all([
    Person.enter(browser, "Emir"),
    Person.enter(browser, "Lejla"),
  ]);
  const hearing = () => listener.page.locator(".voice").getAttribute("data-hearing");
  await Promise.all([speaker.walkTo(-20, 20), listener.walkTo(-17, 20)]);
  await expect(listener.page.getByText("You can hear people nearby")).toBeVisible();

  await speaker.page.getByRole("button", { name: "Turn microphone on" }).click();
  await expect(speaker.page.getByText("People nearby can hear you")).toBeVisible();
  await expect.poll(hearing).toBe("1");

  await listener.face(-17, -100); // Looking north, the speaker is to the west: on the left.
  await listener.page.waitForTimeout(300);
  const near = await listener.loudest();
  expect(near.left).toBeGreaterThan(0.01);
  expect(near.left).toBeGreaterThan(near.right * 3);

  await listener.face(-17, 100);
  await listener.page.waitForTimeout(300);
  const turned = await listener.loudest();
  expect(turned.right).toBeGreaterThan(turned.left * 3);

  await listener.walkTo(-2, 20);
  const far = await listener.loudest();
  const total = (l: { left: number; right: number }) => Math.hypot(l.left, l.right);
  expect(total(far)).toBeGreaterThan(0);
  expect(total(far)).toBeLessThan(total(near) * 0.7);

  await listener.walkTo(15, 20);
  await expect.poll(hearing).toBe("0");
  expect(total(await listener.loudest())).toBeLessThan(0.0001);
  console.log("loudness near", near, "turned", turned, "18 m", far);
  expect([...speaker.errors, ...listener.errors]).toEqual([]);
});
