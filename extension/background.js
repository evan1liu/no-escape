// No Escape Vision Shield MV3 Service Worker
// Routes image/video classification requests to the local offscreen TFJS WASM document
// with a fast in-memory URL LRU cache and singleton offscreen creation lock.

const OFFSCREEN_PATH = "offscreen.html";
const MAX_CACHE = 3000;
const verdictCache = new Map();
const inFlight = new Map();
let creatingOffscreen = null;

function putCache(url, res) {
  if (verdictCache.size >= MAX_CACHE) {
    const first = verdictCache.keys().next().value;
    verdictCache.delete(first);
  }
  verdictCache.set(url, res);
}

async function ensureOffscreen() {
  if (chrome.runtime.getContexts) {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ["OFFSCREEN_DOCUMENT"],
      documentUrls: [chrome.runtime.getURL(OFFSCREEN_PATH)]
    });
    if (contexts.length > 0) return;
  }
  if (creatingOffscreen) {
    await creatingOffscreen;
    return;
  }
  creatingOffscreen = chrome.offscreen
    .createDocument({
      url: OFFSCREEN_PATH,
      reasons: ["BLOBS"],
      justification: "Run local on-device TFJS WASM NSFW vision classification with zero cloud calls."
    })
    .catch((err) => {
      if (!String(err).includes("single offscreen")) throw err;
    })
    .finally(() => {
      creatingOffscreen = null;
    });
  await creatingOffscreen;
}

async function classifyUrl(url) {
  if (verdictCache.has(url)) return verdictCache.get(url);
  if (inFlight.has(url)) return inFlight.get(url);
  const p = (async () => {
    try {
      await ensureOffscreen();
      const res = await chrome.runtime.sendMessage({
        target: "offscreen",
        type: "CLASSIFY_URL",
        url
      });
      if (res && res.ok) putCache(url, res);
      return res || { ok: false, error: "empty_response" };
    } catch (e) {
      return { ok: false, error: String(e) };
    } finally {
      inFlight.delete(url);
    }
  })();
  inFlight.set(url, p);
  return p;
}

async function classifyDataUrl(dataUrl) {
  try {
    await ensureOffscreen();
    const res = await chrome.runtime.sendMessage({
      target: "offscreen",
      type: "CLASSIFY_DATA_URL",
      dataUrl
    });
    return res || { ok: false, error: "empty_response" };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.target === "offscreen") return;
  if (msg.type === "NE_CLASSIFY_URL" && typeof msg.url === "string") {
    classifyUrl(msg.url).then(sendResponse);
    return true;
  }
  if (msg.type === "NE_CLASSIFY_DATA_URL" && typeof msg.dataUrl === "string") {
    classifyDataUrl(msg.dataUrl).then(sendResponse);
    return true;
  }
  if (msg.type === "NE_HEALTH") {
    ensureOffscreen()
      .then(() => chrome.runtime.sendMessage({ target: "offscreen", type: "PING" }))
      .then(sendResponse)
      .catch((e) => sendResponse({ ok: false, error: String(e) }));
    return true;
  }
});

// Warm up offscreen classifier on startup/install
ensureOffscreen().catch(() => {});
