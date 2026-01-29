// popup.js

// ---------- helpers ----------
async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0];
}

async function sendToTab(tabId, message) {
  if (!tabId) return;
  try {
    await chrome.tabs.sendMessage(tabId, message);
  } catch (e) {
    // Happens on chrome:// pages or if content scripts aren't injected
    console.debug("sendMessage failed:", e?.message);
  }
}

function setToggle(el, isActive) {
  el.classList.toggle("active", !!isActive);
  el.setAttribute("aria-pressed", !!isActive);
}

function wireToggle(el, key, state, onChange) {
  const handler = async () => {
    const isActive = !el.classList.contains("active");
    setToggle(el, isActive);
    state[key] = isActive;
    await chrome.storage.sync.set({ [key]: isActive });
    await onChange(isActive);
  };

  el.addEventListener("click", handler);
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handler();
    }
  });
}

// ---------- main ----------
document.addEventListener("DOMContentLoaded", async () => {
  const dyslexiaToggle   = document.getElementById("dyslexiaToggle");
  const adhdToggle       = document.getElementById("adhdToggle");
  const lowVisionToggle  = document.getElementById("lowVisionToggle");

  // Guard: popup might open with no active tab (e.g., chrome://extensions)
  const tab = await getActiveTab();
  const tabId = tab?.id;

  // Load settings with sane defaults
  const stored = await chrome.storage.sync.get([
    "dyslexiaMode",
    "adhdMode",
    "lowVisionMode",
  ]);

  const state = {
    dyslexiaMode: !!stored.dyslexiaMode,
    adhdMode: !!stored.adhdMode,
    lowVisionMode: !!stored.lowVisionMode,
  };

  // Reflect initial UI state
  setToggle(dyslexiaToggle, state.dyslexiaMode);
  setToggle(adhdToggle, state.adhdMode);
  setToggle(lowVisionToggle, state.lowVisionMode);

  // Wire toggles
  wireToggle(dyslexiaToggle, "dyslexiaMode", state, async (enabled) => {
    await sendToTab(tabId, { action: "toggleDyslexia", enabled });
  });

  wireToggle(adhdToggle, "adhdMode", state, async (enabled) => {
    await sendToTab(tabId, { action: "toggleADHD", enabled });
  });

  wireToggle(lowVisionToggle, "lowVisionMode", state, async (enabled) => {
    await sendToTab(tabId, { action: "toggleLowVision", enabled });
  });

  // Initialize modes on the page when popup opens
  await sendToTab(tabId, {
    action: "initModes",
    settings: { ...state },
  });

  // --- translation section (if your popup wires these IDs) ---
  const translateBtn     = document.getElementById("translateBtn");
  const translateTextEl  = document.getElementById("translateText");
  const targetLangEl     = document.getElementById("targetLang");
  const translatedOutEl  = document.getElementById("translatedResult");

  if (translateBtn && translateTextEl && targetLangEl && translatedOutEl) {
    const translateTextAPI = async (text, target_language) => {
      try {
        const res = await fetch("http://localhost:8080/translate", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json",
          },
          body: JSON.stringify({ text, target_language }),
        });
        const data = await res.json();
        return data?.translated_text ?? text;
      } catch (err) {
        console.error("Translation error:", err);
        return text;
      }
    };

    translateBtn.addEventListener("click", async () => {
      const text = (translateTextEl.value || "").trim();
      const lang = (targetLangEl.value || "english").trim();
      if (!text) {
        translatedOutEl.textContent = "Please enter some text.";
        return;
      }
      translateBtn.disabled = true;
      const originalLabel = translateBtn.textContent;
      translateBtn.textContent = "Translating...";
      const out = await translateTextAPI(text, lang);
      translatedOutEl.textContent = out;
      translateBtn.disabled = false;
      translateBtn.textContent = originalLabel;
    });
  }
});