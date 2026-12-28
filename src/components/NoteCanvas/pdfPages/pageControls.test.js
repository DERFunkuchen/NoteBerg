/**
 * The floating page button and its menu (pdf_pages_design.md §5.1): the button
 * is placed again when another control appears, changes or goes, or the
 * window resizes (none of which scrolls); the menu closes on Escape and with
 * the note.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  closePageMenu,
  renderPageButton,
  showPageMenu,
  stopPageButton,
  updatePageButton,
} from "./pageControls.js";

function editor() {
  const containerElement = document.createElement("div");
  const scroller = document.createElement("div");
  scroller.className = "note-canvas__scroller-container";
  containerElement.appendChild(scroller);
  document.body.appendChild(containerElement);
  const nc = {
    readOnly: false,
    containerElement,
    pagesInOrder: () => [{ id: "p1", x: 0, y: 0, width: 1200, height: 1700 }],
    _getFrameContext: vi.fn(() => ({
      scrollLeft: 0,
      scrollTop: 0,
      zoom: 1,
      offsetX: 0,
      viewportWidth: 1400,
      viewportHeight: 900,
    })),
  };
  return { nc, scroller };
}

const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

/**
 * An editor 1400 by 900 with a real size (jsdom lays nothing out), holding a
 * page of `pageWidth`: a full-width page puts the button in the editor's
 * top-right corner, where the left-handed layout hangs the pen and eraser bars.
 */
function sizedEditor(pageWidth = 1400) {
  const { nc, scroller } = editor();
  nc.pagesInOrder = () => [{ id: "p1", x: 0, y: 0, width: pageWidth, height: 1700 }];
  scroller.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    right: 1400,
    bottom: 900,
    width: 1400,
    height: 900,
  });
  return { nc, scroller };
}

beforeEach(() => {
  document.body.innerHTML = "";
});
afterEach(() => closePageMenu());

describe("the page button", () => {
  it("is placed again when another control appears or changes, without a scroll", async () => {
    const { nc, scroller } = editor();
    renderPageButton(nc);
    const placed = nc._getFrameContext.mock.calls.length;

    // The navigator's toggle appears, then opens (a class change)
    const toggle = document.createElement("button");
    toggle.className = "note-navigator__toggle-btn";
    scroller.appendChild(toggle);
    await frame();
    expect(nc._getFrameContext.mock.calls.length).toBe(placed + 1);
    toggle.classList.add("note-navigator__toggle-btn--open");
    await frame();
    expect(nc._getFrameContext.mock.calls.length).toBe(placed + 2);
    stopPageButton(nc);
  });

  it("is placed again when the window resizes", async () => {
    const { nc } = editor();
    renderPageButton(nc);
    const placed = nc._getFrameContext.mock.calls.length;
    window.dispatchEvent(new Event("resize"));
    await frame();
    expect(nc._getFrameContext.mock.calls.length).toBe(placed + 1);
    stopPageButton(nc);
  });

  it("sorts the pages again only when the media list changed, not every frame", () => {
    const { nc } = editor();
    const items = [];
    nc.mediaManager = { version: 1, getItems: () => items };
    nc.pagesInOrder = vi.fn(() => [{ id: "p1", x: 0, y: 0, width: 1200, height: 1700 }]);
    renderPageButton(nc);
    const sorted = nc.pagesInOrder.mock.calls.length;
    for (let i = 0; i < 5; i++) updatePageButton(nc);
    expect(nc.pagesInOrder.mock.calls.length).toBe(sorted);
    nc.mediaManager.version = 2;
    updatePageButton(nc);
    expect(nc.pagesInOrder.mock.calls.length).toBe(sorted + 1);
    stopPageButton(nc);
  });

  it("sits in the top-right corner of a page as wide as the editor", () => {
    const { nc } = sizedEditor();
    renderPageButton(nc);
    expect(nc._pdfControlsEl.hidden).toBe(false);
    expect(nc._pdfControlsEl.style.left).toBe("1350px");
    expect(nc._pdfControlsEl.style.top).toBe("10px");
    stopPageButton(nc);
  });

  it("moves left by the column of the pen and eraser bars in the left-handed layout, and stays shown", () => {
    const { nc } = sizedEditor();
    nc.containerElement.classList.add("note-canvas--left-handed");
    renderPageButton(nc);
    expect(nc._pdfControlsEl.hidden).toBe(false);
    // 1400 wide, less the 40px column, the 10px margin and the 40px button
    expect(nc._pdfControlsEl.style.left).toBe("1310px");
    expect(nc._pdfControlsEl.style.top).toBe("10px");
    stopPageButton(nc);
  });

  it("stays where it is in the left-handed layout when the page ends before the bars", () => {
    for (const leftHanded of [false, true]) {
      const { nc } = sizedEditor(1200);
      nc.containerElement.classList.toggle("note-canvas--left-handed", leftHanded);
      renderPageButton(nc);
      expect(nc._pdfControlsEl.hidden).toBe(false);
      expect(nc._pdfControlsEl.style.left).toBe("1150px");
      expect(nc._pdfControlsEl.style.top).toBe("10px");
      stopPageButton(nc);
    }
  });

  it("keeps the bars' column clear down the whole height of the editor", () => {
    const { nc } = sizedEditor();
    nc.containerElement.classList.add("note-canvas--left-handed");
    // Scrolled half-way down the page: the button sticks to the viewport's top
    nc._getFrameContext = vi.fn(() => ({
      scrollLeft: 0,
      scrollTop: 800,
      zoom: 1,
      offsetX: 0,
      viewportWidth: 1400,
      viewportHeight: 900,
    }));
    renderPageButton(nc);
    expect(nc._pdfControlsEl.hidden).toBe(false);
    expect(nc._pdfControlsEl.style.left).toBe("1310px");
    expect(nc._pdfControlsEl.style.top).toBe("10px");
    stopPageButton(nc);
  });

  it("follows the layout when it switches over the open note, once the measured controls are forgotten", () => {
    const { nc } = sizedEditor();
    renderPageButton(nc);
    expect(nc._pdfControlsEl.style.left).toBe("1350px");

    // What NoteCanvas does on "handednesschange": the class, then a fresh measure
    nc.containerElement.classList.add("note-canvas--left-handed");
    nc._pageButtonReserved = null;
    updatePageButton(nc);
    expect(nc._pdfControlsEl.style.left).toBe("1310px");

    nc.containerElement.classList.remove("note-canvas--left-handed");
    nc._pageButtonReserved = null;
    updatePageButton(nc);
    expect(nc._pdfControlsEl.style.left).toBe("1350px");
    expect(nc._pdfControlsEl.hidden).toBe(false);
    stopPageButton(nc);
  });

  it("steps beside both the bars and a control next to them", () => {
    const { nc, scroller } = sizedEditor();
    nc.containerElement.classList.add("note-canvas--left-handed");
    // The navigator's toggle, already one column in from the right edge (CSS)
    const toggle = document.createElement("button");
    toggle.className = "note-navigator__toggle-btn";
    toggle.getBoundingClientRect = () => ({
      left: 1304,
      top: 0,
      right: 1344,
      bottom: 900,
      width: 40,
      height: 900,
    });
    scroller.appendChild(toggle);
    renderPageButton(nc);
    expect(nc._pdfControlsEl.hidden).toBe(false);
    // Beside the bars (1310) it would meet the toggle: beside that, 1304 - 10 - 40
    expect(nc._pdfControlsEl.style.left).toBe("1254px");
    expect(nc._pdfControlsEl.style.top).toBe("10px");
    stopPageButton(nc);
  });

  it("ignores changes of anything else, and stops with the note", async () => {
    const { nc, scroller } = editor();
    renderPageButton(nc);
    const placed = nc._getFrameContext.mock.calls.length;
    const other = document.createElement("div");
    other.className = "text-box";
    scroller.appendChild(other);
    other.classList.add("text-box--active");
    await frame();
    expect(nc._getFrameContext.mock.calls.length).toBe(placed);

    stopPageButton(nc);
    window.dispatchEvent(new Event("resize"));
    await frame();
    expect(nc._getFrameContext.mock.calls.length).toBe(placed);
  });
});

describe("the page menu", () => {
  it("closes on Escape", () => {
    const { nc } = editor();
    showPageMenu(nc, { id: "p1" }, 100, 100);
    expect(document.getElementById("pdf-options-menu")).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(document.getElementById("pdf-options-menu")).toBeNull();
  });

  it("closes from outside (the note closes), and for good", () => {
    const { nc } = editor();
    showPageMenu(nc, { id: "p1" }, 100, 100);
    closePageMenu();
    expect(document.getElementById("pdf-options-menu")).toBeNull();
    // Closed before its outside-press listener was due: none is added later
    const add = vi.spyOn(document, "addEventListener");
    return new Promise((r) => setTimeout(r, 5)).then(() => {
      expect(add).not.toHaveBeenCalledWith("pointerdown", expect.any(Function));
      add.mockRestore();
    });
  });
});
