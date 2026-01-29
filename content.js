// content.js — AccessibilityAI (Dyslexia, ADHD, Low Vision + TTS + Translation)

(() => {
  const STYLE_ID = "accessibility-ai-base-style";
  const TOOLTIP_ID = "accessibility-ai-tooltip";
  const HIGHLIGHT_CLASS = "a11y-speak-highlight";

  // Inject minimal, mode-visible base CSS (safety net if content.css is missing)
  function ensureBaseStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const css = `
      /* Spoken selection highlight */
      .${HIGHLIGHT_CLASS} {
        background: rgba(255, 223, 93, 0.6) !important;
        outline: 2px solid #ffbf00 !important;
      }
      /* Tooltip */
      #${TOOLTIP_ID} {
        position: fixed;
        background: #333;
        color: #fff;
        padding: 6px 10px;
        border-radius: 6px;
        z-index: 2147483647;
        font-size: 14px;
        max-width: 280px;
        line-height: 1.35;
        word-wrap: break-word;
        pointer-events: none;
        box-shadow: 0 4px 16px rgba(0,0,0,0.25);
      }
      /* ---- SAFETY styles for each mode (works even if content.css didn't load) ---- */
      html.a11y-dyslexia body {
        letter-spacing: 0.02em !important;
        word-spacing: 0.05em !important;
        line-height: 1.6 !important;
        font-weight: 500 !important;
        font-family: 'OpenDyslexic', Arial, sans-serif !important;
      }
      html.a11y-adhd *, html.a11y-adhd *::before, html.a11y-adhd *::after {
        animation: none !important;
        transition: none !important;
        scroll-behavior: auto !important;
      }
      html.a11y-adhd :focus {
        outline: 3px solid #ffcc00 !important;
        outline-offset: 2px !important;
      }
      html.a11y-adhd .banner, 
      html.a11y-adhd .popup, 
      html.a11y-adhd .modal,
      html.a11y-adhd [class*="ad"],
      html.a11y-adhd [id*="ad"],
      html.a11y-adhd [class*="sidebar"] {
        filter: blur(2px) grayscale(80%) !important;
        pointer-events: none !important;
      }
      html.a11y-lowvision body {
        font-size: 120% !important;
        background-color: #fdf6e3 !important;
        color: #000 !important;
      }
      html.a11y-lowvision img, html.a11y-lowvision video, html.a11y-lowvision canvas {
        filter: contrast(1.15) saturate(1.05) !important;
      }
      html.a11y-lowvision a {
        text-decoration: underline !important;
        text-decoration-thickness: 2px !important;
      }
      html.a11y-lowvision button {
        border: 3px solid #000 !important;
        background: #fff !important;
        color: #000 !important;
        min-height: 44px !important;
        font-size: 16px !important;
      }
      html.a11y-lowvision input, html.a11y-lowvision textarea, html.a11y-lowvision select {
        border: 2px solid #000 !important;
        font-size: 16px !important;
        padding: 12px !important;
        background: #fff !important;
        color: #000 !important;
      }
      html.a11y-lowvision :focus {
        outline: 3px solid #000 !important;
        outline-offset: 2px !important;
      }
    `;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = css;
    document.documentElement.appendChild(style);
  }

  class AccessibilityAI {
    constructor() {
      // mode state
      this.dyslexiaMode = false;
      this.adhdMode = false;
      this.lowVisionMode = false;

      // TTS state
      this.speechSynthesis = window.speechSynthesis;
      this.currentUtterance = null;
      this.boundHandleDoubleClick = null;
      this.lastDblClickAt = 0;
      this.highlightEl = null;
      this.tooltipTimer = null;

      ensureBaseStyles();
      this.init();
    }

    async init() {
      // Reapply stored toggles on page load
      const stored = await chrome.storage.sync.get([
        "dyslexiaMode",
        "adhdMode",
        "lowVisionMode",
      ]);
      this.applySettings({
        dyslexiaMode: !!stored.dyslexiaMode,
        adhdMode: !!stored.adhdMode,
        lowVisionMode: !!stored.lowVisionMode,
      });

      // Popup ↔ content messaging
      chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
        try {
          // Popup-triggered translation support
          if (message?.action === "translateText") {
            this.translateWithFallback(message.text || "", message.target || "english")
              .then(translated => sendResponse({ ok: true, translated }))
              .catch(err => sendResponse({ ok: false, error: String(err) }));
            return true; // keep channel open for async response
          }

          // Toggle modes / init
          switch (message.action) {
            case "toggleDyslexia":
              this.toggleDyslexiaMode(!!message.enabled);
              break;
            case "toggleADHD":
              this.toggleADHDMode(!!message.enabled);
              break;
            case "toggleLowVision":
              this.toggleLowVisionMode(!!message.enabled);
              break;
            case "initModes":
              this.applySettings({
                dyslexiaMode: !!message.settings?.dyslexiaMode,
                adhdMode: !!message.settings?.adhdMode,
                lowVisionMode: !!message.settings?.lowVisionMode,
              });
              break;
          }
          sendResponse?.({ success: true });
        } catch (e) {
          sendResponse?.({ success: false, error: e?.message });
        }
      });

      // Voices may populate late
      this.speechSynthesis?.addEventListener?.("voiceschanged", () => {});

      // Esc → cancel speech / close tooltip
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          this.hideTooltip();
          this.cancelSpeech();
        }
      });
    }

    applySettings(s) {
      this.toggleDyslexiaMode(!!s.dyslexiaMode);
      this.toggleADHDMode(!!s.adhdMode);
      this.toggleLowVisionMode(!!s.lowVisionMode);
    }

    // ---------- Dyslexia ----------
    toggleDyslexiaMode(enabled) {
      this.dyslexiaMode = enabled;
      document.documentElement.classList.toggle("a11y-dyslexia", enabled);
      if (enabled) {
        this.ensureDyslexiaFont();
        this.enableTextToSpeech();
      } else {
        this.disableTextToSpeech();
        // optional: this.removeDyslexiaFont();
      }
    }
    ensureDyslexiaFont() {
      if (!document.getElementById("accessibility-ai-dyslexia-font")) {
        const link = document.createElement("link");
        link.id = "accessibility-ai-dyslexia-font";
        link.href = "https://fonts.cdnfonts.com/css/opendyslexic";
        link.rel = "stylesheet";
        document.head.appendChild(link);
      }
    }
    removeDyslexiaFont() {
      const fontLink = document.getElementById("accessibility-ai-dyslexia-font");
      if (fontLink) fontLink.remove();
    }

    // ---------- ADHD ----------
    toggleADHDMode(enabled) {
      this.adhdMode = enabled;
      document.documentElement.classList.toggle("a11y-adhd", enabled);
    }

    // ---------- Low Vision ----------
    toggleLowVisionMode(enabled) {
      this.lowVisionMode = enabled;
      document.documentElement.classList.toggle("a11y-lowvision", enabled);
    }

    // ---------- TTS + Translation (double-click) ----------
    enableTextToSpeech() {
      if (this.boundHandleDoubleClick) return;
      this.boundHandleDoubleClick = this.handleDoubleClick.bind(this);
      document.addEventListener("dblclick", this.boundHandleDoubleClick, true);
    }
    disableTextToSpeech() {
      if (this.boundHandleDoubleClick) {
        document.removeEventListener("dblclick", this.boundHandleDoubleClick, true);
        this.boundHandleDoubleClick = null;
      }
      this.cancelSpeech();
      this.clearHighlight();
      this.hideTooltip();
    }

    async handleDoubleClick(e) {
      const now = Date.now();
      if (now - this.lastDblClickAt < 400) return; // debounce
      this.lastDblClickAt = now;

      let selected = window.getSelection()?.toString()?.trim();
      const sourceEl = e.target;

      if (!selected && sourceEl) {
        const txt = (sourceEl.innerText || "").trim();
        selected = txt.length > 300 ? txt.slice(0, 300) + "…" : txt;
      }
      if (!selected) return;

      // Speak
      this.speakText(selected, sourceEl);

      // Translate (default: Hindi; change to your desired code)
      const translated = await this.translateWithFallback(selected, "hi");

      // Tooltip near cursor
      const { x, y } = this.clampToViewport(e.clientX + 12, e.clientY + 12, 300);
      this.showTooltip(translated, x, y);
    }

    speakText(text, elForHighlight) {
      this.cancelSpeech();
      this.clearHighlight();

      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1;
      utter.pitch = 1;
      utter.volume = 1;

      const voices = this.speechSynthesis.getVoices() || [];
      const en = voices.find(v => v.lang?.toLowerCase().startsWith("en"));
      if (en) utter.voice = en;

      this.currentUtterance = utter;

      if (elForHighlight?.classList) {
        elForHighlight.classList.add(HIGHLIGHT_CLASS);
        this.highlightEl = elForHighlight;
      }

      utter.onend = () => this.clearHighlight();
      utter.onerror = () => this.clearHighlight();

      try { this.speechSynthesis.speak(utter); } catch { this.clearHighlight(); }
    }

    cancelSpeech() {
      if (this.currentUtterance) {
        try { this.speechSynthesis.cancel(); } catch {}
        this.currentUtterance = null;
      }
    }
    clearHighlight() {
      if (this.highlightEl) {
        try { this.highlightEl.classList.remove(HIGHLIGHT_CLASS); } catch {}
        this.highlightEl = null;
      }
    }

    // ---------- Translator (FastAPI → LibreTranslate) ----------
    async translateWithFallback(text, targetLang) {
      // 1) FastAPI (change URL if needed)
      try {
        const r = await fetch("http://localhost:8080/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify({ text, target_language: targetLang })
        });
        if (r.ok) {
          const data = await r.json();
          if (data?.translated_text) return data.translated_text;
        }
      } catch (_) {}
      // 2) Fallback
      try {
        const res = await fetch("https://libretranslate.de/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ q: text, source: "en", target: targetLang, format: "text" })
        });
        const data = await res.json();
        return data?.translatedText || text;
      } catch (err) {
        console.error("Translation error:", err);
        return text + " [translation failed]";
      }
    }

    // ---------- Tooltip helpers ----------
    clampToViewport(x, y, maxWidth = 280) {
      const pad = 8;
      const w = Math.min(maxWidth, window.innerWidth - (pad * 2));
      const clampedX = Math.max(pad, Math.min(x, window.innerWidth - w - pad));
      const clampedY = Math.max(pad, Math.min(y, window.innerHeight - 60));
      return { x: clampedX, y: clampedY };
    }
    showTooltip(text, x, y) {
      this.hideTooltip();
      const tip = document.createElement("div");
      tip.id = TOOLTIP_ID;
      tip.textContent = text;
      tip.style.left = ${x}px;
      tip.style.top  = ${y}px;
      document.body.appendChild(tip);
      this.tooltipTimer = window.setTimeout(() => this.hideTooltip(), 4000);
    }
    hideTooltip() {
      if (this.tooltipTimer) {
        window.clearTimeout(this.tooltipTimer);
        this.tooltipTimer = null;
      }
      const tip = document.getElementById(TOOLTIP_ID);
      if (tip && tip.parentNode) tip.parentNode.removeChild(tip);
    }
  }

  if (!window._accessibilityAI_initialized_) {
    window._accessibilityAI_initialized_ = true;
    new AccessibilityAI();
  }
})();