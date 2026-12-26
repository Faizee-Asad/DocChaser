/**
 * DocChaser — Tutorial Video Recorder (Playwright + edge-tts + ffmpeg H.264/AAC)
 *
 * Records short English "how to use" tutorial videos with synced neural voiceover
 * ONLY against the demo firm "Mehta & Associates (Demo)". Reads credentials and
 * upload links exclusively from environment variables — never hardcode or commit them.
 *
 * Environment variables:
 *   DEMO_APP_URL             (default: https://docchaser-4ga49d.amplify.app)
 *   DEMO_CLIENT_UPLOAD_URL   (required for --video 6)
 *   DEMO_CLIENT_REJECTED_URL (required for --video 7)
 *   DEMO_OWNER_EMAIL         (required for --video 1..5)
 *   DEMO_OWNER_PASSWORD      (required for --video 1..5)
 *   TTS_VOICE                (default: en-IN-NeerjaNeural)
 *   TTS_RATE                 (default: -4%)
 *   PYTHON_BIN               (optional override for python executable with edge_tts)
 *
 * Usage:
 *   node scripts/record-videos.mjs --video 6
 *
 * Outputs H.264/AAC MP4 files under videos/ (e.g. videos/06-client-upload.mp4).
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import ffmpegPath from "ffmpeg-static";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const VIDEOS_DIR = path.join(ROOT_DIR, "videos");
const TMP_DIR = path.join(os.tmpdir(), "docchaser-video-tmp");
const SAMPLE_DIR = path.join(ROOT_DIR, "scripts", "_sample-assets");

const APP_URL = (process.env.DEMO_APP_URL || "https://docchaser-4ga49d.amplify.app").replace(
  /\/+$/,
  ""
);
const TTS_VOICE = (process.env.TTS_VOICE || "en-IN-NeerjaNeural").trim();
const TTS_RATE = (process.env.TTS_RATE || "+6%").trim();
const PYTHON_BIN =
  process.env.PYTHON_BIN?.trim() ||
  (process.platform === "win32" && fs.existsSync("C:\\Python314\\python.exe")
    ? "C:\\Python314\\python.exe"
    : "python");

function probeMediaDurationSec(filePath) {
  if (!ffmpegPath || !fs.existsSync(ffmpegPath)) {
    throw new Error("ffmpeg-static binary not found.");
  }
  const result = spawnSync(ffmpegPath, ["-hide_banner", "-i", filePath], {
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
  });
  const combined = `${result.stdout || ""}\n${result.stderr || ""}`;
  const match = combined.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!match) {
    throw new Error(`Could not determine duration for ${filePath}`);
  }
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

function synthesizeVoiceCue(key, text, audioDir) {
  ensureDir(audioDir);
  const rawMp3 = path.join(audioDir, `${key}_raw.mp3`);
  const outWav = path.join(audioDir, `${key}.wav`);
  const res = spawnSync(
    PYTHON_BIN,
    [
      "-m",
      "edge_tts",
      "--voice",
      TTS_VOICE,
      `--rate=${TTS_RATE}`,
      "--text",
      text,
      "--write-media",
      rawMp3,
    ],
    { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 }
  );
  if (res.status !== 0 || !fs.existsSync(rawMp3) || fs.statSync(rawMp3).size === 0) {
    throw new Error(`edge-tts failed for "${key}":\n${(res.stderr || res.stdout || "").slice(-1500)}`);
  }
  // Trim leading/trailing dead air emitted by edge-tts while preserving natural pacing.
  runFfmpeg(
    [
      "-y",
      "-i",
      rawMp3,
      "-af",
      "silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.06,areverse,silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.12,areverse",
      "-ar",
      "48000",
      "-ac",
      "1",
      outWav,
    ],
    `trim-tts-${key}`
  );
  const durSec = probeMediaDurationSec(outWav);
  return { key, filePath: outWav, durSec };
}

function buildMasterAudioTrack({ placements, totalDurationSec, outM4a }) {
  // Guard against accidental overlap by printing a clear warning if cues collide.
  let prevEnd = 0;
  for (const p of placements) {
    if (p.startSec < prevEnd - 0.05) {
      console.warn(
        `Warning: voice cue "${p.key}" starts at ${p.startSec.toFixed(2)}s before previous ended at ${prevEnd.toFixed(2)}s`
      );
    }
    prevEnd = Math.max(prevEnd, p.startSec + p.durSec);
  }

  const inputArgs = [];
  const filterParts = [];
  const mixInputs = [];

  placements.forEach((p, idx) => {
    inputArgs.push("-i", p.filePath);
    const delayMs = Math.max(0, Math.round(p.startSec * 1000));
    filterParts.push(
      `[${idx}:a]aresample=48000,aformat=channel_layouts=mono,adelay=${delayMs}|${delayMs}[a${idx}]`
    );
    mixInputs.push(`[a${idx}]`);
  });

  filterParts.push(
    `${mixInputs.join("")}amix=inputs=${placements.length}:duration=longest:dropout_transition=0:normalize=0,volume=1.05,alimiter=limit=0.95,apad=whole_dur=${totalDurationSec.toFixed(3)}[aout]`
  );

  runFfmpeg(
    [
      "-y",
      ...inputArgs,
      "-filter_complex",
      filterParts.join(";"),
      "-map",
      "[aout]",
      "-t",
      totalDurationSec.toFixed(3),
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-ar",
      "48000",
      "-ac",
      "1",
      outM4a,
    ],
    "build-master-audio"
  );
}

function parseVideoArg() {
  const idx = process.argv.indexOf("--video");
  if (idx < 0 || !process.argv[idx + 1]) {
    console.error("Usage: node scripts/record-videos.mjs --video <number>");
    process.exit(1);
  }
  return process.argv[idx + 1].trim();
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function extractTokenFromUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const parts = parsed.pathname.split("/").filter(Boolean);
    const uIdx = parts.indexOf("u");
    if (uIdx >= 0 && parts[uIdx + 1]) {
      return parts[uIdx + 1];
    }
  } catch {
    // Ignore parse error; validated earlier.
  }
  return "";
}

function runFfmpeg(args, label) {
  if (!ffmpegPath || !fs.existsSync(ffmpegPath)) {
    throw new Error("ffmpeg-static binary not found. Run: npm.cmd install -D ffmpeg-static");
  }
  const result = spawnSync(ffmpegPath, args, {
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(`ffmpeg failed (${label}):\n${(result.stderr || "").slice(-2000)}`);
  }
  return `${result.stdout || ""}\n${result.stderr || ""}`;
}

function buildSamplePdf(filePath, lines) {
  const esc = (t) =>
    t
      .replace(/[^\x20-\x7E]/g, " ")
      .replace(/\\/g, "\\\\")
      .replace(/\(/g, "\\(")
      .replace(/\)/g, "\\)");
  const ops = [
    "q",
    "0.93 0.96 0.95 rg",
    "36 36 540 720 re f",
    "0.06 0.36 0.30 RG 2 w",
    "36 36 540 720 re S",
    "Q",
    "BT",
    "/F1 18 Tf",
    "0.06 0.36 0.30 rg",
    "64 700 Td",
    "(DOCCHASER SAMPLE DOCUMENT) Tj",
    "/F1 11 Tf",
    "0.45 0.18 0.08 rg",
    "0 -26 Td",
    "(FICTIONAL DEMO DATA ONLY - NOT A REAL TAX OR ID RECORD) Tj",
    "/F1 13 Tf",
    "0.07 0.13 0.12 rg",
    "0 -36 Td",
    "22 TL",
  ];
  for (const line of lines) {
    ops.push(`(${esc(line)}) Tj T*`);
  }
  ops.push("ET");
  const content = ops.join("\n");
  const objs = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj",
    `4 0 obj << /Length ${Buffer.byteLength(content, "utf8")} >> stream\n${content}\nendstream endobj`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objs) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${obj}\n`;
  }
  const xref = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  fs.writeFileSync(filePath, Buffer.from(pdf, "utf8"));
}

async function generateSampleAssets(browser) {
  ensureDir(SAMPLE_DIR);
  const form16Path = path.join(SAMPLE_DIR, "demo-sample-form16.pdf");
  const panPngPath = path.join(SAMPLE_DIR, "demo-sample-pan.png");

  buildSamplePdf(form16Path, [
    "Document Type: Form 16 (Part A & B) - Sample",
    "Employee: Aarav Kulkarni (Fictional Demo)",
    "Employer: Sample Tech Pvt Ltd (Fictional)",
    "Financial Year: 2025-26 (AY 2026-27)",
    "PAN: XXXXX0000X (Masked Fictional)",
    "Status: Created solely for DocChaser tutorial video.",
  ]);

  // Render a crisp fictional sample PAN photo card using Chromium.
  const ctx = await browser.newContext({
    viewport: { width: 960, height: 600 },
    deviceScaleFactor: 1,
  });
  const p = await ctx.newPage();
  await p.setContent(`<!doctype html>
<html>
<head><meta charset="utf-8" /></head>
<body style="margin:0;background:#e6f2ef;font-family:system-ui,Segoe UI,Arial,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;">
  <div style="width:820px;height:480px;border-radius:28px;background:linear-gradient(135deg,#0f5c4d,#1a7a67);color:#fff;padding:42px;box-sizing:border-box;position:relative;box-shadow:0 20px 50px rgba(0,0,0,0.18);">
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid rgba(255,255,255,0.28);padding-bottom:18px;">
      <div style="font-size:26px;font-weight:700;letter-spacing:1px;">SAMPLE ID CARD (FICTIONAL)</div>
      <div style="background:#fef3c7;color:#78350f;padding:6px 14px;border-radius:999px;font-size:15px;font-weight:700;">DEMO ONLY</div>
    </div>
    <div style="margin-top:46px;font-size:18px;opacity:0.8;">HOLDER NAME</div>
    <div style="font-size:38px;font-weight:700;margin-top:6px;">Aarav Kulkarni (Demo)</div>
    <div style="margin-top:34px;font-size:18px;opacity:0.8;">FICTIONAL SAMPLE NUMBER</div>
    <div style="font-size:44px;font-weight:800;letter-spacing:5px;margin-top:6px;">XXXXX0000X</div>
    <div style="position:absolute;bottom:34px;left:42px;right:42px;font-size:18px;opacity:0.88;">
      Not a real government document — generated exclusively for DocChaser tutorial video.
    </div>
  </div>
</body>
</html>`);
  await p.screenshot({ path: panPngPath, type: "png" });
  await ctx.close();

  return { form16Path, panPngPath };
}

async function renderCardPng(browser, { width, height, html, outPath }) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
  });
  const p = await ctx.newPage();
  await p.setContent(html, { waitUntil: "load" });
  await p.waitForTimeout(200);
  await p.screenshot({ path: outPath, type: "png" });
  await ctx.close();
}

function buildTitleCardHtml({ badge, title, subtitle, meta, width, height }) {
  const isVertical = height > width;
  return `<!doctype html>
<html lang="hi">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: ${width}px;
    height: ${height}px;
    background: radial-gradient(circle at 20% 15%, #167c68 0%, #0f5c4d 42%, #08322a 100%);
    color: #ffffff;
    font-family: ui-sans-serif, system-ui, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Nirmala UI", Arial, sans-serif;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: ${isVertical ? "96px 76px" : "80px 140px"};
    position: relative;
    overflow: hidden;
  }
  .ring {
    position: absolute;
    border-radius: 50%;
    border: 2px solid rgba(255, 255, 255, 0.08);
  }
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 14px;
    background: rgba(255, 255, 255, 0.14);
    border: 2px solid rgba(255, 255, 255, 0.25);
    padding: 16px 34px;
    border-radius: 999px;
    font-size: ${isVertical ? "30px" : "26px"};
    font-weight: 700;
    letter-spacing: 0.4px;
    margin-bottom: ${isVertical ? "56px" : "36px"};
  }
  .brand {
    font-size: ${isVertical ? "48px" : "42px"};
    font-weight: 800;
    letter-spacing: -0.5px;
    color: #d1fae5;
    margin-bottom: ${isVertical ? "36px" : "24px"};
  }
  h1 {
    font-size: ${isVertical ? "74px" : "68px"};
    font-weight: 800;
    line-height: 1.22;
    max-width: ${isVertical ? "920px" : "1400px"};
    margin-bottom: ${isVertical ? "40px" : "28px"};
  }
  p.sub {
    font-size: ${isVertical ? "40px" : "34px"};
    line-height: 1.45;
    color: rgba(236, 253, 245, 0.92);
    max-width: ${isVertical ? "880px" : "1200px"};
  }
  .divider {
    width: 140px;
    height: 6px;
    background: #34d399;
    border-radius: 999px;
    margin: ${isVertical ? "56px 0 40px" : "42px 0 30px"};
  }
  .meta {
    font-size: ${isVertical ? "30px" : "24px"};
    color: rgba(209, 250, 229, 0.85);
    font-weight: 600;
  }
  .shield {
    width: ${isVertical ? "116px" : "96px"};
    height: ${isVertical ? "116px" : "96px"};
    border-radius: 28px;
    background: rgba(52, 211, 153, 0.18);
    border: 2px solid rgba(52, 211, 153, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: ${isVertical ? "42px" : "28px"};
  }
</style>
</head>
<body>
  <div class="ring" style="width:${width * 1.15}px;height:${width * 1.15}px;top:-${width * 0.45}px;right:-${width * 0.35}px;"></div>
  <div class="ring" style="width:${width * 0.95}px;height:${width * 0.95}px;bottom:-${width * 0.4}px;left:-${width * 0.3}px;"></div>
  <div class="shield">
    <svg width="${isVertical ? 60 : 50}" height="${isVertical ? 60 : 50}" viewBox="0 0 24 24" fill="none" stroke="#6ee7b7" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
      <path d="m9 12 2 2 4-4"/>
    </svg>
  </div>
  <div class="badge">${badge}</div>
  <div class="brand">DocChaser</div>
  <h1>${title}</h1>
  <p class="sub">${subtitle}</p>
  <div class="divider"></div>
  <div class="meta">${meta}</div>
</body>
</html>`;
}

function buildThankYouCardHtml({
  width,
  height,
  message = "Your documents are encrypted and sent securely to your firm.",
}) {
  const isVertical = height > width;
  return `<!doctype html>
<html lang="hi">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: ${width}px;
    height: ${height}px;
    background: radial-gradient(circle at 50% 25%, #167c68 0%, #0f5c4d 45%, #072f27 100%);
    color: #ffffff;
    font-family: ui-sans-serif, system-ui, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Nirmala UI", Arial, sans-serif;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: ${isVertical ? "96px 76px" : "80px 140px"};
    position: relative;
    overflow: hidden;
  }
  .ring {
    position: absolute;
    border-radius: 50%;
    border: 2px solid rgba(255, 255, 255, 0.08);
  }
  .check {
    width: ${isVertical ? "150px" : "120px"};
    height: ${isVertical ? "150px" : "120px"};
    border-radius: 999px;
    background: #10b981;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 24px 60px rgba(16, 185, 129, 0.35);
    margin-bottom: ${isVertical ? "56px" : "36px"};
  }
  h1 {
    font-size: ${isVertical ? "82px" : "74px"};
    font-weight: 800;
    margin-bottom: 24px;
  }
  p.msg {
    font-size: ${isVertical ? "40px" : "34px"};
    line-height: 1.45;
    color: rgba(236, 253, 245, 0.92);
    max-width: ${isVertical ? "860px" : "1100px"};
  }
  .divider {
    width: 140px;
    height: 5px;
    background: rgba(110, 231, 183, 0.7);
    border-radius: 999px;
    margin: ${isVertical ? "68px 0 46px" : "48px 0 34px"};
  }
  .niss {
    font-size: ${isVertical ? "72px" : "60px"};
    font-weight: 900;
    letter-spacing: 6px;
    color: #d1fae5;
    margin-bottom: 16px;
  }
  .foot {
    font-size: ${isVertical ? "30px" : "24px"};
    color: rgba(209, 250, 229, 0.8);
    font-weight: 500;
  }
</style>
</head>
<body>
  <div class="ring" style="width:${width * 1.1}px;height:${width * 1.1}px;top:-${width * 0.4}px;left:-${width * 0.35}px;"></div>
  <div class="check">
    <svg width="${isVertical ? 82 : 66}" height="${isVertical ? 82 : 66}" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path d="m5 12 5 5L20 7"/>
    </svg>
  </div>
  <h1>Thank You!</h1>
  <p class="msg">${message}</p>
  <div class="divider"></div>
  <div class="niss">NISS</div>
  <div class="foot">DocChaser · Secure Document Collection</div>
</body>
</html>`;
}

async function installOverlay(page) {
  await page.evaluate(() => {
    if (document.getElementById("dc-tutorial-style")) return;
    const style = document.createElement("style");
    style.id = "dc-tutorial-style";
    style.textContent = `
      html, body {
        scrollbar-width: none !important;
      }
      ::-webkit-scrollbar {
        display: none !important;
        width: 0 !important;
        height: 0 !important;
      }
      body {
        padding-bottom: 132px !important;
      }
      #dc-cursor {
        position: fixed;
        top: 0;
        left: 0;
        width: 30px;
        height: 30px;
        z-index: 2147483647;
        pointer-events: none;
        transform: translate(-3px, -2px);
        transition: left 0.55s cubic-bezier(0.22, 1, 0.36, 1), top 0.55s cubic-bezier(0.22, 1, 0.36, 1);
        filter: drop-shadow(0 3px 6px rgba(0, 0, 0, 0.42));
      }
      #dc-ripple {
        position: fixed;
        width: 18px;
        height: 18px;
        border-radius: 999px;
        border: 3px solid #10b981;
        background: rgba(16, 185, 129, 0.28);
        transform: translate(-50%, -50%) scale(0.4);
        opacity: 0;
        z-index: 2147483646;
        pointer-events: none;
      }
      #dc-ripple.dc-pop {
        animation: dcRippleAnim 0.65s ease-out forwards;
      }
      @keyframes dcRippleAnim {
        0%   { opacity: 0.95; transform: translate(-50%, -50%) scale(0.5); }
        60%  { opacity: 0.7;  transform: translate(-50%, -50%) scale(2.8); }
        100% { opacity: 0;    transform: translate(-50%, -50%) scale(3.5); }
      }
      #dc-caption-wrap {
        position: fixed;
        left: 10px;
        right: 10px;
        bottom: 12px;
        z-index: 2147483645;
        pointer-events: none;
        transition: opacity 0.25s ease, transform 0.25s ease;
      }
      #dc-caption {
        background: #0b241e;
        color: #ffffff;
        border: 1.5px solid #34d399;
        border-left: 5px solid #10b981;
        border-radius: 14px;
        padding: 10px 14px;
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.36);
        font-family: ui-sans-serif, system-ui, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Nirmala UI", Arial, sans-serif;
        font-size: 14.5px;
        font-weight: 700;
        line-height: 1.38;
        letter-spacing: 0.1px;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      #dc-step-pill {
        display: inline-block;
        align-self: flex-start;
        background: #10b981;
        color: #052e22;
        font-size: 11px;
        font-weight: 800;
        padding: 2px 8px;
        border-radius: 999px;
        text-transform: uppercase;
        letter-spacing: 0.6px;
      }
      .dc-highlight {
        outline: 3px solid rgba(16, 185, 129, 0.75) !important;
        outline-offset: 2px !important;
        transition: outline 0.2s ease !important;
      }
    `;
    document.head.appendChild(style);

    const cursor = document.createElement("div");
    cursor.id = "dc-cursor";
    cursor.style.left = "200px";
    cursor.style.top = "240px";
    cursor.innerHTML = `<svg width="30" height="30" viewBox="0 0 28 28" fill="none">
      <path d="M5 3.5L22.5 14.5L14.2 16.4L10.8 24L5 3.5Z" fill="#ffffff" stroke="#0b2e26" stroke-width="2.2" stroke-linejoin="round"/>
    </svg>`;
    document.body.appendChild(cursor);

    const ripple = document.createElement("div");
    ripple.id = "dc-ripple";
    document.body.appendChild(ripple);

    const wrap = document.createElement("div");
    wrap.id = "dc-caption-wrap";
    wrap.style.opacity = "0";
    wrap.innerHTML = `<div id="dc-caption"><span id="dc-step-pill" style="display:none;"></span><span id="dc-step-text"></span></div>`;
    document.body.appendChild(wrap);
  });
}

async function setCaption(page, stepLabel, text) {
  await page.evaluate(
    ({ s, t }) => {
      const wrap = document.getElementById("dc-caption-wrap");
      const pill = document.getElementById("dc-step-pill");
      const txt = document.getElementById("dc-step-text");
      if (!wrap || !pill || !txt) return;
      if (s) {
        pill.textContent = s;
        pill.style.display = "inline-block";
      } else {
        pill.style.display = "none";
      }
      txt.textContent = t;
      wrap.style.opacity = "1";
    },
    { s: stepLabel, t: text }
  );
}

async function scrollElementVisible(page, locator, targetOffsetRatio = 0.38) {
  await locator.evaluate(
    (el, ratio) => {
      const rect = el.getBoundingClientRect();
      const desiredTop = window.innerHeight * ratio - rect.height / 2;
      const delta = rect.top - desiredTop;
      window.scrollBy({ top: delta, behavior: "smooth" });
    },
    targetOffsetRatio
  );
  await page.waitForTimeout(850);
}

async function moveCursorTo(page, locator, waitMs = 700) {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error("Target element is not visible for cursor move.");
  }
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.evaluate(
    ({ x, y }) => {
      const cursor = document.getElementById("dc-cursor");
      if (cursor) {
        cursor.style.left = `${x}px`;
        cursor.style.top = `${y}px`;
      }
    },
    { x: cx, y: cy }
  );
  await page.waitForTimeout(waitMs);
  return { cx, cy };
}

async function triggerRipple(page, cx, cy) {
  await page.evaluate(
    ({ x, y }) => {
      const ripple = document.getElementById("dc-ripple");
      if (!ripple) return;
      ripple.classList.remove("dc-pop");
      ripple.style.left = `${x}px`;
      ripple.style.top = `${y}px`;
      // Force reflow so repeat clicks always replay the animation.
      void ripple.offsetWidth;
      ripple.classList.add("dc-pop");
    },
    { x: cx, y: cy }
  );
}

async function clickWithCursor(page, locator, opts = {}) {
  const { highlightMs = 300, postWaitMs = 0 } = opts;
  const { cx, cy } = await moveCursorTo(page, locator, 650);
  await locator.evaluate((el) => el.classList.add("dc-highlight"));
  await triggerRipple(page, cx, cy);
  await page.waitForTimeout(highlightMs);
  await locator.click();
  await page.waitForTimeout(250);
  // Clear highlight globally so clicking a button that unmounts itself never triggers a 30s locator wait.
  await page
    .evaluate(() => {
      document.querySelectorAll(".dc-highlight").forEach((el) => el.classList.remove("dc-highlight"));
    })
    .catch(() => {});
  if (postWaitMs > 0) {
    await page.waitForTimeout(postWaitMs);
  }
}

async function assertNoTokenLeak(page, secretToken) {
  if (!secretToken) return;
  const visibleText = await page.evaluate(() => document.body?.innerText || "");
  if (visibleText.includes(secretToken)) {
    throw new Error("SAFETY STOP: Secret upload token text appeared inside visible page content.");
  }
}

async function animateButtonPressAndUpload(page, buttonLocator, fileInputLocator, filePath) {
  const { cx, cy } = await moveCursorTo(page, buttonLocator, 650);
  await buttonLocator.evaluate((el) => el.classList.add("dc-highlight"));
  await triggerRipple(page, cx, cy);
  await page.waitForTimeout(350);
  await fileInputLocator.setInputFiles(filePath);
  await page.waitForTimeout(250);
  await buttonLocator.evaluate((el) => el.classList.remove("dc-highlight")).catch(() => {});
}

async function createScreencastRecorder(
  ctx,
  page,
  { framesDir, width, height, format = "jpeg", quality = 90, everyNthFrame = 2 }
) {
  ensureDir(framesDir);
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  let active = false;
  let frameIndex = 0;
  let startedAt = 0;
  const ext = format === "png" ? "png" : "jpg";

  cdp.on("Page.screencastFrame", async (evt) => {
    const receivedAt = performance.now() / 1000;
    try {
      if (active) {
        const fileName = `frame_${String(frameIndex++).padStart(5, "0")}.${ext}`;
        const fullPath = path.join(framesDir, fileName);
        fs.writeFileSync(fullPath, Buffer.from(evt.data, "base64"));
        frames.push({ filePath: fullPath, t: receivedAt });
      }
    } catch {
      // Ignore write errors if browser is shutting down.
    } finally {
      await cdp.send("Page.screencastFrameAck", { sessionId: evt.sessionId }).catch(() => {});
    }
  });

  return {
    getStartedAt() {
      return startedAt;
    },
    async start() {
      active = true;
      startedAt = performance.now() / 1000;
      const params = {
        format,
        everyNthFrame,
        maxWidth: width,
        maxHeight: height,
      };
      if (format === "jpeg") params.quality = quality;
      await cdp.send("Page.startScreencast", params);
    },
    async stop() {
      const endAt = performance.now() / 1000;
      active = false;
      await cdp.send("Page.stopScreencast").catch(() => {});
      await cdp.detach().catch(() => {});

      if (frames.length === 0) {
        throw new Error("Screencast captured 0 frames.");
      }

      const ffconcatPath = path.join(framesDir, "frames.ffconcat");
      const escPath = (p) => p.replace(/\\/g, "/").replace(/'/g, "'\\''");
      const lines = ["ffconcat version 1.0"];
      const leadGap = frames[0].t - startedAt;
      if (leadGap > 0.02) {
        lines.push(`file '${escPath(frames[0].filePath)}'`);
        lines.push(`duration ${leadGap.toFixed(4)}`);
      }
      for (let i = 0; i < frames.length; i += 1) {
        const nextT = i + 1 < frames.length ? frames[i + 1].t : endAt;
        const dur = Math.max(0.016, nextT - frames[i].t);
        lines.push(`file '${escPath(frames[i].filePath)}'`);
        lines.push(`duration ${dur.toFixed(4)}`);
      }
      // Repeat final frame per ffmpeg concat demuxer spec so its duration is preserved.
      lines.push(`file '${escPath(frames[frames.length - 1].filePath)}'`);
      fs.writeFileSync(ffconcatPath, lines.join("\n") + "\n", "utf8");

      const totalSec = Math.max(0, endAt - startedAt);
      return { ffconcatPath, frameCount: frames.length, totalSec };
    },
  };
}

function stitchWithCardsAndAudio({
  titlePng,
  actionFfconcat,
  thankYouPng,
  audioPlacements,
  titleSec,
  thankYouSec,
  outputMp4,
  width,
  height,
}) {
  const titleMp4 = path.join(TMP_DIR, "card-title.mp4");
  const actionMp4 = path.join(TMP_DIR, "action-trimmed.mp4");
  const thankMp4 = path.join(TMP_DIR, "card-thankyou.mp4");
  const concatList = path.join(TMP_DIR, "concat.txt");
  const silentMp4 = path.join(TMP_DIR, "video-silent.mp4");
  const masterAudio = path.join(TMP_DIR, "master-audio.m4a");

  const commonEncode = [
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "20",
    "-pix_fmt",
    "yuv420p",
    "-r",
    "30",
    "-an",
  ];

  // 1. Title card MP4
  runFfmpeg(
    [
      "-y",
      "-loop",
      "1",
      "-t",
      titleSec.toFixed(3),
      "-i",
      titlePng,
      "-vf",
      `scale=${width}:${height},fade=t=out:st=${(titleSec - 0.35).toFixed(2)}:d=0.35`,
      ...commonEncode,
      titleMp4,
    ],
    "title-card"
  );

  // 2. Main action MP4 from crisp timestamped screencast PNG frames.
  runFfmpeg(
    [
      "-y",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      actionFfconcat,
      "-vf",
      `fps=30,scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,fade=t=in:st=0:d=0.3`,
      ...commonEncode,
      actionMp4,
    ],
    "action-clip"
  );

  // 3. Thank-you card MP4
  runFfmpeg(
    [
      "-y",
      "-loop",
      "1",
      "-t",
      thankYouSec.toFixed(3),
      "-i",
      thankYouPng,
      "-vf",
      `scale=${width}:${height},fade=t=in:st=0:d=0.35`,
      ...commonEncode,
      thankMp4,
    ],
    "thankyou-card"
  );

  // 4. Concatenate silent video segments.
  const escPath = (p) => p.replace(/\\/g, "/").replace(/'/g, "'\\''");
  fs.writeFileSync(
    concatList,
    `file '${escPath(titleMp4)}'\nfile '${escPath(actionMp4)}'\nfile '${escPath(thankMp4)}'\n`,
    "utf8"
  );

  runFfmpeg(
    ["-y", "-f", "concat", "-safe", "0", "-i", concatList, "-c", "copy", silentMp4],
    "concat-video"
  );

  const totalVideoSec = probeMediaDurationSec(silentMp4);
  const actionVideoSec = probeMediaDurationSec(actionMp4);

  // Anchor the thank-you cue to the actual encoded action video length so it can never drift or truncate.
  const syncedPlacements = audioPlacements.map((p) =>
    p.key === "thankyou" ? { ...p, startSec: titleSec + actionVideoSec + 0.3 } : p
  );

  // 5. Build master AAC voiceover track aligned to exact cue timestamps.
  buildMasterAudioTrack({
    placements: syncedPlacements,
    totalDurationSec: totalVideoSec,
    outM4a: masterAudio,
  });

  // 6. Mux video + AAC audio with faststart.
  runFfmpeg(
    [
      "-y",
      "-i",
      silentMp4,
      "-i",
      masterAudio,
      "-c:v",
      "copy",
      "-c:a",
      "copy",
      "-shortest",
      "-movflags",
      "+faststart",
      outputMp4,
    ],
    "mux-final"
  );

  return {
    totalVideoSec: probeMediaDurationSec(outputMp4),
    actionVideoSec,
  };
}

async function recordVideo6(browser) {
  const uploadUrl = (process.env.DEMO_CLIENT_UPLOAD_URL || "").trim();
  if (!uploadUrl) {
    throw new Error("Missing DEMO_CLIENT_UPLOAD_URL environment variable for Video 6.");
  }
  if (new URL(uploadUrl).origin !== new URL(APP_URL).origin) {
    throw new Error(
      `DEMO_CLIENT_UPLOAD_URL origin does not match DEMO_APP_URL (${new URL(APP_URL).origin}).`
    );
  }
  const secretToken = extractTokenFromUrl(uploadUrl);
  const { form16Path, panPngPath } = await generateSampleAssets(browser);

  // 1. Pre-generate English neural voiceover cues so pacing matches exact audio length.
  console.log(`Generating English voiceover (${TTS_VOICE}, rate=${TTS_RATE})...`);
  const audioDir = path.join(TMP_DIR, "06-audio");
  const script = {
    title: "How to upload documents on mobile with DocChaser.",
    intro: "Open your WhatsApp link. No login needed.",
    step1: "Step one. Switch between English and Hindi anytime.",
    step2: "Step two. Read the notice and tick consent.",
    step3: "Step three. Tap upload on Form sixteen.",
    step4: "Step four. Uploaded securely with confirmation.",
    step5: "Step five. Upload your PAN card the same way.",
    step6: "Add multiple files. Filenames stay private.",
    thankyou: "Thank you for using DocChaser.",
  };

  const cues = {};
  for (const [k, text] of Object.entries(script)) {
    cues[k] = synthesizeVoiceCue(k, text, audioDir);
    console.log(`  [TTS] ${k}: ${cues[k].durSec.toFixed(2)}s`);
  }

  const titleSec = Math.max(3.2, cues.title.durSec + 0.65);
  const thankYouSec = Math.max(3.4, cues.thankyou.durSec + 0.85);

  const OUTPUT_W = 1080;
  const OUTPUT_H = 1920;
  const VIEW_W = 360;
  const VIEW_H = 640;

  const titlePng = path.join(TMP_DIR, "06-title.png");
  const thankPng = path.join(TMP_DIR, "06-thankyou.png");
  await renderCardPng(browser, {
    width: OUTPUT_W,
    height: OUTPUT_H,
    outPath: titlePng,
    html: buildTitleCardHtml({
      width: OUTPUT_W,
      height: OUTPUT_H,
      badge: "Client Tutorial · Mobile Guide",
      title: "How to Upload Documents on Mobile",
      subtitle: "English or Hindi — no login needed. Upload securely from your WhatsApp link.",
      meta: "Mehta & Associates (Demo)",
    }),
  });
  await renderCardPng(browser, {
    width: OUTPUT_W,
    height: OUTPUT_H,
    outPath: thankPng,
    html: buildThankYouCardHtml({
      width: OUTPUT_W,
      height: OUTPUT_H,
      message: "Collect client documents securely with DocChaser.",
    }),
  });

  console.log("Recording Video 6 (client mobile upload, English + voiceover)...");
  const ctx = await browser.newContext({
    viewport: { width: VIEW_W, height: VIEW_H },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });
  const page = await ctx.newPage();
  page.on("crash", () => console.error("ERROR: Browser page crashed!"));
  page.on("close", () => console.log("Notice: Page closed."));
  page.on("pageerror", (err) => console.error("PAGEERROR:", err.message));

  await page.goto(uploadUrl, { waitUntil: "networkidle", timeout: 45000 });
  await page.waitForSelector('input[type="checkbox"]', { timeout: 20000 });
  await installOverlay(page);
  await assertNoTokenLeak(page, secretToken);
  await page.waitForTimeout(300);

  // Start crisp 1080x1920 CDP screencast only after the page & overlay are fully painted.
  const framesDir = path.join(TMP_DIR, "06-frames");
  const recorder = await createScreencastRecorder(ctx, page, {
    framesDir,
    width: OUTPUT_W,
    height: OUTPUT_H,
  });
  await recorder.start();
  const actionStartClock = performance.now() / 1000;
  const actionPlacements = [];
  const markCue = (key) => {
    const startClock = performance.now() / 1000;
    actionPlacements.push({
      key,
      filePath: cues[key].filePath,
      durSec: cues[key].durSec,
      startSec: titleSec + Math.max(0, startClock - actionStartClock),
    });
    return startClock;
  };
  const waitForCueFinish = async (cueKey, cueStartClock, extraMs = 450) => {
    const elapsedMs = (performance.now() / 1000 - cueStartClock) * 1000;
    const neededMs = Math.ceil(cues[cueKey].durSec * 1000) + extraMs;
    if (neededMs > elapsedMs) {
      await page.waitForTimeout(neededMs - elapsedMs);
    }
  };

  await page.waitForTimeout(200);

  // Intro moment
  console.log("  -> Intro");
  await setCaption(page, "", "Open your WhatsApp link to view your document checklist — no login needed!");
  const introAt = markCue("intro");
  await waitForCueFinish("intro", introAt, 450);

  // Step 1: Toggle Hindi -> English
  console.log("  -> Step 1: EN/HI toggle");
  await setCaption(page, "Step 1", "Switch between English and Hindi anytime.");
  const s1At = markCue("step1");
  await page.waitForTimeout(600);
  const hiBtn = page.getByRole("button", { name: "हिंदी" });
  const enBtn = page.getByRole("button", { name: "English" });
  await clickWithCursor(page, hiBtn, { postWaitMs: 2400 });
  await clickWithCursor(page, enBtn, { postWaitMs: 1400 });
  await waitForCueFinish("step1", s1At, 450);

  // Step 2: Consent notice & checkbox
  console.log("  -> Step 2: Consent checkbox");
  await setCaption(page, "Step 2", "Read the privacy notice and tick the consent checkbox.");
  const s2At = markCue("step2");
  const consentBox = page.locator('input[type="checkbox"]');
  await scrollElementVisible(page, consentBox, 0.42);
  await page.waitForTimeout(800);
  await clickWithCursor(page, consentBox, { postWaitMs: 400 });
  if (!(await consentBox.isChecked())) {
    throw new Error("Consent checkbox did not become checked after click.");
  }
  await waitForCueFinish("step2", s2At, 550);

  // Step 3: Upload Form 16 (PDF)
  console.log("  -> Step 3: Upload Form 16 PDF");
  await setCaption(page, "Step 3", "Tap 'Take photo / Choose file' on Form 16.");
  const s3At = markCue("step3");
  const form16Card = page.locator("article").filter({ hasText: "Form 16 (Part A & B)" });
  const form16Btn = form16Card.locator("button");
  const form16Input = form16Card.locator('input[type="file"]');
  await scrollElementVisible(page, form16Card, 0.38);
  await page.waitForTimeout(550);
  await animateButtonPressAndUpload(page, form16Btn, form16Input, form16Path);
  await waitForCueFinish("step3", s3At, 300);

  // Step 4: Upload in progress -> observe upload confirmation
  console.log("  -> Step 4: Confirm Form 16 uploaded");
  await setCaption(page, "Step 4", "Uploading directly to encrypted storage...");
  await form16Card.getByText("File uploaded securely.").waitFor({ timeout: 30000 });
  await form16Card.getByText("1 file uploaded").waitFor({ timeout: 10000 });
  await setCaption(page, "Step 4", "Uploaded securely! Check the confirmation and status badge.");
  const s4At = markCue("step4");
  await assertNoTokenLeak(page, secretToken);
  const form16Badge = form16Card.getByText("Uploaded · Under review");
  await moveCursorTo(page, form16Badge, 700);
  await waitForCueFinish("step4", s4At, 550);

  // Step 5: Upload PAN Card (PNG sample photo)
  console.log("  -> Step 5: Upload PAN Card PNG");
  await setCaption(page, "Step 5", "Upload your PAN Card photo or PDF the same way.");
  const s5At = markCue("step5");
  const panCard = page.locator("article").filter({ hasText: "PAN Card" });
  const panBtn = panCard.locator("button");
  const panInput = panCard.locator('input[type="file"]');
  await scrollElementVisible(page, panCard, 0.38);
  await page.waitForTimeout(550);
  await animateButtonPressAndUpload(page, panBtn, panInput, panPngPath);
  await panCard.getByText("File uploaded securely.").waitFor({ timeout: 30000 });
  await panCard.getByText("1 file uploaded").waitFor({ timeout: 10000 });
  await waitForCueFinish("step5", s5At, 450);

  await assertNoTokenLeak(page, secretToken);
  console.log("  -> Step 6: Privacy note & footer");
  await setCaption(page, "Step 6", "Add multiple files per item — filenames stay private.");
  const s6At = markCue("step6");
  await page.waitForTimeout(1600);
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" }));
  await waitForCueFinish("step6", s6At, 650);

  const recording = await recorder.stop();
  await ctx.close();
  const outputMp4 = path.join(VIDEOS_DIR, "06-client-upload.mp4");

  const audioPlacements = [
    { key: "title", filePath: cues.title.filePath, durSec: cues.title.durSec, startSec: 0.25 },
    ...actionPlacements,
    {
      key: "thankyou",
      filePath: cues.thankyou.filePath,
      durSec: cues.thankyou.durSec,
      startSec: titleSec + recording.totalSec + 0.3,
    },
  ];

  console.log(
    `Encoding Video 6 to MP4 (H.264 + AAC voiceover, ${recording.frameCount} frames, ~${recording.totalSec.toFixed(1)}s action)...`
  );
  const stats = stitchWithCardsAndAudio({
    titlePng,
    actionFfconcat: recording.ffconcatPath,
    thankYouPng: thankPng,
    audioPlacements,
    titleSec,
    thankYouSec,
    outputMp4,
    width: OUTPUT_W,
    height: OUTPUT_H,
  });

  console.log(
    `Done: ${outputMp4} (total=${stats.totalVideoSec.toFixed(2)}s, title=${titleSec.toFixed(2)}s, action=${stats.actionVideoSec.toFixed(2)}s, thankYou=${thankYouSec.toFixed(2)}s)`
  );
}

async function typeSlowly(page, locator, text) {
  await clickWithCursor(page, locator, { highlightMs: 140, postWaitMs: 60 });
  const chunkSize = Math.max(2, Math.ceil(text.length / 7));
  for (let i = chunkSize; i < text.length; i += chunkSize) {
    await locator.fill(text.slice(0, i));
    await page.waitForTimeout(75);
  }
  await locator.fill(text);
  await page.waitForTimeout(160);
}

async function assertNoTokenPattern(page, contextLabel) {
  const leaked = await page.evaluate(() => {
    const txt = document.body?.innerText || "";
    return /\/u\/[A-Za-z0-9_-]{18,}/.test(txt);
  });
  if (leaked) {
    throw new Error(`SAFETY STOP: Unmasked upload token detected on screen (${contextLabel}).`);
  }
}

async function installDesktopOverlay(page) {
  await installOverlay(page);
  await page.evaluate(() => {
    if (document.getElementById("dc-desktop-override")) return;
    const st = document.createElement("style");
    st.id = "dc-desktop-override";
    st.textContent = `
      body { padding-bottom: 112px !important; }
      #dc-caption-wrap {
        left: 50% !important;
        right: auto !important;
        bottom: 16px !important;
        transform: translateX(-50%) !important;
        width: max-content !important;
        max-width: 880px !important;
      }
      #dc-caption {
        flex-direction: row !important;
        align-items: center !important;
        gap: 12px !important;
        padding: 11px 20px !important;
        border-radius: 999px !important;
        border-left: 5px solid #10b981 !important;
        font-size: 16.5px !important;
      }
      #dc-step-pill {
        flex-shrink: 0 !important;
        font-size: 11.5px !important;
        padding: 3px 10px !important;
      }
      #dc-cursor {
        width: 32px !important;
        height: 32px !important;
      }
    `;
    document.head.appendChild(st);
  });
}

async function showOverlayModal(page, { id, badge, title, subtitle, lines, footer, accent = "#10b981" }) {
  await page.evaluate(
    ({ id, badge, title, subtitle, lines, footer, accent }) => {
      document.getElementById(id)?.remove();
      const backdrop = document.createElement("div");
      backdrop.id = id;
      backdrop.style.cssText =
        "position:fixed;inset:0;z-index:2147483640;background:rgba(7,24,20,0.52);display:flex;align-items:center;justify-content:center;padding:24px;font-family:ui-sans-serif,system-ui,'Segoe UI',Roboto,'Noto Sans',Arial,sans-serif;";
      const card = document.createElement("div");
      card.style.cssText = `background:#ffffff;border-radius:20px;max-width:620px;width:100%;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.32);border:2px solid ${accent};`;
      const header = document.createElement("div");
      header.style.cssText = `background:${accent};color:#ffffff;padding:14px 22px;display:flex;align-items:center;justify-content:space-between;gap:12px;`;
      const hLeft = document.createElement("div");
      const hTitle = document.createElement("div");
      hTitle.textContent = title;
      hTitle.style.cssText = "font-size:16px;font-weight:700;";
      hLeft.appendChild(hTitle);
      if (subtitle) {
        const hSub = document.createElement("div");
        hSub.textContent = subtitle;
        hSub.style.cssText = "font-size:12px;opacity:0.92;margin-top:2px;";
        hLeft.appendChild(hSub);
      }
      const badgeEl = document.createElement("span");
      badgeEl.textContent = badge;
      badgeEl.style.cssText =
        "background:rgba(255,255,255,0.2);border:1px solid rgba(255,255,255,0.45);padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:0.4px;white-space:nowrap;";
      header.append(hLeft, badgeEl);

      const body = document.createElement("div");
      body.style.cssText = "padding:20px 22px;background:#f7f8f6;";
      const pre = document.createElement("div");
      pre.style.cssText =
        "background:#ffffff;border:1px solid #d9e1dd;border-radius:12px;padding:16px;font-size:14px;line-height:1.58;color:#11221e;white-space:pre-wrap;word-break:break-word;";
      pre.textContent = lines;
      body.appendChild(pre);
      if (footer) {
        const ft = document.createElement("div");
        ft.textContent = footer;
        ft.style.cssText = "margin-top:10px;font-size:12px;font-weight:600;color:#4b5e59;";
        body.appendChild(ft);
      }
      card.append(header, body);
      backdrop.appendChild(card);
      document.body.appendChild(backdrop);
    },
    { id, badge, title, subtitle, lines, footer, accent }
  );
}

async function hideOverlayModal(page, id) {
  await page.evaluate((elId) => document.getElementById(elId)?.remove(), id);
}

async function showToast(page, text) {
  await page.evaluate((msg) => {
    document.getElementById("dc-toast")?.remove();
    const t = document.createElement("div");
    t.id = "dc-toast";
    t.textContent = msg;
    t.style.cssText =
      "position:fixed;top:22px;right:22px;z-index:2147483644;background:#0f5c4d;color:#ffffff;padding:11px 18px;border-radius:12px;border:1.5px solid #34d399;box-shadow:0 12px 30px rgba(0,0,0,0.28);font-family:ui-sans-serif,system-ui,'Segoe UI',Roboto,Arial,sans-serif;font-size:13.5px;font-weight:700;";
    document.body.appendChild(t);
  }, text);
}

function extractPdfPreviewLines(pdfBuf) {
  const raw = pdfBuf.toString("latin1");
  const matches = [];
  const re = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
  let m;
  while ((m = re.exec(raw)) !== null && matches.length < 14) {
    const clean = m[1]
      .replace(/\\\(/g, "(")
      .replace(/\\\)/g, ")")
      .replace(/\\\\/g, "\\")
      .trim();
    if (clean) matches.push(clean);
  }
  return matches;
}

async function recordFirmTutorial(browser) {
  const ownerEmail = (process.env.DEMO_OWNER_EMAIL || "").trim();
  const ownerPassword = process.env.DEMO_OWNER_PASSWORD || "";
  if (!ownerEmail || !ownerPassword) {
    throw new Error("Missing DEMO_OWNER_EMAIL or DEMO_OWNER_PASSWORD environment variables.");
  }

  // 1. Pre-generate English neural voiceover cues so every step stays tightly synced.
  console.log(`Generating firm tutorial voiceover (${TTS_VOICE}, rate=${TTS_RATE})...`);
  const audioDir = path.join(TMP_DIR, "firm-audio");
  const script = {
    title: "How to use DocChaser for your firm.",
    step1: "Step one. Sign in to your firm dashboard.",
    step2: "Step two. Track requests with status cards like Overdue and Submitted.",
    step3: "Step three. Add a client with their WhatsApp number.",
    step4: "Step four. Pick a template to create a private upload link.",
    step5: "Step five. Preview the WhatsApp reminder listing pending items.",
    step6a: "Step six. Approve documents, or reject with a clear reason.",
    step6b: "Preview files securely, and download everything as a ZIP.",
    thankyou: "Thank you for using DocChaser.",
  };
  const cues = {};
  for (const [k, text] of Object.entries(script)) {
    cues[k] = synthesizeVoiceCue(k, text, audioDir);
    console.log(`  [TTS] ${k}: ${cues[k].durSec.toFixed(2)}s`);
  }

  const titleSec = Math.max(3.2, cues.title.durSec + 0.65);
  const thankYouSec = Math.max(3.4, cues.thankyou.durSec + 0.85);

  const OUTPUT_W = 1920;
  const OUTPUT_H = 1080;
  const VIEW_W = 1280;
  const VIEW_H = 720;

  const titlePng = path.join(TMP_DIR, "firm-title.png");
  const thankPng = path.join(TMP_DIR, "firm-thankyou.png");
  await renderCardPng(browser, {
    width: OUTPUT_W,
    height: OUTPUT_H,
    outPath: titlePng,
    html: buildTitleCardHtml({
      width: OUTPUT_W,
      height: OUTPUT_H,
      badge: "Firm Tutorial · Complete Walkthrough",
      title: "How to Use DocChaser for Your Firm",
      subtitle: "Dashboard tracking, clients, templates, WhatsApp reminders & document review.",
      meta: "Mehta & Associates (Demo)",
    }),
  });
  await renderCardPng(browser, {
    width: OUTPUT_W,
    height: OUTPUT_H,
    outPath: thankPng,
    html: buildThankYouCardHtml({
      width: OUTPUT_W,
      height: OUTPUT_H,
      message: "Collect client documents securely with DocChaser.",
    }),
  });

  console.log("Recording Firm Tutorial (1920x1080, English + voiceover)...");
  const ctx = await browser.newContext({
    viewport: { width: VIEW_W, height: VIEW_H },
    deviceScaleFactor: 1.5,
    acceptDownloads: true,
  });

  // Live security & preview guard injected BEFORE page scripts run on every navigation:
  // 1. Masks any /u/<token> string inside text nodes before paint.
  // 2. Captures window.open(signedUrl) instead of opening unrecorded tabs or leaking signed URLs.
  await ctx.addInitScript(() => {
    const TOKEN_RE = /(\/u\/)[A-Za-z0-9_-]{14,}/g;
    const scrubNode = (node) => {
      if (!node) return;
      if (node.nodeType === 3) {
        if (node.nodeValue && TOKEN_RE.test(node.nodeValue)) {
          node.nodeValue = node.nodeValue.replace(TOKEN_RE, "$1••••••••••••••••••••");
        }
        TOKEN_RE.lastIndex = 0;
      } else if (node.childNodes) {
        for (const child of node.childNodes) scrubNode(child);
      }
    };
    const obs = new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === "characterData") scrubNode(m.target);
        for (const n of m.addedNodes) scrubNode(n);
      }
    });
    const startObs = () => {
      scrubNode(document.body);
      obs.observe(document.documentElement, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    };
    if (document.documentElement) startObs();
    else window.addEventListener("DOMContentLoaded", startObs, { once: true });

    window.__dcLastPreviewUrl = null;
    window.open = (url) => {
      window.__dcLastPreviewUrl = typeof url === "string" ? url : null;
      return null;
    };
  });

  const page = await ctx.newPage();
  page.on("crash", () => console.error("ERROR: Browser page crashed!"));
  page.on("pageerror", (err) => console.error("PAGEERROR:", err.message));

  await page.goto(`${APP_URL}/login`, { waitUntil: "networkidle", timeout: 45000 });
  await page.waitForSelector('input[type="password"]', { timeout: 20000 });
  await installDesktopOverlay(page);
  await page.waitForTimeout(300);

  const framesDir = path.join(TMP_DIR, "firm-frames");
  const recorder = await createScreencastRecorder(ctx, page, {
    framesDir,
    width: OUTPUT_W,
    height: OUTPUT_H,
  });
  await recorder.start();
  const actionStartClock = recorder.getStartedAt();
  const actionPlacements = [];
  const markCue = (key) => {
    const startClock = performance.now() / 1000;
    actionPlacements.push({
      key,
      filePath: cues[key].filePath,
      durSec: cues[key].durSec,
      startSec: titleSec + Math.max(0, startClock - actionStartClock),
    });
    return startClock;
  };
  const waitForCueFinish = async (cueKey, cueStartClock, extraMs = 350) => {
    const elapsedMs = (performance.now() / 1000 - cueStartClock) * 1000;
    const neededMs = Math.ceil(cues[cueKey].durSec * 1000) + extraMs;
    if (neededMs > elapsedMs) {
      await page.waitForTimeout(neededMs - elapsedMs);
    }
  };

  // Step 1: Login (password stays masked as dots)
  console.log("  -> Step 1: Sign in");
  const t0 = performance.now();
  await setCaption(page, "Step 1", "Sign in to your firm dashboard (password stays masked).");
  const s1At = markCue("step1");
  await typeSlowly(page, page.locator("#email"), ownerEmail);
  await typeSlowly(page, page.locator("#password"), ownerPassword);
  await clickWithCursor(page, page.getByRole("button", { name: "Sign in" }), { postWaitMs: 200 });
  await page.waitForURL("**/dashboard", { timeout: 30000 });
  await page.waitForLoadState("networkidle");
  await installDesktopOverlay(page);
  // Confirm demo firm only!
  const headerText = await page.evaluate(() => document.body?.innerText || "");
  if (!headerText.includes("Mehta & Associates (Demo)")) {
    throw new Error("SAFETY STOP: Logged-in account is not Mehta & Associates (Demo).");
  }
  await waitForCueFinish("step1", s1At, 450);
  console.log(`     Step 1 took ${((performance.now() - t0) / 1000).toFixed(1)}s`);

  // Step 2: Dashboard status cards & filters
  console.log("  -> Step 2: Dashboard status cards & filters");
  const t2 = performance.now();
  await setCaption(page, "Step 2", "Track requests using status cards and filters.");
  const s2At = markCue("step2");
  await page.waitForTimeout(450);
  await clickWithCursor(page, page.getByRole("button", { name: /Overdue/i }).first(), { postWaitMs: 1000 });
  await clickWithCursor(page, page.getByRole("button", { name: /Submitted/i }).first(), { postWaitMs: 900 });
  await clickWithCursor(page, page.getByRole("button", { name: /All/i }).first(), { postWaitMs: 650 });
  await waitForCueFinish("step2", s2At, 350);
  console.log(`     Step 2 took ${((performance.now() - t2) / 1000).toFixed(1)}s`);

  // Step 3: Add a new client
  console.log("  -> Step 3: Add client");
  const t3 = performance.now();
  await setCaption(page, "Step 3", "Add a client with their WhatsApp number (+91 default).");
  const s3At = markCue("step3");
  await clickWithCursor(page, page.getByRole("link", { name: "Clients" }), { postWaitMs: 200 });
  await page.waitForURL("**/clients", { timeout: 20000 });
  await page.waitForLoadState("networkidle");
  await installDesktopOverlay(page);
  await clickWithCursor(page, page.getByRole("button", { name: "Add client" }).first(), { postWaitMs: 200 });
  await typeSlowly(page, page.locator("#client-name"), "Vikram Mehta (Demo)");
  await typeSlowly(page, page.locator("#client-phone"), "9000000999");
  await typeSlowly(page, page.locator("#client-notes"), "Fictional salaried ITR client");
  const saveClientBtn = page.locator("form").getByRole("button", { name: "Add client" });
  await clickWithCursor(page, saveClientBtn, { postWaitMs: 600 });
  await page.getByText("Vikram Mehta (Demo)").first().waitFor({ timeout: 15000 });
  await waitForCueFinish("step3", s3At, 450);
  console.log(`     Step 3 took ${((performance.now() - t3) / 1000).toFixed(1)}s`);

  // Step 4: Create a document request from template
  console.log("  -> Step 4: Create request from template");
  const t4 = performance.now();
  await setCaption(page, "Step 4", "Create a request from a template to generate a private upload link.");
  const s4At = markCue("step4");
  await clickWithCursor(page, page.getByRole("link", { name: "Dashboard", exact: true }), { postWaitMs: 150 });
  await page.waitForURL("**/dashboard", { timeout: 20000 });
  await installDesktopOverlay(page);
  await clickWithCursor(page, page.getByRole("link", { name: "New request" }), { postWaitMs: 150 });
  await page.waitForURL("**/requests/new", { timeout: 20000 });
  await page.waitForLoadState("networkidle");
  await installDesktopOverlay(page);

  const clientVal = await page
    .locator("#req-client option")
    .evaluateAll((opts) => opts.find((o) => (o.textContent || "").includes("Vikram Mehta"))?.value || "");
  if (!clientVal) throw new Error("Could not find newly created demo client in dropdown.");
  await page.locator("#req-client").selectOption(clientVal);
  await page.waitForTimeout(250);

  const tplVal = await page
    .locator("#req-template option")
    .evaluateAll((opts) => opts.find((o) => (o.textContent || "").includes("ITR"))?.value || "");
  if (tplVal) {
    await page.locator("#req-template").selectOption(tplVal);
    await page.waitForTimeout(300);
  }

  await typeSlowly(page, page.locator("#req-title"), "ITR FY 2025-26 — Vikram Mehta");
  const submitReqBtn = page.getByRole("button", { name: "Create & Send on WhatsApp" });
  await scrollElementVisible(page, submitReqBtn, 0.72);
  await clickWithCursor(page, submitReqBtn, { postWaitMs: 300 });
  await page.getByText("Request ready to send").waitFor({ timeout: 20000 });
  await assertNoTokenPattern(page, "request-created");
  await page.waitForTimeout(1200);
  await waitForCueFinish("step4", s4At, 400);
  console.log(`     Step 4 took ${((performance.now() - t4) / 1000).toFixed(1)}s`);

  // Step 5: Send reminder (show prefilled WhatsApp preview ONLY — DO NOT send!)
  console.log("  -> Step 5: WhatsApp reminder preview");
  const t5 = performance.now();
  await setCaption(page, "Step 5", "Prefilled WhatsApp reminder (preview only — message NOT sent).");
  const s5At = markCue("step5");
  await clickWithCursor(page, page.getByRole("link", { name: "Dashboard", exact: true }), { postWaitMs: 150 });
  await page.waitForURL("**/dashboard", { timeout: 20000 });
  await installDesktopOverlay(page);
  const chetanRow = page.getByRole("link", { name: /Chetan Desai/i }).first();
  await scrollElementVisible(page, chetanRow, 0.45);
  await clickWithCursor(page, chetanRow, { postWaitMs: 150 });
  await page.waitForURL("**/requests/**", { timeout: 20000 });
  await page.waitForLoadState("networkidle");
  await installDesktopOverlay(page);

  page.once("dialog", (dialog) => dialog.accept());
  const reminderBtn = page.getByRole("button", { name: /Send reminder/i });
  await clickWithCursor(page, reminderBtn, { postWaitMs: 450 });
  await page.getByText(/Reminder ready/i).waitFor({ timeout: 20000 });
  await assertNoTokenPattern(page, "reminder-ready");

  const waHref = await page.locator('a[href*="wa.me"]').first().getAttribute("href");
  let waPreviewText = "Hello Chetan Desai, gentle reminder to upload your pending documents.";
  if (waHref) {
    try {
      const parsed = new URL(waHref);
      const rawMsg = parsed.searchParams.get("text") || waPreviewText;
      waPreviewText = rawMsg.replace(
        /https?:\/\/\S+\/u\/[A-Za-z0-9_-]+/g,
        "https://docchaser.app/u/••••••••••••••••••••"
      );
    } catch {
      // Keep fallback copy.
    }
  }
  await showOverlayModal(page, {
    id: "dc-wa-modal",
    badge: "PREVIEW ONLY · NOT SENT",
    title: "WhatsApp Reminder Preview",
    subtitle: "To: Chetan Desai (Demo) · Token hidden for security",
    lines: waPreviewText,
    footer: "Lists only pending items and resets link expiry to 30 days.",
    accent: "#0f5c4d",
  });
  await page.waitForTimeout(2600);
  await waitForCueFinish("step5", s5At, 400);
  await hideOverlayModal(page, "dc-wa-modal");
  console.log(`     Step 5 took ${((performance.now() - t5) / 1000).toFixed(1)}s`);

  // Step 6a: Review documents (Approve, Reject with reason)
  console.log("  -> Step 6: Review documents & Download ZIP");
  const t6 = performance.now();
  await setCaption(page, "Step 6", "Approve documents or reject with a clear reason.");
  const s6aAt = markCue("step6a");
  await clickWithCursor(page, page.getByRole("link", { name: "← Back to dashboard" }), { postWaitMs: 150 });
  await page.waitForURL("**/dashboard", { timeout: 20000 });
  await installDesktopOverlay(page);
  const deepaRow = page.getByRole("link", { name: /Deepa Joshi/i }).first();
  await scrollElementVisible(page, deepaRow, 0.45);
  await clickWithCursor(page, deepaRow, { postWaitMs: 150 });
  await page.waitForURL("**/requests/**", { timeout: 20000 });
  await page.waitForLoadState("networkidle");
  await installDesktopOverlay(page);

  const form16Card = page.locator("article").filter({ hasText: "Form 16 (Part A & B)" });
  await scrollElementVisible(page, form16Card, 0.42);
  await clickWithCursor(page, form16Card.getByRole("button", { name: "Approve" }), { postWaitMs: 800 });
  await form16Card.getByText("approved", { exact: true }).waitFor({ timeout: 15000 });

  const panCard = page.locator("article").filter({ hasText: "PAN Card" });
  await scrollElementVisible(page, panCard, 0.42);
  await clickWithCursor(page, panCard.getByRole("button", { name: "Reject" }), { postWaitMs: 180 });
  await typeSlowly(
    page,
    panCard.locator('input[placeholder*="blurry"]'),
    "Scan is blurry — please re-upload clearly."
  );
  await clickWithCursor(page, panCard.getByRole("button", { name: "Confirm reject" }), { postWaitMs: 850 });
  await panCard.getByText("rejected", { exact: true }).waitFor({ timeout: 15000 });
  await waitForCueFinish("step6a", s6aAt, 350);
  console.log(`     Step 6a took ${((performance.now() - t6) / 1000).toFixed(1)}s`);

  // Step 6b: Preview PDF & Download ZIP (3 files)
  const t6b = performance.now();
  await setCaption(page, "Step 6", "Preview files securely and download everything as a ZIP.");
  const s6bAt = markCue("step6b");
  const bankCard = page.locator("article").filter({ hasText: "Bank Statement" });
  await scrollElementVisible(page, bankCard, 0.42);
  await page.evaluate(() => {
    window.__dcLastPreviewUrl = null;
  });
  await clickWithCursor(page, bankCard.getByRole("button", { name: "Preview" }), { postWaitMs: 250 });
  await page.waitForFunction(() => Boolean(window.__dcLastPreviewUrl), { timeout: 15000 });
  const signedPreviewUrl = await page.evaluate(() => window.__dcLastPreviewUrl);
  let previewLines = ["Verified encrypted PDF loaded cleanly."];
  let previewMeta = "PDF · Encrypted S3 storage";
  try {
    const resp = await fetch(signedPreviewUrl);
    const bytes = Buffer.from(await resp.arrayBuffer());
    const extracted = extractPdfPreviewLines(bytes);
    if (extracted.length > 0) previewLines = extracted;
    previewMeta = `HTTP ${resp.status} · ${resp.headers.get("content-type") || "application/pdf"} · ${(bytes.length / 1024).toFixed(1)} KB`;
  } catch {
    // Keep generic verified preview note.
  }
  await showOverlayModal(page, {
    id: "dc-preview-modal",
    badge: "PREVIEW",
    title: "demo-bank-stmt-deepa.pdf",
    subtitle: `${previewMeta} · Signed URL hidden`,
    lines: previewLines.join("\n"),
    footer: "Fictional sample PDF streamed directly from private encrypted S3.",
    accent: "#0f5c4d",
  });
  await page.waitForTimeout(2100);
  await hideOverlayModal(page, "dc-preview-modal");

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  await page.waitForTimeout(450);
  const zipBtn = page.getByRole("link", { name: /Download ZIP/i });
  const downloadPromise = page.waitForEvent("download", { timeout: 25000 });
  await clickWithCursor(page, zipBtn, { postWaitMs: 200 });
  const dl = await downloadPromise;
  const zipDest = path.join(TMP_DIR, dl.suggestedFilename() || "request-files.zip");
  await dl.saveAs(zipDest);
  const zipKb = (fs.statSync(zipDest).size / 1024).toFixed(1);
  await showToast(page, `ZIP downloaded: ${dl.suggestedFilename()} (${zipKb} KB · 3 files)`);
  await page.waitForTimeout(1900);
  await assertNoTokenPattern(page, "review-done");
  await waitForCueFinish("step6b", s6bAt, 500);
  console.log(`     Step 6b took ${((performance.now() - t6b) / 1000).toFixed(1)}s`);

  const recording = await recorder.stop();
  await ctx.close();
  const outputMp4 = path.join(VIDEOS_DIR, "01-firm-tutorial.mp4");

  const audioPlacements = [
    { key: "title", filePath: cues.title.filePath, durSec: cues.title.durSec, startSec: 0.25 },
    ...actionPlacements,
    {
      key: "thankyou",
      filePath: cues.thankyou.filePath,
      durSec: cues.thankyou.durSec,
      startSec: titleSec + recording.totalSec + 0.3,
    },
  ];

  console.log(
    `Encoding Firm Tutorial to MP4 (H.264 + AAC voiceover, ${recording.frameCount} frames, ~${recording.totalSec.toFixed(1)}s action)...`
  );
  const stats = stitchWithCardsAndAudio({
    titlePng,
    actionFfconcat: recording.ffconcatPath,
    thankYouPng: thankPng,
    audioPlacements,
    titleSec,
    thankYouSec,
    outputMp4,
    width: OUTPUT_W,
    height: OUTPUT_H,
  });

  console.log(
    `Done: ${outputMp4} (total=${stats.totalVideoSec.toFixed(2)}s, title=${titleSec.toFixed(2)}s, action=${stats.actionVideoSec.toFixed(2)}s, thankYou=${thankYouSec.toFixed(2)}s)`
  );
}

function resolveChromiumExecutable() {
  if (process.env.PLAYWRIGHT_EXECUTABLE_PATH) {
    return process.env.PLAYWRIGHT_EXECUTABLE_PATH;
  }
  const defaultPath = chromium.executablePath();
  if (defaultPath && fs.existsSync(defaultPath)) {
    return undefined; // Let Playwright use its default binary.
  }
  const localAppData = process.env.LOCALAPPDATA;
  if (localAppData) {
    const cacheDir = path.join(localAppData, "ms-playwright");
    if (fs.existsSync(cacheDir)) {
      const dirs = fs
        .readdirSync(cacheDir)
        .filter((d) => /^chromium-\d+$/.test(d))
        .sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]));
      for (const dir of dirs) {
        for (const rel of ["chrome-win64/chrome.exe", "chrome-win/chrome.exe"]) {
          const candidate = path.join(cacheDir, dir, rel);
          if (fs.existsSync(candidate)) {
            return candidate;
          }
        }
      }
    }
  }
  return undefined;
}

async function main() {
  const videoArg = parseVideoArg();
  if (videoArg !== "6" && videoArg !== "firm") {
    throw new Error(
      `Supported targets right now: --video 6 or --video firm (got --video ${videoArg}).`
    );
  }

  // Verify H.264 encoder availability upfront.
  const codecs = runFfmpeg(["-hide_banner", "-codecs"], "check-codecs");
  if (!codecs.includes("libx264")) {
    throw new Error("ffmpeg binary does not include libx264 H.264 encoder.");
  }

  ensureDir(VIDEOS_DIR);
  ensureDir(TMP_DIR);

  const executablePath = resolveChromiumExecutable();
  if (executablePath) {
    console.log(`Using installed Chromium: ${executablePath}`);
  }
  const browser = await chromium.launch({ headless: true, executablePath });
  try {
    if (videoArg === "6") {
      await recordVideo6(browser);
    } else {
      await recordFirmTutorial(browser);
    }
  } finally {
    await browser.close();
    // Clean temporary raw frames & card files.
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("Video recording failed:", err.message);
  process.exit(1);
});
