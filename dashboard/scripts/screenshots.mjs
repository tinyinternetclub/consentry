// Regenerates the README screenshots by driving the running dashboard with
// the Chrome for Testing binary that Playwright already cached on this machine
// (puppeteer-core downloads no browser of its own).
//
//   1. start the API + dashboard:  consentry serve  +  npm run dev
//   2. node scripts/screenshots.mjs
//
// Output: ../docs/screenshots/*.png (light theme, 2x for crisp text).
//
// These shots cover the dashboard-rendered screens only. The architecture
// diagram, the Claude Desktop config diff, and the raw settings.json view are
// not dashboard screens and are captured by hand.

import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdirSync, existsSync } from "node:fs";
import puppeteer from "puppeteer-core";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, "..", "..", "docs", "screenshots");
const BASE = process.env.DASHBOARD_URL ?? "http://localhost:5173";
const CHROME =
  process.env.CHROME_PATH ??
  join(
    process.env.HOME,
    "Library/Caches/ms-playwright/chromium-1217/chrome-mac-arm64",
    "Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
  );

if (!existsSync(CHROME)) {
  console.error(`Chrome for Testing not found at:\n  ${CHROME}\nSet CHROME_PATH to override.`);
  process.exit(1);
}
mkdirSync(OUT_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Click the first element whose trimmed text exactly equals `text`. */
async function clickByText(page, selector, text) {
  const ok = await page.evaluate(
    (sel, t) => {
      const el = [...document.querySelectorAll(sel)].find(
        (e) => e.textContent.trim() === t,
      );
      if (!el) return false;
      el.click();
      return true;
    },
    selector,
    text,
  );
  if (!ok) throw new Error(`Could not find ${selector} with text "${text}"`);
}

// Space left as clean background above a section in its clip (px, pre-DPR).
const TOP_GAP = 28;

/**
 * Position the titled section with clean background above it and return its
 * clip box. The fixed app header is hidden during capture so its translucent
 * bottom edge can't bleed a faint line just above the section heading; the
 * section is scrolled down a fixed offset so the clip's top padding lands on
 * empty page background rather than the divider of the section above.
 */
async function sectionClip(page, title) {
  const box = await page.evaluate(
    (t, topGap) => {
      const label = [...document.querySelectorAll("section *")].find(
        (e) => e.textContent.trim().toUpperCase() === t.toUpperCase(),
      );
      const section = label?.closest("section");
      if (!section) return null;

      // Hide the fixed header for the duration of the capture.
      const header = document.querySelector("header");
      if (header) header.style.visibility = "hidden";

      // Scroll within the dashboard's own scroll container (not window).
      const scroller =
        section.closest(".overflow-y-auto") ??
        [...document.querySelectorAll("*")].find(
          (e) => e.scrollHeight > e.clientHeight + 8 && getComputedStyle(e).overflowY !== "visible",
        );
      section.scrollIntoView({ block: "start" });
      if (scroller) scroller.scrollTop = Math.max(0, scroller.scrollTop - topGap * 2);

      const r = section.getBoundingClientRect();
      const padX = 16;
      return {
        x: Math.max(0, r.left - padX),
        y: Math.max(0, r.top - topGap),
        width: Math.min(window.innerWidth, r.width + padX * 2),
        height: Math.min(
          window.innerHeight - Math.max(0, r.top - topGap),
          r.height + topGap + 16,
        ),
      };
    },
    title,
    TOP_GAP,
  );
  if (!box) throw new Error(`No section titled "${title}"`);
  return box;
}

/** Wait until a <section> with the given uppercase title is in the DOM. */
async function waitForSection(page, title, timeout = 6000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const found = await page.evaluate(
      (t) =>
        [...document.querySelectorAll("section *")].some(
          (e) => e.textContent.trim().toUpperCase() === t.toUpperCase(),
        ),
      title,
    );
    if (found) return;
    await sleep(200);
  }
  throw new Error(`Timed out waiting for section "${title}"`);
}

async function shootSection(page, title, file) {
  await waitForSection(page, title);
  const clip = await sectionClip(page, title);
  await sleep(250); // let the scroll settle before painting the clip
  await page.screenshot({ path: join(OUT_DIR, file), clip });
  console.log(`  ✓ ${file}`);
}

async function newPage(browser) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 2 });
  await page.emulateMediaFeatures([
    { name: "prefers-color-scheme", value: "light" },
  ]);
  // Force light theme and kill animations before any React code runs, so
  // captures are deterministic (no mid-fade frames).
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem("consentry_theme", "light");
    localStorage.setItem("consentry_reduce_motion", "true");
  });
  return page;
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--hide-scrollbars", "--force-color-profile=srgb"],
});

try {
  // ── Onboarding → Connect step ───────────────────────────────────────────
  console.log("onboarding…");
  {
    const page = await newPage(browser);
    await page.goto(`${BASE}/onboarding`, { waitUntil: "networkidle2" });
    await sleep(600);
    await clickByText(page, "button", "Next"); // Welcome → Connect
    await sleep(900);
    await page.screenshot({
      path: join(OUT_DIR, "onboarding-connect.png"),
      fullPage: false,
    });
    console.log("  ✓ onboarding-connect.png");
    await page.close();
  }

  // ── Settings panels ─────────────────────────────────────────────────────
  console.log("settings…");
  {
    const page = await newPage(browser);
    await page.goto(`${BASE}/dashboard`, { waitUntil: "networkidle2" });
    await sleep(600);
    // Open Settings (gear is the last button in the header).
    await page.evaluate(() => {
      const btns = [...document.querySelectorAll("header button")];
      btns[btns.length - 1]?.click();
    });
    await sleep(700);

    await shootSection(page, "Claude Code", "settings-claude-code.png");

    // AI Classification: ensure it's enabled so the provider fields are visible.
    // The Enable toggle reflects state via aria-checked; only click if off.
    await page.evaluate(() => {
      const section = [...document.querySelectorAll("section")].find((s) =>
        s.textContent.toUpperCase().includes("AI CLASSIFICATION"),
      );
      const toggle = section?.querySelector("button");
      if (toggle && toggle.getAttribute("aria-checked") === "false") {
        toggle.click();
      }
    });
    await sleep(700);
    await shootSection(page, "AI Classification", "settings-ai-classification.png");

    // Auto-start is macOS-only and needs the API to report platform. Skip
    // gracefully if the section isn't present (e.g. API not yet restarted).
    try {
      await shootSection(page, "Auto-start", "settings-auto-start.png");
    } catch {
      console.log("  ⚠ Auto-start section not present — skipped");
    }

    await page.close();
  }

  // ── Showcase tabs (Overview, Activity) ──────────────────────────────────
  // These are the "pretty" shots — full viewport, animations ON so the chart
  // and rows are in their settled state. Reduce-motion is intentionally NOT
  // set here so the dashboard renders the way a user actually sees it.
  console.log("showcase tabs…");
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 2 });
    await page.emulateMediaFeatures([
      { name: "prefers-color-scheme", value: "light" },
    ]);
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem("consentry_theme", "light");
    });
    await page.goto(`${BASE}/dashboard`, { waitUntil: "networkidle2" });
    await sleep(1200); // let data load + entry animations settle

    for (const [tab, file] of [
      ["Overview", "dashboard-overview.png"],
      ["Activity", "dashboard-activity.png"],
    ]) {
      await page.evaluate((label) => {
        const btn = [...document.querySelectorAll("button")].find(
          (b) => b.textContent.trim() === label,
        );
        btn?.click();
      }, tab);
      await sleep(1400); // let the tab's content animate in and settle
      await page.screenshot({ path: join(OUT_DIR, file), fullPage: false });
      console.log(`  ✓ ${file}`);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(`\nDone → ${OUT_DIR}`);
