// ===== আমার এজেন্ট: ধাপ ১ (চ্যাটবট) =====

const DEFAULT_MODEL = "gemini-3.8-flash";
const MAX_HISTORY = 20; // শেষ কয়টা মেসেজ AI-কে পাঠানো হবে

const SYSTEM_PROMPT = `তুমি একজন সহায়ক ব্যক্তিগত AI এজেন্ট।
ব্যবহারকারী বাংলা বা বাংলিশে লিখলে বাংলায় উত্তর দেবে, ইংরেজিতে লিখলে ইংরেজিতে।
উত্তর ছোট, পরিষ্কার আর কাজের রাখবে।
কোনো তথ্য নিশ্চিত না হলে সেটা সৎভাবে বলবে।`;

// ---------- HTML এলিমেন্ট ----------
const chatEl = document.getElementById("chat");
const form = document.getElementById("inputForm");
const input = document.getElementById("userInput");
const sendBtn = document.getElementById("sendBtn");
const modal = document.getElementById("settingsModal");
const apiKeyInput = document.getElementById("apiKeyInput");
const modelInput = document.getElementById("modelInput");

// ---------- নিরাপদভাবে ফোনে সেভ/লোড ----------
function load(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : JSON.parse(v);
  } catch (e) {
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.log("সেভ করা যায়নি:", e);
  }
}

let history = load("history", []); // [{role: "user"|"model", text: "..."}]

// ---------- মেসেজ দেখানো ----------
function escapeHTML(s) {
  return s.replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}
function formatText(s) {
  // **মোটা লেখা** আর `কোড` সাপোর্ট
  return escapeHTML(s)
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}
function addMessage(text, type) {
  const div = document.createElement("div");
  div.className = "msg " + type;
  div.innerHTML = formatText(text);
  chatEl.appendChild(div);
  chatEl.scrollTop = chatEl.scrollHeight;
  return div;
}
function renderHistory() {
  chatEl.innerHTML = "";
  if (history.length === 0) {
    addMessage("আসসালামু আলাইকুম! আমি আপনার এজেন্ট। কী সাহায্য করতে পারি?", "bot");
  }
  history.forEach(m => addMessage(m.text, m.role === "user" ? "user" : "bot"));
}

// ---------- AI-কে প্রশ্ন পাঠানো (লেখা আসতে আসতে দেখাবে) ----------
// onChunk: নতুন লেখা এলে প্রতিবার ডাকা হবে, এ পর্যন্ত পুরো লেখা সহ
async function askModel(model, onChunk) {
  const apiKey = load("apiKey", "");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`;

  const body = {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: history.slice(-MAX_HISTORY).map(m => ({
      role: m.role,
      parts: [{ text: m.text }]
    }))
  };
  // কম "ভাবতে" বলা, যাতে দ্রুত উত্তর আসে
  if (load("fastMode", true)) {
    body.generationConfig = { thinkingConfig: { thinkingLevel: "low" } };
  }

  // ৪৫ সেকেন্ডে প্রথম উত্তর না এলে থেমে যাবে, অনন্তকাল ঝুলে থাকবে না
  const controller = new AbortController();
  let timer = setTimeout(() => controller.abort(), 45000);

  const res = await fetch(url, {
    signal: controller.signal,
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    clearTimeout(timer);
    let msg = "অজানা সমস্যা";
    try {
      const data = await res.json();
      if (data.error) msg = data.error.message;
    } catch (e) {}
    // মডেল "thinking" সেটিং না বুঝলে সেটা বাদ দিয়ে আবার চেষ্টা
    if (/thinking/i.test(msg) && load("fastMode", true)) {
      save("fastMode", false);
      return askModel(model, onChunk);
    }
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }

  let full = "";
  function handleLine(line) {
    if (!line.startsWith("data:")) return;
    const json = line.slice(5).trim();
    if (!json) return;
    try {
      const data = JSON.parse(json);
      const parts = data.candidates?.[0]?.content?.parts || [];
      const piece = parts.filter(p => !p.thought).map(p => p.text || "").join("");
      if (piece) {
        clearTimeout(timer); // উত্তর আসা শুরু হয়েছে
        full += piece;
        onChunk(full);
      }
    } catch (e) {}
  }

  if (res.body && res.body.getReader) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop(); // অসম্পূর্ণ লাইন পরের বারের জন্য রেখে দাও
      lines.forEach(handleLine);
    }
    handleLine(buffer);
  } else {
    (await res.text()).split("\n").forEach(handleLine);
  }
  clearTimeout(timer);

  return full.trim() || "(কোনো উত্তর আসেনি)";
}

// ---------- মডেল ব্যস্ত থাকলে বিকল্প ব্যবস্থা ----------
const sleep = ms => new Promise(r => setTimeout(r, ms));

function isBusyError(err) {
  return [500, 503].includes(err.status) ||
    /high demand|overloaded|unavailable|try again later/i.test(err.message);
}

// আপনার key দিয়ে কোন কোন flash মডেল চলে, Google-এর কাছ থেকে জেনে নেওয়া
async function getBackupModels(mainModel) {
  const cached = load("backupModels", null);
  if (cached && Date.now() - cached.time < 24 * 60 * 60 * 1000) {
    return cached.list.filter(m => m !== mainModel);
  }
  try {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models?pageSize=200",
      { headers: { "x-goog-api-key": load("apiKey", "") } }
    );
    const data = await res.json();
    const list = (data.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes("generateContent"))
      .map(m => m.name.replace("models/", ""))
      .filter(n => /flash/i.test(n) && !/image|tts|live|audio|embed|native|thinking/i.test(n))
      // হালকা (lite) মডেলে সাধারণত ভিড় কম, তাই সেগুলো আগে
      .sort((a, b) => (/lite/i.test(b) ? 1 : 0) - (/lite/i.test(a) ? 1 : 0));
    save("backupModels", { time: Date.now(), list });
    return list.filter(m => m !== mainModel);
  } catch (e) {
    return [];
  }
}

// onStatus: "ভাবছি..." বাবলে কী লেখা দেখাবে
async function askAI(onChunk, onStatus) {
  const mainModel = load("model", DEFAULT_MODEL);

  // ১. মূল মডেলে চেষ্টা, ব্যস্ত থাকলে ৩ সেকেন্ড পর আরেকবার
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      return await askModel(mainModel, onChunk);
    } catch (err) {
      if (!isBusyError(err)) throw err;
      if (attempt === 1) {
        onStatus("মডেল এখন ব্যস্ত, আবার চেষ্টা করছি...");
        await sleep(3000);
      }
    }
  }

  // ২. অন্য মডেলে চেষ্টা
  const backups = (await getBackupModels(mainModel)).slice(0, 3);
  for (const model of backups) {
    onStatus(`অন্য মডেলে চেষ্টা করছি (${model})...`);
    try {
      return await askModel(model, onChunk);
    } catch (err) {
      if (!isBusyError(err) && err.status !== 404) throw err;
    }
  }

  const err = new Error("সব মডেল এখন ব্যস্ত।");
  err.status = 503;
  throw err;
}

// ---------- মেসেজ পাঠানো ----------
let busy = false; // উত্তর আসার আগে আরেকটা মেসেজ যাবে না

form.addEventListener("submit", async e => {
  e.preventDefault();
  if (busy) return;
  const text = input.value.trim();
  if (!text) return;

  if (!load("apiKey", "")) {
    addMessage("আগে ⚙️ সেটিংসে গিয়ে API key দিন।", "error");
    openSettings();
    return;
  }

  history.push({ role: "user", text });
  save("history", history);
  addMessage(text, "user");
  input.value = "";
  input.style.height = "auto";

  busy = true;
  sendBtn.disabled = true;
  const typing = addMessage("ভাবছি...", "bot typing");
  let gotText = false;

  try {
    const reply = await askAI(partial => {
      if (!gotText) {
        gotText = true;
        typing.classList.remove("typing");
      }
      typing.innerHTML = formatText(partial);
      chatEl.scrollTop = chatEl.scrollHeight;
    }, status => {
      if (!gotText) typing.textContent = status;
    });
    typing.classList.remove("typing");
    typing.innerHTML = formatText(reply);
    history.push({ role: "model", text: reply });
    if (typeof speakReply === "function") speakReply(reply);
    save("history", history);
  } catch (err) {
    typing.remove();
    history.pop(); // ব্যর্থ প্রশ্ন বাদ, যাতে পরে আবার পাঠানো যায়
    save("history", history);
    input.value = text;
    let hint = "";
    if (/not found|not supported/i.test(err.message)) {
      hint = "\nমডেলের নাম ভুল হতে পারে, সেটিংসে ঠিক করুন।";
    } else if (/API key/i.test(err.message)) {
      hint = "\nAPI key ঠিক আছে কিনা দেখুন।";
    } else if (/quota|rate/i.test(err.message)) {
      hint = "\nফ্রি লিমিট শেষ, একটু পরে আবার চেষ্টা করুন।";
    } else if (isBusyError(err)) {
      hint = "\nGoogle-এর সার্ভারে এখন অনেক ভিড়। কয়েক মিনিট পর আবার চেষ্টা করুন।";
    } else if (err.name === "AbortError") {
      hint = "\n৪৫ সেকেন্ডেও উত্তর আসেনি। ইন্টারনেট দেখুন, বা একটু পরে আবার চেষ্টা করুন।";
    } else if (/fetch/i.test(err.message)) {
      hint = "\nইন্টারনেট কানেকশন দেখুন।";
    }
    addMessage("সমস্যা: " + err.message + hint, "error");
  } finally {
    busy = false;
    sendBtn.disabled = false;
  }
});

// Enter = পাঠাও, Shift+Enter = নতুন লাইন
input.addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    form.requestSubmit();
  }
});
// লেখার সাথে বক্স বড় হবে
input.addEventListener("input", () => {
  input.style.height = "auto";
  input.style.height = input.scrollHeight + "px";
});

// ---------- সেটিংস ----------
function openSettings() {
  if (typeof updatePinSettings === "function") updatePinSettings();
  apiKeyInput.value = load("apiKey", "");
  modelInput.value = load("model", DEFAULT_MODEL);
  modal.classList.remove("hidden");
}
document.getElementById("settingsBtn").onclick = openSettings;
document.getElementById("cancelSettings").onclick = () => modal.classList.add("hidden");
document.getElementById("saveSettings").onclick = () => {
  save("apiKey", apiKeyInput.value.trim());
  save("model", modelInput.value.trim() || DEFAULT_MODEL);
  modal.classList.add("hidden");
  addMessage("সেটিংস সেভ হয়েছে ✅", "bot");
};

// ---------- চ্যাট মুছে ফেলা ----------
document.getElementById("clearBtn").onclick = () => {
  if (history.length === 0) return;
  history = [];
  save("history", history);
  renderHistory();
};

// ---------- শুরু ----------
renderHistory();
if (!load("apiKey", "") && !document.documentElement.classList.contains("locked")) {
  openSettings();
}

// অফলাইনেও অ্যাপ খুলবে (service worker)
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(err =>
    console.log("অফলাইন মোড চালু হয়নি:", err)
  );
}
