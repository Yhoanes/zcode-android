/* ZCode for Android — WebView Compatibility Polyfills & Native Platform Bridge
 *
 * Exposes window.__ZC_ANDROID_PLATFORM__ consumed natively by ZCode's own React UI:
 *  - Settings -> General:    OTA Updates (GitHub Releases Yhoanes/zcode-android) + native top-bar update pill
 *  - Settings -> Appearance: Pure Black Mode (OLED) alongside ZCode's native theme picker
 *  - Plugin Marketplace:     Live-synced Android ARM64 plugins from Yhoanes/antigravity-android-plugins/main/catalog.json
 *
 * No floating buttons, no external popups, and no developer server/logs plumbing in user UI.
 */
(function () {
  "use strict";

  // 0. Idempotent WebView Compatibility Polyfills (HarmonyOS 4.x / Chromium < 120)
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.any !== "function") {
    AbortSignal.any = function (signals) {
      var controller = new AbortController();
      var list = Array.prototype.slice.call(signals || []);
      for (var i = 0; i < list.length; i++) {
        var sig = list[i];
        if (sig && sig.aborted) {
          controller.abort(sig.reason);
          return controller.signal;
        }
      }
      for (var j = 0; j < list.length; j++) {
        (function (s) {
          if (!s || typeof s.addEventListener !== "function") return;
          s.addEventListener("abort", function () {
            if (!controller.signal.aborted) controller.abort(s.reason);
          }, { once: true });
        })(list[j]);
      }
      return controller.signal;
    };
  }

  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout !== "function") {
    AbortSignal.timeout = function (ms) {
      var controller = new AbortController();
      setTimeout(function () {
        try {
          controller.abort(new DOMException("The operation timed out.", "TimeoutError"));
        } catch (_) {
          controller.abort();
        }
      }, ms);
      return controller.signal;
    };
  }

  if (typeof Promise !== "undefined" && typeof Promise.withResolvers !== "function") {
    Promise.withResolvers = function () {
      var resolve, reject;
      var promise = new Promise(function (res, rej) {
        resolve = res;
        reject = rej;
      });
      return { promise: promise, resolve: resolve, reject: reject };
    };
  }

  if (typeof Object.hasOwn !== "function") {
    Object.hasOwn = function (obj, prop) {
      return Object.prototype.hasOwnProperty.call(obj, prop);
    };
  }

  if (!Array.prototype.toSorted) {
    Object.defineProperty(Array.prototype, "toSorted", {
      value: function (compareFn) {
        var copy = Array.prototype.slice.call(this);
        return compareFn !== undefined ? copy.sort(compareFn) : copy.sort();
      },
      writable: true,
      configurable: true
    });
  }

  if (!Array.prototype.toReversed) {
    Object.defineProperty(Array.prototype, "toReversed", {
      value: function () {
        return Array.prototype.slice.call(this).reverse();
      },
      writable: true,
      configurable: true
    });
  }

  if (typeof window.crypto !== "undefined" && typeof window.crypto.randomUUID !== "function"
      && typeof window.crypto.getRandomValues === "function") {
    window.crypto.randomUUID = function () {
      var buf = new Uint8Array(16);
      window.crypto.getRandomValues(buf);
      buf[6] = (buf[6] & 0x0f) | 0x40;
      buf[8] = (buf[8] & 0x3f) | 0x80;
      var hex = [];
      for (var i = 0; i < 16; i++) hex.push((buf[i] + 0x100).toString(16).slice(1));
      return hex.slice(0, 4).join("") + "-" + hex.slice(4, 6).join("") + "-"
        + hex.slice(6, 8).join("") + "-" + hex.slice(8, 10).join("") + "-" + hex.slice(10, 16).join("");
    };
  }
})();

(function () {
  "use strict";

  function getHost() {
    var h = window.Android || window.AndroidBridge || null;
    if (h && !window.AndroidBridge) {
      try { window.AndroidBridge = h; } catch (_) {}
    }
    return h;
  }

  if (window.__ZC_ANDROID_BOOTED__ && getHost()) return;

  var BRIDGE_TOKEN = typeof window.__ZC_BRIDGE_TOKEN__ === "string" ? window.__ZC_BRIDGE_TOKEN__ : "";
  try {
    delete window.__ZC_BRIDGE_TOKEN__;
  } catch (e) {
    window.__ZC_BRIDGE_TOKEN__ = undefined;
  }

  if (getHost()) {
    window.__ZC_ANDROID_BOOTED__ = true;
  }

  // Unregister any stale ServiceWorker
  try {
    if (navigator.serviceWorker && typeof navigator.serviceWorker.getRegistrations === "function") {
      navigator.serviceWorker.getRegistrations().then(function (regs) {
        regs.forEach(function (r) { r.unregister(); });
      }).catch(function () {});
    }
  } catch (_) {}

  // 1. Pure Black (OLED) mode state & reactive subscribers
  var OLED_STORAGE_KEY = "zc_android_oled_mode";
  var oledListeners = [];

  function isOledEnabled() {
    try { return localStorage.getItem(OLED_STORAGE_KEY) === "1"; } catch (_) { return false; }
  }

  function applyOledStyle() {
    var existing = document.getElementById("zc-android-oled-css");
    if (!isOledEnabled()) {
      if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
      return;
    }
    if (existing) return;
    var st = document.createElement("style");
    st.id = "zc-android-oled-css";
    st.textContent = [
      ":root.dark, :root.theme-zai-dark, .theme-zai-dark {",
      "  --color-background: #000000 !important;",
      "  --color-sidebar: #000000 !important;",
      "  --color-header: #08080a !important;",
      "  --color-panel: #0a0a0c !important;",
      "  --color-card: #121215 !important;",
      "  --color-popover: #141418 !important;",
      "  --color-input: #141418 !important;",
      "  --color-terminal-bg: #000000 !important;",
      "}",
      "html[data-zcode-browser-theme-surface='dark'],",
      "html[data-zcode-browser-theme-surface='dark'] body,",
      "html[data-zcode-browser-theme-surface='dark'] #root {",
      "  background: #000000 !important;",
      "}"
    ].join("\n");
    (document.head || document.documentElement).appendChild(st);
  }
  applyOledStyle();

  function setOledEnabled(enabled) {
    var next = Boolean(enabled);
    try {
      if (next) localStorage.setItem(OLED_STORAGE_KEY, "1");
      else localStorage.removeItem(OLED_STORAGE_KEY);
    } catch (_) {}
    applyOledStyle();
    lastVisual = "";
    syncTheme();
    oledListeners.forEach(function (fn) {
      try { fn(next); } catch (_) {}
    });
  }

  // 2. Async callback table for AndroidBridge worker methods
  var pendingCallbacks = Object.create(null);
  var pendingTimers = Object.create(null);
  var cbSeq = 0;

  function registerCb(prefix, timeoutMs, fn) {
    var id = (prefix || "zc_cb_") + (++cbSeq) + "_" + Date.now();
    pendingCallbacks[id] = fn;
    pendingTimers[id] = setTimeout(function () {
      var expired = pendingCallbacks[id];
      delete pendingCallbacks[id];
      delete pendingTimers[id];
      if (expired) {
        try { expired({ ok: false, error: "timeout" }); } catch (_) {}
      }
    }, timeoutMs || 90000);
    return id;
  }

  function settleCb(cbId, payload) {
    var fn = pendingCallbacks[cbId];
    if (pendingTimers[cbId]) {
      clearTimeout(pendingTimers[cbId]);
      delete pendingTimers[cbId];
    }
    if (fn) {
      delete pendingCallbacks[cbId];
      fn(payload);
    }
  }

  window.__zcOnPluginOpDone = function (cbId, resJson) {
    var parsed = {};
    try {
      parsed = typeof resJson === "string" ? JSON.parse(resJson) : (resJson || {});
    } catch (_) {}
    settleCb(cbId, parsed);
  };

  window.__zcOnDirectoryPicked = function (cbId, pickedPath) {
    settleCb(cbId, typeof pickedPath === "string" ? pickedPath : "");
  };

  // 3. Native OTA Updater bridge (mapped to ZCode's native updateState + raw details for Settings -> General)
  var latestRawUpdateState = null;
  var rawUpdaterListeners = [];
  var nativeUpdaterListeners = [];

  function ensureRawUpdateStateHydrated() {
    if (latestRawUpdateState) return latestRawUpdateState;
    var host = getHost();
    try {
      if (host && typeof host.getUpdateStateJson === "function") {
        latestRawUpdateState = JSON.parse(host.getUpdateStateJson() || '{"type":"idle"}');
      }
    } catch (_) {}
    if (!latestRawUpdateState) latestRawUpdateState = { type: "idle" };
    return latestRawUpdateState;
  }

  function mapToNativeZCodeUpdateState(raw) {
    var st = raw || { type: "idle" };
    var t = st.type || "idle";
    var ver = st.version || (st.update && st.update.version) || undefined;
    if (t === "ready") {
      return { kind: "update-downloaded", enabled: true, version: ver || "latest" };
    }
    if (t === "downloading") {
      var p = typeof st.progress === "number" && isFinite(st.progress) ? Math.max(0, Math.min(100, st.progress)) : 0;
      return { kind: "download-progress", enabled: true, version: ver || "", progress: p };
    }
    if (t === "available for download") {
      return { kind: "update-available", enabled: true, version: ver || "" };
    }
    if (t === "checking for updates") {
      return { kind: "checking", enabled: true };
    }
    return { kind: "idle", enabled: true };
  }

  window.__zcOnUpdaterStateChanged = function (st) {
    var nextRaw = st || { type: "idle" };
    latestRawUpdateState = nextRaw;
    var mapped = mapToNativeZCodeUpdateState(nextRaw);
    rawUpdaterListeners.forEach(function (fn) {
      try { fn(nextRaw); } catch (_) {}
    });
    nativeUpdaterListeners.forEach(function (fn) {
      try { fn(mapped); } catch (_) {}
    });
  };

  // 4. Native Android ARM64 Plugins catalog (live GitHub Yhoanes/antigravity-android-plugins + offline fallback)
  var cachedCatalogData = null;

  function loadBundledCatalogFallback() {
    var host = getHost();
    try {
      if (host && typeof host.getPluginsCatalogJson === "function") {
        var parsed = JSON.parse(host.getPluginsCatalogJson() || "{}");
        if (Array.isArray(parsed.plugins)) {
          return { plugins: parsed.plugins, source: "bundled", repo: "Yhoanes/antigravity-android-plugins" };
        }
      }
    } catch (_) {}
    return { plugins: [], source: "bundled", repo: "Yhoanes/antigravity-android-plugins" };
  }

  function fetchPluginsCatalog(forceRefresh) {
    if (!forceRefresh && cachedCatalogData && Array.isArray(cachedCatalogData.plugins) && cachedCatalogData.plugins.length > 0) {
      return Promise.resolve(cachedCatalogData);
    }
    var host = getHost();
    if (host && BRIDGE_TOKEN && typeof host.fetchPluginsCatalogAsync === "function") {
      return new Promise(function (resolve) {
        var cbId = registerCb("zc_cat_", 15000, function (res) {
          if (res && Array.isArray(res.plugins) && res.plugins.length > 0) {
            cachedCatalogData = res;
            resolve(res);
          } else {
            var fb = loadBundledCatalogFallback();
            if (!cachedCatalogData) cachedCatalogData = fb;
            resolve(cachedCatalogData);
          }
        });
        try {
          host.fetchPluginsCatalogAsync(BRIDGE_TOKEN, cbId, Boolean(forceRefresh));
        } catch (_) {
          settleCb(cbId, loadBundledCatalogFallback());
        }
      });
    }
    var fb = loadBundledCatalogFallback();
    cachedCatalogData = fb;
    return Promise.resolve(fb);
  }

  function listInstalledPlugins() {
    var host = getHost();
    try {
      if (host && BRIDGE_TOKEN && typeof host.listAndroidPluginsAuth === "function") {
        return JSON.parse(host.listAndroidPluginsAuth(BRIDGE_TOKEN) || "{}") || {};
      }
    } catch (_) {}
    return {};
  }

  // 5. Public capability-backed platform adapter consumed natively by ZCode's React components
  window.__ZC_ANDROID_PLATFORM__ = {
    getAppVersion: function () {
      var host = getHost();
      try {
        if (host && typeof host.getAppVersion === "function") {
          return host.getAppVersion() || "4.0.0-r1";
        }
      } catch (_) {}
      return "4.0.0-r1";
    },
    pickDirectory: function () {
      var host = getHost();
      if (!host || !BRIDGE_TOKEN || typeof host.pickProjectDirectoryAuth !== "function") {
        return Promise.resolve(null);
      }
      return new Promise(function (resolve) {
        var cbId = registerCb("zc_dir_", 120000, function (pickedPath) {
          resolve(typeof pickedPath === "string" && pickedPath.length > 0 ? pickedPath : null);
        });
        try {
          host.pickProjectDirectoryAuth(BRIDGE_TOKEN, cbId);
        } catch (_) {
          settleCb(cbId, "");
        }
      });
    },
    openExternal: function (url) {
      var host = getHost();
      if (host && BRIDGE_TOKEN && typeof host.openUrlAuth === "function") {
        try {
          host.openUrlAuth(BRIDGE_TOKEN, String(url || ""));
          return;
        } catch (_) {}
      }
      window.open(url, "_blank", "noopener,noreferrer");
    },
    onUiReady: function () {
      signalReady();
    },
    postNotification: function (title, body) {
      var host = getHost();
      if (host && BRIDGE_TOKEN && typeof host.postNotificationAuth === "function") {
        try {
          host.postNotificationAuth(BRIDGE_TOKEN, String(title || "ZCode"), String(body || ""), "zcode_task");
        } catch (_) {}
      }
    },
    // OLED Pure Black (consumed natively by Settings -> Appearance)
    isOledEnabled: isOledEnabled,
    setOledEnabled: setOledEnabled,
    onOledChanged: function (cb) {
      if (typeof cb !== "function") return function () {};
      oledListeners.push(cb);
      return function () {
        var idx = oledListeners.indexOf(cb);
        if (idx >= 0) oledListeners.splice(idx, 1);
      };
    },
    // OTA Updates (consumed natively by Settings -> General and top-bar updater TUn/dUn)
    getRawUpdateState: function () {
      return ensureRawUpdateStateHydrated();
    },
    onRawUpdateStateChanged: function (cb) {
      if (typeof cb !== "function") return function () {};
      rawUpdaterListeners.push(cb);
      return function () {
        var idx = rawUpdaterListeners.indexOf(cb);
        if (idx >= 0) rawUpdaterListeners.splice(idx, 1);
      };
    },
    getUpdateState: function () {
      return Promise.resolve(mapToNativeZCodeUpdateState(ensureRawUpdateStateHydrated()));
    },
    onUpdateStateChanged: function (cb) {
      if (typeof cb !== "function") return function () {};
      nativeUpdaterListeners.push(cb);
      return function () {
        var idx = nativeUpdaterListeners.indexOf(cb);
        if (idx >= 0) nativeUpdaterListeners.splice(idx, 1);
      };
    },
    checkUpdates: function (manual) {
      var host = getHost();
      if (host && typeof host.checkForAppUpdates === "function") {
        try { host.checkForAppUpdates(manual !== false); } catch (_) {}
      }
      return Promise.resolve();
    },
    downloadUpdate: function () {
      var host = getHost();
      if (host && typeof host.checkForAppUpdates === "function") {
        try { host.checkForAppUpdates(true); } catch (_) {}
      }
      return Promise.resolve();
    },
    applyUpdate: function () {
      var host = getHost();
      if (host && BRIDGE_TOKEN && typeof host.applyAppUpdateAuth === "function") {
        try { host.applyAppUpdateAuth(BRIDGE_TOKEN); } catch (_) {}
      }
      return Promise.resolve();
    },
    // Native Android ARM64 Plugins (consumed natively inside ZCode's Plugin Marketplace)
    getPluginsCatalog: fetchPluginsCatalog,
    listInstalledPlugins: listInstalledPlugins,
    installPlugin: function (item) {
      var host = getHost();
      if (!host || !BRIDGE_TOKEN || typeof host.installMarketplacePluginAsync !== "function") {
        return Promise.resolve({ ok: false, error: "Bridge unavailable" });
      }
      return new Promise(function (resolve) {
        var cbId = registerCb("zc_plg_", 180000, resolve);
        try {
          host.installMarketplacePluginAsync(
            BRIDGE_TOKEN,
            cbId,
            String((item && item.name) || ""),
            String((item && item.archiveUrl) || ""),
            String((item && (item.id || item.name)) || ""),
            "android-arm64",
            String((item && item.version) || "1.0.0")
          );
        } catch (err) {
          settleCb(cbId, { ok: false, error: String(err) });
        }
      });
    },
    togglePlugin: function (name, enabled) {
      var host = getHost();
      if (!host || !BRIDGE_TOKEN || typeof host.toggleAndroidPluginAsync !== "function") {
        return Promise.resolve({ ok: false, error: "Bridge unavailable" });
      }
      return new Promise(function (resolve) {
        var cbId = registerCb("zc_tog_", 45000, resolve);
        try {
          host.toggleAndroidPluginAsync(BRIDGE_TOKEN, cbId, String(name || ""), Boolean(enabled));
        } catch (err) {
          settleCb(cbId, { ok: false, error: String(err) });
        }
      });
    },
    uninstallPlugin: function (name) {
      var host = getHost();
      if (!host || !BRIDGE_TOKEN || typeof host.uninstallMarketplacePluginAsync !== "function") {
        return Promise.resolve({ ok: false, error: "Bridge unavailable" });
      }
      return new Promise(function (resolve) {
        var cbId = registerCb("zc_del_", 60000, resolve);
        try {
          host.uninstallMarketplacePluginAsync(BRIDGE_TOKEN, cbId, String(name || ""));
        } catch (err) {
          settleCb(cbId, { ok: false, error: String(err) });
        }
      });
    }
  };

  // 6. Lightweight Mobile CSS & Virtual Viewport Keyboard Adaptation
  function injectMobileCss() {
    if (document.getElementById("zc-android-mobile-css")) return;
    var st = document.createElement("style");
    st.id = "zc-android-mobile-css";
    st.textContent = [
      "button, a, [role='button'], [role='tab'], input, select, textarea { touch-action: manipulation; -webkit-tap-highlight-color: transparent; }",
      "[data-testid='android-sidebar-toggle'] { min-width: 32px; min-height: 32px; }",
      "html, body, #root { height: var(--zc-vvh, 100dvh) !important; max-height: var(--zc-vvh, 100dvh) !important; }"
    ].join("\n");
    (document.head || document.documentElement).appendChild(st);
  }

  function updateVisualViewport() {
    if (!window.visualViewport) return;
    var h = Math.round(window.visualViewport.height);
    if (h > 120) {
      document.documentElement.style.setProperty("--zc-vvh", h + "px");
    }
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", updateVisualViewport);
    updateVisualViewport();
  }

  // 7. Dismiss native splash once ZCode React mounts (past .zcode-boot-loading skeleton)
  var uiSignaled = false;
  function signalReady() {
    if (uiSignaled) return;
    var host = getHost();
    if (!host) return;
    uiSignaled = true;
    window.__ZC_ANDROID_BOOTED__ = true;
    try {
      if (typeof host.onUiReady === "function") host.onUiReady();
    } catch (_) {}
  }

  function checkRootMounted() {
    var root = document.getElementById("root");
    if (!root || !root.childNodes || root.childNodes.length === 0) return false;
    var onlySkeleton = root.childNodes.length === 1
      && root.firstElementChild
      && root.firstElementChild.classList
      && root.firstElementChild.classList.contains("zcode-boot-loading");
    if (!onlySkeleton) {
      requestAnimationFrame(function () {
        requestAnimationFrame(signalReady);
      });
      return true;
    }
    return false;
  }

  // 8. Bi-directional theme sync (Zai Dark / Zai Light + OLED Pure Black)
  var lastVisual = "";
  function syncTheme() {
    var host = getHost();
    if (!host || !document.documentElement) return;
    try {
      applyOledStyle();
      var html = document.documentElement;
      var surface = html.getAttribute("data-zcode-browser-theme-surface");
      var isDark = surface === "dark"
        || html.classList.contains("dark")
        || html.classList.contains("theme-zai-dark")
        || (surface !== "light" && window.__ZC_HOST_THEME__ === "dark");
      var visual = isDark ? (isOledEnabled() ? "oled" : "dark") : "light";
      if (visual !== lastVisual && typeof host.onVisualThemeChanged === "function") {
        lastVisual = visual;
        host.onVisualThemeChanged(visual);
      }
    } catch (_) {}
  }

  // 9. WebSocket background-resume recovery
  function checkWsResume() {
    if (document.visibilityState === "hidden") return;
    if (window.__ZC_WS_CLOSED__) {
      window.__ZC_WS_CLOSED__ = false;
      fetch("/api/android/health", { cache: "no-store" })
        .then(function (r) { if (r.ok) window.location.reload(); })
        .catch(function () {});
    }
  }
  document.addEventListener("visibilitychange", checkWsResume);
  window.addEventListener("focus", checkWsResume);
  window.addEventListener("zc:host-theme", syncTheme);

  // 10. Lifecycle observers
  var domSyncTimer = null;
  var bootMountObs = null;

  function scheduleDomSync() {
    if (domSyncTimer || document.visibilityState === "hidden") return;
    domSyncTimer = setTimeout(function () {
      domSyncTimer = null;
      if (!uiSignaled && checkRootMounted() && bootMountObs) {
        try { bootMountObs.disconnect(); } catch (_) {}
        bootMountObs = null;
      }
      syncTheme();
    }, 180);
  }

  function startObservers() {
    injectMobileCss();
    updateVisualViewport();
    syncTheme();
    var alreadyMounted = checkRootMounted();

    if (!alreadyMounted && typeof MutationObserver === "function") {
      var rootEl = document.getElementById("root") || document.documentElement;
      bootMountObs = new MutationObserver(scheduleDomSync);
      bootMountObs.observe(rootEl, { childList: true, subtree: true });
    }
    if (typeof MutationObserver === "function" && document.documentElement) {
      var themeObs = new MutationObserver(syncTheme);
      themeObs.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class", "data-zcode-browser-theme-surface", "data-zcode-bootstrap-theme"]
      });
    }
    setTimeout(signalReady, 6000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startObservers, { once: true });
  } else {
    startObservers();
  }
})();
