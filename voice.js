// ===== ধাপ ৪: ভয়েস =====
// 🎤 চেপে কথা বললে লেখা হয়ে যাবে; চাইলে AI-র উত্তর পড়ে শোনাবে।
// বট-এর কোনো মেসেজে চাপ দিলেও সেটা পড়ে শোনাবে (আবার চাপ দিলে থামবে)।
// (load আর save ফাংশন app.js থেকে আসছে)

const micBtn = document.getElementById("micBtn");
const voiceLangSel = document.getElementById("voiceLang");
const autoSpeakBox = document.getElementById("autoSpeak");
const userInput = document.getElementById("userInput");

// ---------- সেটিংস ----------
function loadVoiceSettings() {
  voiceLangSel.value = load("voiceLang", "bn-BD");
  autoSpeakBox.checked = load("autoSpeak", false);
}
document.getElementById("settingsBtn").addEventListener("click", loadVoiceSettings);
document.getElementById("saveSettings").addEventListener("click", () => {
  save("voiceLang", voiceLangSel.value);
  save("autoSpeak", autoSpeakBox.checked);
});

// ---------- পড়ে শোনানো ----------
function cleanForSpeech(text) {
  return text
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*`#_>]/g, "")
    .trim();
}

function speak(text) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const clean = cleanForSpeech(text);
  if (!clean) return;

  // লেখায় বাংলা অক্ষর থাকলে বাংলা কণ্ঠ, না হলে ইংরেজি
  const lang = /[ঀ-৿]/.test(clean) ? "bn-BD" : "en-US";
  const u = new SpeechSynthesisUtterance(clean);
  u.lang = lang;
  const voice = speechSynthesis.getVoices().find(v =>
    v.lang.replace("_", "-").toLowerCase().startsWith(lang.slice(0, 2)));
  if (voice) u.voice = voice;
  speechSynthesis.speak(u);
}

// app.js উত্তর আসার পর এটা ডাকে
function speakReply(text) {
  if (load("autoSpeak", false)) speak(text);
}

// বট-এর মেসেজে চাপ দিলে পড়ে শোনাও / থামাও
document.getElementById("chat").addEventListener("click", e => {
  const msg = e.target.closest(".msg.bot");
  if (!msg || msg.classList.contains("typing")) return;
  if (!("speechSynthesis" in window)) return;
  if (speechSynthesis.speaking) speechSynthesis.cancel();
  else speak(msg.textContent);
});
if ("speechSynthesis" in window) {
  document.getElementById("chat").classList.add("can-speak");
  speechSynthesis.getVoices(); // কিছু ফোনে কণ্ঠের লিস্ট আগে থেকে লোড করতে হয়
}

// অ্যাপ লক হলে বা বাইরে গেলে কথা বলা থামাও
document.addEventListener("visibilitychange", () => {
  if (document.hidden && "speechSynthesis" in window) speechSynthesis.cancel();
});

// ---------- বলে লেখা ----------
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

if (Recognition) {
  micBtn.classList.remove("hidden");
  let rec = null;
  let baseText = "";

  function stopListening() {
    if (rec) rec.stop();
  }

  micBtn.onclick = () => {
    if (rec) return stopListening();
    if ("speechSynthesis" in window) speechSynthesis.cancel();

    rec = new Recognition();
    rec.lang = load("voiceLang", "bn-BD");
    rec.interimResults = true;
    rec.continuous = false;

    baseText = userInput.value.trim();
    micBtn.classList.add("listening");

    rec.onresult = e => {
      let said = "";
      for (const r of e.results) said += r[0].transcript;
      userInput.value = (baseText ? baseText + " " : "") + said;
      userInput.dispatchEvent(new Event("input")); // বক্সের উচ্চতা ঠিক করতে
    };
    rec.onerror = e => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        addMessage("মাইক্রোফোনের অনুমতি দেওয়া হয়নি। ব্রাউজারের সেটিংসে অনুমতি দিন।", "error");
      } else if (e.error === "network") {
        addMessage("ভয়েস লেখার জন্য ইন্টারনেট লাগে।", "error");
      }
    };
    rec.onend = () => {
      rec = null;
      micBtn.classList.remove("listening");
      userInput.focus();
    };
    rec.start();
  };

  // লক হলে শোনা বন্ধ
  document.getElementById("lockBtn").addEventListener("click", stopListening);
  document.addEventListener("visibilitychange", () => { if (document.hidden) stopListening(); });
}
