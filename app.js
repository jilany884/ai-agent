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
async function askAI(onChunk) {
  const apiKey = load("apiKey", "");
  const model = load("model", DEFAULT_MODEL);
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

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    let msg = "অজানা সমস্যা";
    try {
      const data = await res.json();
      if (data.error) msg = data.error.message;
    } catch (e) {}
    // মডেল "thinking" সেটিং না বুঝলে সেটা বাদ দিয়ে আবার চেষ্টা
    if (/thinking/i.test(msg) && load("fastMode", true)) {
      save("fastMode", false);
      return askAI(onChunk);
    }
    throw new Error(msg);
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

  return full.trim() || "(কোনো উত্তর আসেনি)";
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
    });
    typing.classList.remove("typing");
    typing.innerHTML = formatText(reply);
    history.push({ role: "model", text: reply });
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
