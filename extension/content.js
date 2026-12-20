// Focus Fortress On-Device ML Content Shield
// General-class protection across ALL websites (X, Reddit, Discord, Telegram, Search, AI, etc.)
// Tamper-resistant: scrubs blocked media src/srcset/poster so DevTools CSS edits cannot unblur it.

(() => {
  if (window.__ffShieldInstalled) return;
  window.__ffShieldInstalled = true;

  const BLOCKED_SVG =
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><rect width="320" height="180" fill="#111318"/><rect x="1" y="1" width="318" height="178" rx="8" fill="none" stroke="#262b36" stroke-width="2"/><text x="160" y="86" text-anchor="middle" fill="#98a0b3" font-family="-apple-system,system-ui,sans-serif" font-size="13" font-weight="600">Blocked by Focus Fortress</text><text x="160" y="106" text-anchor="middle" fill="#677084" font-family="-apple-system,system-ui,sans-serif" font-size="11">Local NSFW Shield</text></svg>`
    );

  const STRICT_HOST_PATTERNS = [
    /(^|\.)x\.com$/i,
    /(^|\.)twitter\.com$/i,
    /(^|\.)reddit\.com$/i,
    /(^|\.)discord\.com$/i,
    /(^|\.)telegram\.org$/i,
    /(^|\.)instagram\.com$/i,
    /(^|\.)tiktok\.com$/i,
    /(^|\.)threads\.net$/i,
    /(^|\.)twitch\.tv$/i,
    /(^|\.)imgur\.com$/i,
    /(^|\.)patreon\.com$/i,
    /(^|\.)google\.[a-z.]+$/i,
    /(^|\.)bing\.com$/i,
    /(^|\.)duckduckgo\.com$/i
  ];

  const host = (location.hostname || "").toLowerCase();
  const isStrictHost = STRICT_HOST_PATTERNS.some((re) => re.test(host));
  if (isStrictHost && document.documentElement) {
    document.documentElement.classList.add("ff-strict-host");
  }

  const localCache = new Map();
  const pendingEls = new WeakSet();
  const videoTimers = new WeakMap();

  function scrubImage(img) {
    img.dataset.ffState = "blocked";
    img.removeAttribute("srcset");
    img.src = BLOCKED_SVG;
    const pic = img.closest("picture");
    if (pic) {
      pic.querySelectorAll("source").forEach((s) => s.remove());
    }
  }

  function scrubVideo(video) {
    video.dataset.ffState = "blocked";
    try { video.pause(); } catch (_) {}
    video.muted = true;
    video.removeAttribute("src");
    video.removeAttribute("poster");
    video.querySelectorAll("source").forEach((s) => s.remove());
    try { video.load(); } catch (_) {}
    const existingTimer = videoTimers.get(video);
    if (existingTimer) {
      clearInterval(existingTimer);
      videoTimers.delete(video);
    }
    const box = document.createElement("div");
    box.className = "ff-blocked-box";
    box.textContent = "Blocked by Focus Fortress (Local NSFW Shield)";
    if (video.parentNode) {
      video.style.display = "none";
      if (!video.parentNode.querySelector(":scope > .ff-blocked-box")) {
        video.parentNode.insertBefore(box, video);
      }
    }
  }

  function scrubContainer(el, label) {
    if (!el || el.dataset.ffScrubbed) return;
    el.dataset.ffScrubbed = "1";
    el.querySelectorAll("img").forEach(scrubImage);
    el.querySelectorAll("video").forEach(scrubVideo);
    const box = document.createElement("div");
    box.className = "ff-blocked-box";
    box.textContent = label || "Blocked by Focus Fortress (NSFW Content)";
    el.replaceChildren(box);
  }

  // Layer 0: zero-ms platform NSFW metadata & reveal-button neutralization
  function enforceLayer0Gates() {
    if (/(^|\.)reddit\.com$/i.test(host)) {
      if (location.pathname.startsWith("/over18") || location.pathname.toLowerCase().startsWith("/r/nsfw")) {
        document.documentElement.innerHTML =
          '<body style="margin:0;background:#0c0d10;color:#eef0f4;font-family:-apple-system,system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;"><div style="text-align:center;"><h2>Blocked by Focus Fortress</h2><p style="color:#98a0b3;">Adult/NSFW Reddit communities are disabled.</p></div></body>';
        return;
      }
      document
        .querySelectorAll(
          'shreddit-blurred-container[reason="nsfw"], [data-testid="nsfw-overlay"], shreddit-post[nsfw], shreddit-post[is-nsfw="true"]'
        )
        .forEach((el) => scrubContainer(el, "NSFW Reddit post blocked by Focus Fortress"));
    }

    if (/(^|\.)(x|twitter)\.com$/i.test(host)) {
      // Remove X "Show" / "View" reveal buttons on sensitive media interstitials
      document.querySelectorAll('[data-testid="tweetPhoto"], [data-testid="videoComponent"], article').forEach((node) => {
        const txt = (node.innerText || "").toLowerCase();
        if (
          txt.includes("potentially sensitive content") ||
          txt.includes("age-restricted adult content") ||
          txt.includes("sensitive media")
        ) {
          if (node.tagName === "ARTICLE") {
            const media = node.querySelector('[data-testid="tweetPhoto"], [data-testid="videoComponent"], [data-testid="card.wrapper"]');
            if (media) scrubContainer(media, "Sensitive X media blocked by Focus Fortress");
          } else {
            scrubContainer(node, "Sensitive X media blocked by Focus Fortress");
          }
        }
      });
    }

    if (/(^|\.)discord\.com$/i.test(host)) {
      document.querySelectorAll("div, section").forEach((el) => {
        if (el.children.length > 6) return;
        const t = (el.textContent || "").toLowerCase();
        if (t.includes("age-restricted channel") && t.includes("18")) {
          scrubContainer(el, "Age-restricted Discord channel blocked by Focus Fortress");
        }
      });
    }
  }

  function isTinyIcon(img) {
    const w = img.naturalWidth || img.width || img.clientWidth || 0;
    const h = img.naturalHeight || img.height || img.clientHeight || 0;
    return w > 0 && h > 0 && w < 64 && h < 64;
  }

  function captureElementToDataUrl(el) {
    try {
      const c = document.createElement("canvas");
      c.width = 224;
      c.height = 224;
      const g = c.getContext("2d");
      g.drawImage(el, 0, 0, 224, 224);
      return c.toDataURL("image/jpeg", 0.72);
    } catch (_) {
      return null;
    }
  }

  function classifyImageEl(img) {
    if (!img || !img.isConnected) return;
    const src = img.currentSrc || img.src || "";
    if (!src || src === BLOCKED_SVG) return;
    if (img.dataset.ffCheckedSrc === src && (img.dataset.ffState === "safe" || img.dataset.ffState === "blocked")) {
      return;
    }
    if (src.startsWith("data:image/svg")) {
      img.dataset.ffState = "skip";
      return;
    }
    if (img.complete && isTinyIcon(img)) {
      img.dataset.ffState = "skip";
      return;
    }
    if (localCache.has(src)) {
      const cached = localCache.get(src);
      img.dataset.ffCheckedSrc = src;
      if (cached.nsfw) scrubImage(img);
      else img.dataset.ffState = "safe";
      return;
    }
    if (pendingEls.has(img)) return;
    pendingEls.add(img);

    const onResult = (res) => {
      pendingEls.delete(img);
      img.dataset.ffCheckedSrc = src;
      if (res && res.ok) {
        localCache.set(src, res);
        if (res.nsfw) {
          scrubImage(img);
        } else {
          img.dataset.ffState = "safe";
        }
      } else {
        // Fallback: try capturing canvas directly if same-origin / blob
        const dataUrl = img.complete ? captureElementToDataUrl(img) : null;
        if (dataUrl) {
          chrome.runtime.sendMessage({ type: "FF_CLASSIFY_DATA_URL", dataUrl }, (r2) => {
            if (r2 && r2.ok && r2.nsfw) scrubImage(img);
            else img.dataset.ffState = "safe";
          });
        } else if (!isStrictHost) {
          img.dataset.ffState = "safe";
        } else {
          // On strict hosts, release blur only for non-image/404 errors; keep safe for icons
          if (img.complete && isTinyIcon(img)) img.dataset.ffState = "skip";
          else img.dataset.ffState = "safe";
        }
      }
    };

    if (src.startsWith("data:") || src.startsWith("blob:")) {
      const dataUrl = src.startsWith("data:") ? src : captureElementToDataUrl(img);
      if (dataUrl) {
        chrome.runtime.sendMessage({ type: "FF_CLASSIFY_DATA_URL", dataUrl }, onResult);
      } else {
        pendingEls.delete(img);
      }
      return;
    }

    try {
      chrome.runtime.sendMessage({ type: "FF_CLASSIFY_URL", url: src }, onResult);
    } catch (_) {
      pendingEls.delete(img);
    }
  }

  function inspectVideoEl(video) {
    if (!video || !video.isConnected || video.dataset.ffState === "blocked") return;
    if (video.poster && !video.dataset.ffPosterChecked) {
      video.dataset.ffPosterChecked = "1";
      chrome.runtime.sendMessage({ type: "FF_CLASSIFY_URL", url: video.poster }, (res) => {
        if (res && res.ok && res.nsfw) {
          scrubVideo(video);
        } else if (res && res.ok) {
          video.dataset.ffState = "safe";
        }
      });
    } else if (!video.poster && !video.dataset.ffState) {
      // Sample first rendered frame once playable
      const sampleFrame = () => {
        if (!video.isConnected || video.dataset.ffState === "blocked") return;
        if (video.readyState < 2 || video.videoWidth < 64) return;
        const dataUrl = captureElementToDataUrl(video);
        if (!dataUrl) {
          video.dataset.ffState = "safe";
          return;
        }
        chrome.runtime.sendMessage({ type: "FF_CLASSIFY_DATA_URL", dataUrl }, (res) => {
          if (res && res.ok && res.nsfw) scrubVideo(video);
          else video.dataset.ffState = "safe";
        });
      };
      video.addEventListener("loadeddata", sampleFrame, { once: true });
      video.addEventListener("play", () => {
        sampleFrame();
        if (!videoTimers.has(video)) {
          const tid = setInterval(() => {
            if (!video.isConnected || video.paused || video.ended || video.dataset.ffState === "blocked") {
              clearInterval(tid);
              videoTimers.delete(video);
              return;
            }
            sampleFrame();
          }, 1500);
          videoTimers.set(video, tid);
        }
      });
    }
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const el = e.target;
        if (el.tagName === "IMG") classifyImageEl(el);
        else if (el.tagName === "VIDEO") inspectVideoEl(el);
      }
    },
    { rootMargin: "350px" }
  );

  function observeNode(node) {
    if (!node || node.nodeType !== 1) return;
    if (node.tagName === "IMG") {
      io.observe(node);
      if (node.complete) classifyImageEl(node);
      else node.addEventListener("load", () => classifyImageEl(node), { once: true });
    } else if (node.tagName === "VIDEO") {
      io.observe(node);
      inspectVideoEl(node);
    }
    if (node.querySelectorAll) {
      node.querySelectorAll("img").forEach((img) => {
        io.observe(img);
        if (img.complete) classifyImageEl(img);
        else img.addEventListener("load", () => classifyImageEl(img), { once: true });
      });
      node.querySelectorAll("video").forEach((vid) => {
        io.observe(vid);
        inspectVideoEl(vid);
      });
    }
  }

  function boot() {
    if (isStrictHost && document.documentElement) {
      document.documentElement.classList.add("ff-strict-host");
    }
    enforceLayer0Gates();
    if (document.body) observeNode(document.body);
    const mo = new MutationObserver((muts) => {
      let sawEl = false;
      for (const m of muts) {
        if (m.type === "attributes" && m.target && m.target.tagName === "IMG") {
          classifyImageEl(m.target);
        }
        for (const n of m.addedNodes) {
          if (n.nodeType === 1) {
            sawEl = true;
            observeNode(n);
          }
        }
      }
      if (sawEl) enforceLayer0Gates();
    });
    mo.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["src", "srcset"]
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
