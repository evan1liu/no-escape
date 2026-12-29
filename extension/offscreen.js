// No Escape Vision Shield — Local On-Device Neural Vision Classifier (MobileNetV2Mid + TFJS WASM)
// Runs 100% locally inside the browser offscreen document — zero cloud calls.

const CLASSES = ["Drawing", "Hentai", "Neutral", "Porn", "Sexy"];
const IMAGE_SIZE = 224;
const MAX_CACHE = 2500;
const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d", { willReadFrequently: true });

let modelPromise = null;
const cache = new Map();

function putCache(key, val) {
  if (cache.size >= MAX_CACHE) {
    const first = cache.keys().next().value;
    cache.delete(first);
  }
  cache.set(key, val);
}

async function initModel() {
  if (modelPromise) return modelPromise;
  modelPromise = (async () => {
    try {
      if (tf.wasm && tf.wasm.setWasmPaths) {
        tf.wasm.setWasmPaths(chrome.runtime.getURL("lib/"));
      }
      await tf.setBackend("wasm");
      await tf.ready();
    } catch (e) {
      try {
        await tf.setBackend("webgl");
        await tf.ready();
      } catch (_) {
        await tf.setBackend("cpu");
        await tf.ready();
      }
    }
    const url = chrome.runtime.getURL("model/model.json");
    const model = await tf.loadGraphModel(url);
    // Warm up weights & WASM kernels once
    const warm = tf.tidy(() => model.predict(tf.zeros([1, IMAGE_SIZE, IMAGE_SIZE, 3])));
    await warm.data();
    warm.dispose();
    return model;
  })();
  return modelPromise;
}

function scoreIsNsfw(scores) {
  const porn = scores.Porn || 0;
  const hentai = scores.Hentai || 0;
  const sexy = scores.Sexy || 0;
  // Empirically calibrated: catches explicit porn/nudity/hentai across X/Reddit/Discord/AI
  // while minimizing false positives on normal photography or athletic/swimwear media.
  return porn >= 0.42 || hentai >= 0.45 || (porn + hentai) >= 0.55 || sexy >= 0.88;
}

async function classifyBitmap(bitmap) {
  const model = await initModel();
  ctx.clearRect(0, 0, IMAGE_SIZE, IMAGE_SIZE);
  ctx.drawImage(bitmap, 0, 0, IMAGE_SIZE, IMAGE_SIZE);
  bitmap.close();

  const probs = await tf.tidy(() => {
    const img = tf.browser.fromPixels(canvas).toFloat().div(255.0).reshape([1, IMAGE_SIZE, IMAGE_SIZE, 3]);
    const out = model.predict(img);
    const tensor = Array.isArray(out) ? out[0] : out;
    return tensor.dataSync();
  });

  const scores = {};
  for (let i = 0; i < CLASSES.length; i++) {
    scores[CLASSES[i]] = Number(probs[i] || 0);
  }
  return { ok: true, nsfw: scoreIsNsfw(scores), scores };
}

async function classifyUrl(url) {
  if (cache.has(url)) return cache.get(url);
  try {
    const resp = await fetch(url, { credentials: "include", cache: "force-cache" });
    if (!resp.ok) return { ok: false, error: `http_${resp.status}` };
    const ct = (resp.headers.get("content-type") || "").toLowerCase();
    if (ct.includes("svg")) {
      const safe = { ok: true, nsfw: false, scores: { Neutral: 1 } };
      putCache(url, safe);
      return safe;
    }
    const blob = await resp.blob();
    if (!blob || blob.size < 1024) {
      const safe = { ok: true, nsfw: false, scores: { Neutral: 1 } };
      putCache(url, safe);
      return safe;
    }
    const bitmap = await createImageBitmap(blob);
    if (bitmap.width < 64 && bitmap.height < 64) {
      bitmap.close();
      const safe = { ok: true, nsfw: false, scores: { Neutral: 1 } };
      putCache(url, safe);
      return safe;
    }
    const result = await classifyBitmap(bitmap);
    putCache(url, result);
    return result;
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

async function classifyDataUrl(dataUrl) {
  try {
    const resp = await fetch(dataUrl);
    const blob = await resp.blob();
    const bitmap = await createImageBitmap(blob);
    return await classifyBitmap(bitmap);
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.target !== "offscreen") return;
  if (msg.type === "PING") {
    initModel()
      .then(() => sendResponse({ ok: true, backend: tf.getBackend() }))
      .catch((e) => sendResponse({ ok: false, error: String(e) }));
    return true;
  }
  if (msg.type === "CLASSIFY_URL") {
    classifyUrl(msg.url).then(sendResponse);
    return true;
  }
  if (msg.type === "CLASSIFY_DATA_URL") {
    classifyDataUrl(msg.dataUrl).then(sendResponse);
    return true;
  }
});

// Pre-warm immediately when offscreen document boots
initModel().catch(() => {});
