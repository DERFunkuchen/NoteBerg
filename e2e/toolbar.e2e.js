import { createQuickNote } from "./support/app.js";
import { expect, test } from "./support/fixtures.js";
import { expectVisiblySelected, lookOf } from "./support/styles.js";

// The class that marks a control selected is set by JS (unit-tested). That it
// LOOKS selected is CSS, which only a real browser applies — and which has
// broken before while every unit test stayed green. Each theme has its own
// rules (e.g. `.theme-dark` overrides), so both are covered.
for (const theme of ["light", "dark"]) {
  test.describe(`selected state is visible (${theme} theme)`, () => {
    test.use({ theme });

    test.beforeEach(async ({ page }) => {
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await createQuickNote(page, "Toolbar");
    });

    test("mode buttons", async ({ page }) => {
      const pan = page.locator("#nc-tool-pan");
      for (const id of ["draw", "text", "lasso", "eraser"]) {
        const tool = page.locator(`#nc-tool-${id}`);
        await tool.click();
        await expectVisiblySelected(tool, pan, `${id} mode button`);
      }
    });

    test("pen presets", async ({ page }) => {
      await page.click("#nc-tool-draw");
      const presets = page.locator(".note-canvas-toolbar__preset-btn");
      await expect(presets.first()).toBeVisible();
      await expect(presets.first()).toHaveClass(/preset-btn--active/);

      await presets.nth(2).click();
      await expect(presets.nth(2)).toHaveClass(/preset-btn--active/);

      await expectVisiblySelected(
        presets.nth(2),
        presets.nth(0),
        "selected pen preset vs previous",
      );
      await expectVisiblySelected(presets.nth(2), presets.nth(1), "selected pen preset vs other");
    });

    test("pen colour swatches", async ({ page }) => {
      await page.click("#nc-tool-draw");
      await page.click(".note-canvas-toolbar__expand-btn"); // swatches live in the expanded panel
      const swatches = page.locator(".note-canvas-toolbar__color-swatch");
      await expect(swatches.first()).toBeVisible();

      await swatches.nth(1).click();
      await expect(swatches.nth(1)).toHaveClass(/color-swatch--active/);
      await expectVisiblySelected(swatches.nth(1), swatches.nth(2), "selected colour swatch");
    });

    test("scratch-out toggle", async ({ page }) => {
      await page.click("#nc-tool-draw");
      const toggle = page.locator(".note-canvas-toolbar__scratch-out-btn");
      await expect(toggle).toHaveAttribute("aria-pressed", "true");
      const on = await lookOf(toggle);
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-pressed", "false");
      await expect.poll(() => lookOf(toggle)).not.toEqual(on);
    });

    test("eraser modes", async ({ page }) => {
      await page.click("#nc-tool-eraser");
      const modes = page.locator(".note-canvas-toolbar__eraser-mode-btn");
      await expect(modes.first()).toBeVisible();

      await modes.nth(1).click();
      await expect(modes.nth(1)).toHaveClass(/eraser-mode-btn--active/);
      await expectVisiblySelected(modes.nth(1), modes.nth(0), "selected eraser mode");
    });

    test("page backgrounds", async ({ page }) => {
      await page.click("#nc-tool-options");
      const backgrounds = page.locator(".background-option");
      await expect(backgrounds.first()).toBeVisible();

      await backgrounds.nth(2).click();
      await expect(backgrounds.nth(2)).toHaveClass(/option-btn--active/);
      await expectVisiblySelected(backgrounds.nth(2), backgrounds.nth(1), "selected background");
    });
  });
}

test.describe("on a phone in landscape", () => {
  test.use({ hasTouch: true, viewport: { width: 740, height: 360 } });

  test("a finger scrolls the pen toolbar to its last button", async ({ page }) => {
    await createQuickNote(page, "Landscape");
    await page.click("#nc-tool-draw");
    const toggle = page.locator(".note-canvas-toolbar__scratch-out-btn");
    await expect(toggle).not.toBeInViewport();

    const { x, y, width, height } = await page
      .locator(".note-canvas-toolbar__pen-dialog")
      .boundingBox();
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, touchY) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: touchY === undefined ? [] : [{ x: x + width / 2, y: touchY }],
      });
    const from = y + height - 20;
    await touch("touchStart", from);
    for (let moved = 10; moved <= 180; moved += 10) await touch("touchMove", from - moved);
    await touch("touchEnd");

    await expect(toggle).toBeInViewport({ ratio: 0.99 });
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
  });
});

// Settings › Appearance › Writing hand. Where the bars hang is CSS alone, under
// one class on the editor root (unit-tested): only a real browser lays it out.
test.describe("left-handed layout", () => {
  /** Edges of the first element matching `selector`, in viewport px. */
  async function edges(page, selector) {
    const locator = page.locator(selector).first();
    await expect(locator).toBeVisible();
    const { x, y, width, height } = await locator.boundingBox();
    return { left: x, top: y, right: x + width, bottom: y + height, width, height };
  }

  /** Same place, give or take a pixel of rounding. */
  const expectSameEdge = (actual, expected, what) =>
    expect(Math.abs(actual - expected), `${what}: ${actual} vs ${expected}`).toBeLessThanOrEqual(1);

  const overlap = (a, b) =>
    a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;

  test.describe("for a left-handed user", () => {
    test.beforeEach(async ({ page }) => {
      // The same key displayPrefs.js persists to; the note reads it when it loads
      await page.evaluate(() => localStorage.setItem("handedness", "left"));
      await createQuickNote(page, "Left-handed");
    });

    test("the editor is marked left-handed", async ({ page }) => {
      await expect(page.locator(".note-canvas")).toHaveClass(/note-canvas--left-handed/);
    });

    test("the pen bar hangs on the right edge", async ({ page }) => {
      await page.click("#nc-tool-draw");
      const editor = await edges(page, ".note-canvas");
      const pen = await edges(page, ".note-canvas-toolbar__pen-dialog");

      expectSameEdge(pen.right, editor.right, "right edge of the pen bar");
      // Really moved, not stretched across the note
      expect(pen.left).toBeGreaterThan(editor.left + editor.width / 2);
    });

    test("the presets stay at the edge when the pen settings open, towards the page", async ({
      page,
    }) => {
      await page.click("#nc-tool-draw");
      await page.click(".note-canvas-toolbar__expand-btn");
      const editor = await edges(page, ".note-canvas");
      const presets = await edges(page, ".note-canvas-toolbar__presets");
      const settings = await edges(page, ".note-canvas-toolbar__settings-container");
      const pen = await edges(page, ".note-canvas-toolbar__pen-dialog");

      expectSameEdge(presets.right, editor.right, "right edge of the presets");
      expectSameEdge(pen.right, editor.right, "right edge of the expanded pen bar");
      expect(settings.right, "the settings lie left of the presets").toBeLessThanOrEqual(
        presets.left + 1,
      );
      expect(settings.left, "the settings stay inside the editor").toBeGreaterThanOrEqual(
        editor.left - 1,
      );
    });

    test("the sound button is beside the pen bar, not under it", async ({ page }) => {
      await page.click("#nc-tool-draw");
      const pen = await edges(page, ".note-canvas-toolbar__pen-dialog");
      const trigger = page.locator(".sound-dialog__trigger-btn");
      test.skip((await trigger.count()) === 0, "this build shows no sound button");
      const sound = await edges(page, ".sound-dialog__trigger-btn");

      expect(overlap(sound, pen), "sound button under the pen bar").toBe(false);
      expect(sound.right, "the sound button is left of the pen bar").toBeLessThanOrEqual(
        pen.left + 1,
      );
    });

    test("the eraser bar hangs on the right edge", async ({ page }) => {
      await page.click("#nc-tool-eraser");
      const editor = await edges(page, ".note-canvas");
      const eraser = await edges(page, ".note-canvas-toolbar__eraser-dialog");

      expectSameEdge(eraser.right, editor.right, "right edge of the eraser bar");
      expect(eraser.left).toBeGreaterThan(editor.left + editor.width / 2);
    });

    test("the bars return to the left edge at once when right-handed is chosen over the open note", async ({
      page,
    }) => {
      await page.evaluate(() => {
        localStorage.setItem("handedness", "right");
        // What the settings dialog announces over the open note
        window.dispatchEvent(new CustomEvent("handednesschange"));
      });
      await expect(page.locator(".note-canvas")).not.toHaveClass(/note-canvas--left-handed/);
      await page.click("#nc-tool-draw");
      const editor = await edges(page, ".note-canvas");
      const pen = await edges(page, ".note-canvas-toolbar__pen-dialog");
      expectSameEdge(pen.left, editor.left, "left edge of the pen bar");
    });
  });

  test("is off by default: the pen bar hangs on the left edge", async ({ page }) => {
    await createQuickNote(page, "Right-handed");
    await expect(page.locator(".note-canvas")).not.toHaveClass(/note-canvas--left-handed/);
    await page.click("#nc-tool-draw");
    const editor = await edges(page, ".note-canvas");
    const pen = await edges(page, ".note-canvas-toolbar__pen-dialog");

    expectSameEdge(pen.left, editor.left, "left edge of the pen bar");
    expect(pen.right).toBeLessThan(editor.left + editor.width / 2);
  });
});
