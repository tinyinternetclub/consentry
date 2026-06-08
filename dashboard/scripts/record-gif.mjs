// Records a short clip of the dashboard and converts it to an optimized GIF
// for the README. Drives the cached Chrome for Testing with puppeteer-core and
// uses the system ffmpeg (palettegen for clean colors, small file).
//
//   1. start the API + dashboard:  consentry serve  +  npm run dev
//   2. node scripts/record-gif.mjs
//
// Output: ../docs/screenshots/dashboard-activity.gif (~4s, light theme).
//
// Unlike screenshots.mjs this leaves animations ON — the whole point is to
// catch the tab transition and the chart bars animating in.

import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdirSync, existsSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import puppeteer from "puppeteer-core";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, "..", "..", "docs", "screenshots");
const BASE = process.env.DASHBOARD_URL ?? "http://localhost:5173";
const FFMPEG = process.env.FFMPEG_PATH ?? "/opt/homebrew/bin/ffmpeg";
const CHROME =
  process.env.CHROME_PATH ??
  join(
    process.env.HOME,
    "Library/Caches/ms-playwright/chromium-1217/chrome-mac-arm64",
    "Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
  );

for (const [label, path] of [["Chrome", CHROME], ["ffmpeg", FFMPEG]]) {
  if (!existsSync(path)) {
    console.error(`${label} not found at:\n  ${path}`);
    process.exit(1);
  }
}
mkdirSync(OUT_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const WEBM = join(OUT_DIR, "_activity.webm");
const GIF = join(OUT_DIR, "dashboard-activity.gif");

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--hide-scrollbars", "--force-color-profile=srgb"],
});

try {
  const page = await browser.newPage();
  // Modest size + DPR 1 keeps the GIF small; ffmpeg scales to 900px wide.
  await page.setViewport({ width: 1100, height: 760, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([
    { name: "prefers-color-scheme", value: "light" },
  ]);
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem("consentry_theme", "light");
  });

  await page.goto(`${BASE}/dashboard`, { waitUntil: "networkidle2" });
  await sleep(1200); // land on Overview, let it settle

  console.log("recording…");
  const recorder = await page.screencast({ path: WEBM, ffmpegPath: FFMPEG });

  await sleep(700); // a beat on Overview before the click
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll("button")].find(
      (b) => b.textContent.trim() === "Activity",
    );
    btn?.click();
  });
  await sleep(2600); // tab transition + chart bars animating in

  await recorder.stop();
  await page.close();

  console.log("encoding gif…");
  // Two-pass palette for clean gradients at a small size.
  execFileSync(
    FFMPEG,
    [
      "-y",
      "-i", WEBM,
      "-vf",
      "fps=15,scale=900:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3",
      "-loop", "0",
      GIF,
    ],
    { stdio: "ignore" },
  );
  rmSync(WEBM, { force: true });
  console.log(`  ✓ ${GIF}`);
} finally {
  await browser.close();
}
