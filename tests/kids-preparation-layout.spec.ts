import { expect, test } from "@playwright/test";
import en from "../src/locales/en.json" with { type: "json" };
import he from "../src/locales/he.json" with { type: "json" };
import ja from "../src/locales/ja.json" with { type: "json" };

const foregrounds = {
  "flower-candle": ".kids-illustration",
  "bee-breathing": ".bee-flight-area",
  "magic-balloon": ".kids-circle .magic-balloon-layers",
};

for (const [language, t] of Object.entries({ en, he, ja })) {
  for (const [practice, foregroundSelector] of Object.entries(foregrounds)) {
    test(`${practice} ${language}: preparation stays inside the circle at regular and enlarged text sizes`, async ({ page }) => {
      const time = new Date("2026-12-02T12:00:00Z");
      await page.clock.install({ time });
      await page.clock.pauseAt(new Date(time.getTime() + 1000));
      await page.addInitScript(language => {
        localStorage.setItem("breath-flow-language", language);
        localStorage.setItem("still-settings", JSON.stringify({ sound: "silent" }));
        for (const id of ["flower-candle", "bee", "magic-balloon"]) {
          localStorage.setItem(`breath-flow-${id}-introduction`, JSON.stringify({ version: 1, he: { enabled: false } }));
        }
      }, language);
      await page.setViewportSize({ width: 320, height: 568 });
      await page.goto("./");
      await page.locator(".explore-choice").click();
      await page.getByRole("button", { name: t.categoryKids, exact: true }).click();
      await page.locator(`[data-practice="${practice}"]`).click();
      await page.getByRole("button", { name: t.start, exact: true }).click();

      const circle = page.locator(".kids-circle .breath-circle");
      const count = circle.locator(".phase-count");
      const heading = circle.locator("h2");
      const foreground = page.locator(foregroundSelector);
      const hint = page.locator(".phase-guidance");
      const water = circle.locator(".water");
      await expect(circle).toHaveAttribute("data-phase", "preparation");
      await expect(page.locator("html")).toHaveAttribute("dir", language === "he" ? "rtl" : "ltr");
      await expect(heading).toHaveText(t.preparationInstruction);
      await expect(hint).toHaveText(t.preparationHint);
      await expect(hint).toBeVisible();
      await expect(count).toHaveText("3");
      await expect(water).toHaveAttribute("style", "height: 100%;");
      await expect(foreground).toBeHidden();

      for (const [width, height] of [[320, 568], [568, 320], [1280, 900]]) {
        await page.setViewportSize({ width, height });
        for (const fontSize of [16, 32]) {
          await page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, fontSize);
          await circle.scrollIntoViewIfNeeded();
          await expect(heading).toBeInViewport({ ratio: 1 });
          await expect(count).toBeInViewport({ ratio: 1 });
          const layout = await circle.evaluate(node => {
            const bounds = node.getBoundingClientRect();
            const centerX = bounds.x + bounds.width / 2;
            const centerY = bounds.y + bounds.height / 2;
            const radius = bounds.width / 2 - 2;
            const labels = [...node.querySelectorAll(".circle-label h2, .phase-count")];
            const [title, digit] = labels.map(label => label.getBoundingClientRect());
            const inside = labels.every(label => {
              const text = document.createRange();
              text.selectNodeContents(label);
              return [...text.getClientRects()].every(rect =>
                [rect.left, rect.right].every(x => [rect.top, rect.bottom].every(y =>
                  Math.hypot(x - centerX, y - centerY) <= radius)));
            });
            return {
              inside,
              centered: [title, digit].every(rect => Math.abs(rect.x + rect.width / 2 - centerX) < 1),
              gap: digit.top - title.bottom,
              groupCenter: Math.abs((title.top + digit.bottom) / 2 - centerY),
            };
          });
          const caseName = `${width}×${height}, ${fontSize}px text`;
          expect(layout, caseName).toMatchObject({ inside: true, centered: true });
          expect(layout.gap, caseName).toBeGreaterThan(0);
          expect(layout.gap, caseName).toBeLessThan(18);
          expect(layout.groupCenter, caseName).toBeLessThan(1);
        }
      }

      await page.setViewportSize({ width: 320, height: 568 });
      await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
      const size = () => circle.evaluate(node => [node.clientWidth, node.clientHeight]);
      const initialSize = await size();
      await page.clock.runFor(1020);
      await expect(count).toHaveText("2");
      const fill = await water.evaluate(node => parseFloat((node as HTMLElement).style.height));
      expect(fill).toBeGreaterThan(60);
      expect(fill).toBeLessThan(70);
      await page.clock.runFor(1000);
      await expect(count).toHaveText("1");
      await page.clock.runFor(970);
      await expect(circle).toHaveAttribute("data-phase", "preparation");
      await expect(foreground).toBeHidden();
      await page.clock.runFor(300);
      await expect(circle).toHaveAttribute("data-phase", "0");
      await expect(heading).toHaveText(t.inhale);
      await expect(foreground).toBeVisible();
      expect(await size()).toEqual(initialSize);

      await page.getByRole("button", { name: t.restart, exact: true }).click();
      await expect(count).toHaveText("3");
      await expect(foreground).toBeHidden();
    });
  }
}
