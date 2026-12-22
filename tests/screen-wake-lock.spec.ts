import { expect, test, type Page } from "@playwright/test";
import en from "../src/locales/en.json" with { type: "json" };

type LockProbe = {
  requested: string[];
  releases: number;
  resolvePending?: () => void;
};

async function openPractice(page: Page, mode: "normal" | "pending" | "denied" = "normal") {
  const time = new Date("2026-12-02T12:00:00Z");
  await page.clock.install({ time });
  await page.clock.pauseAt(new Date(time.getTime() + 1000));
  await page.addInitScript(mode => {
    localStorage.setItem("breath-flow-language", "en");
    localStorage.setItem("still-settings", JSON.stringify({ sound: "silent", minutes: 1 }));
    const probe: LockProbe = { requested: [], releases: 0 };
    Object.defineProperty(window, "wakeLockProbe", { value: probe });
    Object.defineProperty(navigator, "wakeLock", {
      value: {
        request(type: string) {
          probe.requested.push(type);
          if (mode === "denied") return Promise.reject(new DOMException("Wake Lock denied", "NotAllowedError"));
          const lock = {
            released: false,
            async release() {
              lock.released = true;
              probe.releases++;
            },
          };
          if (mode === "pending" && probe.requested.length === 1) {
            return new Promise(resolve => { probe.resolvePending = () => resolve(lock); });
          }
          return Promise.resolve(lock);
        },
      },
    });
  }, mode);
  await page.goto("./");
  await page.locator('[data-home-choice="coherent"]').click();
}

function countLocks(page: Page) {
  return page.evaluate(() => {
    const { requested, releases } = (window as Window & { wakeLockProbe: LockProbe }).wakeLockProbe;
    return { requested, releases };
  });
}

test("holds the screen awake during preparation and practice, then releases on pause, completion and stop", async ({ page }) => {
  await openPractice(page);
  const circle = page.locator(".breath-circle");
  await expect.poll(() => countLocks(page)).toEqual({ requested: [], releases: 0 });

  await page.getByRole("button", { name: en.start, exact: true }).click();
  await expect(circle).toHaveAttribute("data-phase", "preparation");
  await expect.poll(() => countLocks(page)).toEqual({ requested: ["screen"], releases: 0 });
  await page.clock.runFor(3150);
  await expect(circle).toHaveAttribute("data-phase", "0");
  expect(await countLocks(page)).toEqual({ requested: ["screen"], releases: 0 });

  await page.getByRole("button", { name: en.pause, exact: true }).click();
  await expect.poll(() => countLocks(page)).toEqual({ requested: ["screen"], releases: 1 });
  await page.getByRole("button", { name: en.resume, exact: true }).click();
  await expect.poll(() => countLocks(page)).toEqual({ requested: ["screen", "screen"], releases: 1 });
  await page.clock.fastForward(67_000);
  await expect(circle).toHaveAttribute("data-status", "completed");
  await expect.poll(() => countLocks(page)).toEqual({ requested: ["screen", "screen"], releases: 2 });

  await page.getByRole("button", { name: en.restart, exact: true }).click();
  await expect.poll(() => countLocks(page)).toEqual({ requested: ["screen", "screen", "screen"], releases: 2 });
  await page.getByRole("button", { name: en.stop, exact: true }).click();
  await expect.poll(() => countLocks(page)).toEqual({ requested: ["screen", "screen", "screen"], releases: 3 });
});

test("releases a pending Wake Lock when the page becomes hidden and reacquires it on resume", async ({ page }) => {
  await openPractice(page, "pending");
  await page.getByRole("button", { name: en.start, exact: true }).click();
  await expect.poll(() => countLocks(page)).toEqual({ requested: ["screen"], releases: 0 });
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator(".breath-circle")).toHaveAttribute("data-status", "paused");
  await page.evaluate(() => {
    (window as Window & { wakeLockProbe: LockProbe }).wakeLockProbe.resolvePending?.();
  });
  await expect.poll(() => countLocks(page)).toEqual({ requested: ["screen"], releases: 1 });

  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: false, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator(".breath-circle")).toHaveAttribute("data-status", "paused");
  expect(await countLocks(page)).toEqual({ requested: ["screen"], releases: 1 });
  await page.getByRole("button", { name: en.resume, exact: true }).click();
  await expect.poll(() => countLocks(page)).toEqual({ requested: ["screen", "screen"], releases: 1 });
});

test("practice still advances when the device denies Wake Lock", async ({ page }) => {
  await openPractice(page, "denied");
  await page.getByRole("button", { name: en.start, exact: true }).click();
  await expect.poll(() => countLocks(page)).toEqual({ requested: ["screen"], releases: 0 });
  await page.clock.runFor(3150);
  await expect(page.locator(".breath-circle")).toHaveAttribute("data-phase", "0");
  await page.clock.runFor(2000);
  await expect(page.locator(".remaining-value")).not.toHaveText("01:06");
});
