// ===== ধাপ ৩: অ্যাপ লক (PIN) =====
// PIN সরাসরি সেভ হয় না, শুধু তার hash (গোপন সংকেত) সেভ হয়।
// (load আর save ফাংশন app.js থেকে আসছে)

const AUTO_LOCK_MS = 60 * 1000;   // অ্যাপ থেকে ১ মিনিট বাইরে থাকলে লক
const MAX_TRIES = 5;              // ৫ বার ভুল হলে...
const WAIT_MS = 30 * 1000;        // ...৩০ সেকেন্ড অপেক্ষা

const root = document.documentElement;
const unlockInput = document.getElementById("unlockInput");
const unlockBtn = document.getElementById("unlockBtn");
const lockMsg = document.getElementById("lockMsg");

const pinModal = document.getElementById("pinModal");
const pinModalTitle = document.getElementById("pinModalTitle");
const oldPinWrap = document.getElementById("oldPinWrap");
const newPinWrap = document.getElementById("newPinWrap");
const oldPin = document.getElementById("oldPin");
const newPin = document.getElementById("newPin");
const newPin2 = document.getElementById("newPin2");
const pinMsg = document.getElementById("pinMsg");
const pinStatus = document.getElementById("pinStatus");
const setPinBtn = document.getElementById("setPinBtn");
const removePinBtn = document.getElementById("removePinBtn");

let pinMode = "set"; // "set" | "change" | "remove"
let tries = 0;

// ---------- hash বানানো ----------
async function hashPin(pin, salt) {
  const data = new TextEncoder().encode(salt + ":" + pin);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}
function newSalt() {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  return Array.from(arr).map(b => b.toString(16).padStart(2, "0")).join("");
}
function hasPin() {
  return !!load("pinHash", "");
}
async function checkPin(pin) {
  return (await hashPin(pin, load("pinSalt", ""))) === load("pinHash", "");
}
function validPin(pin) {
  return /^\d{4,8}$/.test(pin);
}

// ---------- লক / আনলক ----------
function lockApp() {
  if (!hasPin()) return;
  document.querySelectorAll(".modal").forEach(m => m.classList.add("hidden"));
  root.classList.add("locked");
  unlockInput.value = "";
  lockMsg.textContent = "";
  setTimeout(() => unlockInput.focus(), 100);
}

async function tryUnlock() {
  const waitUntil = load("pinWaitUntil", 0);
  if (Date.now() < waitUntil) {
    const sec = Math.ceil((waitUntil - Date.now()) / 1000);
    lockMsg.textContent = `অনেকবার ভুল হয়েছে। ${sec} সেকেন্ড পর চেষ্টা করুন।`;
    return;
  }

  const pin = unlockInput.value.trim();
  if (!pin) return;

  if (await checkPin(pin)) {
    tries = 0;
    root.classList.remove("locked");
    unlockInput.value = "";
    lockMsg.textContent = "";
    document.getElementById("userInput").focus();
  } else {
    tries++;
    unlockInput.value = "";
    if (tries >= MAX_TRIES) {
      tries = 0;
      save("pinWaitUntil", Date.now() + WAIT_MS);
      lockMsg.textContent = "৫ বার ভুল হয়েছে। ৩০ সেকেন্ড অপেক্ষা করুন।";
    } else {
      lockMsg.textContent = `ভুল PIN। আর ${MAX_TRIES - tries} বার চেষ্টা করা যাবে।`;
    }
  }
}

unlockBtn.onclick = tryUnlock;
unlockInput.addEventListener("keydown", e => {
  if (e.key === "Enter") tryUnlock();
});

// লক স্ক্রিন থেকেও ইমার্জেন্সি (PIN লাগবে না)
document.getElementById("lockSosBtn").onclick = () => document.getElementById("sosBtn").click();

// হেডারের 🔒 বাটন
document.getElementById("lockBtn").onclick = () => {
  if (hasPin()) lockApp();
  else openPinModal("set");
};

// PIN ভুলে গেলে: সব ডেটা মুছে নতুন করে শুরু
document.getElementById("forgotPin").onclick = () => {
  const ok = confirm(
    "PIN ছাড়া অ্যাপ খোলার একমাত্র উপায় হলো সব ডেটা মুছে ফেলা: " +
    "চ্যাট, API key, জরুরি কন্টাক্ট, সব। ব্যাকআপ না থাকলে এগুলো আর ফেরত আসবে না।\n\nসব মুছে ফেলবেন?"
  );
  if (!ok) return;
  try { localStorage.clear(); } catch (e) {}
  location.reload();
};

// অ্যাপ থেকে বাইরে গেলে সময় গোনা
let hiddenAt = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    hiddenAt = Date.now();
  } else if (hiddenAt && Date.now() - hiddenAt > AUTO_LOCK_MS) {
    lockApp();
  }
});

// ---------- সেটিংসে PIN অংশ ----------
function updatePinSettings() {
  if (hasPin()) {
    pinStatus.textContent = "লক চালু আছে ✅ (১ মিনিট বাইরে থাকলে নিজে লক হবে)";
    setPinBtn.textContent = "PIN বদলান";
    removePinBtn.classList.remove("hidden");
  } else {
    pinStatus.textContent = "লক বন্ধ আছে। যে কেউ ফোন হাতে পেলে অ্যাপ খুলতে পারবে।";
    setPinBtn.textContent = "PIN সেট করুন";
    removePinBtn.classList.add("hidden");
  }
}
document.getElementById("settingsBtn").addEventListener("click", updatePinSettings);

function openPinModal(mode) {
  pinMode = mode;
  oldPin.value = newPin.value = newPin2.value = "";
  pinMsg.textContent = "";
  oldPinWrap.classList.toggle("hidden", mode === "set");
  newPinWrap.classList.toggle("hidden", mode === "remove");
  pinModalTitle.textContent =
    mode === "set" ? "PIN সেট করুন" : mode === "change" ? "PIN বদলান" : "PIN বন্ধ করুন";
  document.getElementById("settingsModal").classList.add("hidden");
  pinModal.classList.remove("hidden");
}

setPinBtn.onclick = () => openPinModal(hasPin() ? "change" : "set");
removePinBtn.onclick = () => openPinModal("remove");
document.getElementById("cancelPin").onclick = () => pinModal.classList.add("hidden");

document.getElementById("savePin").onclick = async () => {
  if (pinMode !== "set" && !(await checkPin(oldPin.value.trim()))) {
    pinMsg.textContent = "বর্তমান PIN ভুল।";
    return;
  }

  if (pinMode === "remove") {
    try {
      localStorage.removeItem("pinHash");
      localStorage.removeItem("pinSalt");
    } catch (e) {}
    pinModal.classList.add("hidden");
    addMessage("অ্যাপ লক বন্ধ করা হয়েছে।", "bot");
    return;
  }

  const p1 = newPin.value.trim();
  const p2 = newPin2.value.trim();
  if (!validPin(p1)) {
    pinMsg.textContent = "PIN শুধু সংখ্যা হবে, ৪ থেকে ৮ অঙ্কের।";
    return;
  }
  if (p1 !== p2) {
    pinMsg.textContent = "দুটো PIN মেলেনি।";
    return;
  }

  const salt = newSalt();
  save("pinSalt", salt);
  save("pinHash", await hashPin(p1, salt));
  pinModal.classList.add("hidden");
  addMessage("PIN সেট হয়েছে ✅ PIN-টা মনে রাখবেন, ভুলে গেলে সব ডেটা মুছতে হবে।", "bot");
};

// শুরুতে লক থাকলে PIN ঘরে কার্সর
if (root.classList.contains("locked")) setTimeout(() => unlockInput.focus(), 100);

// শুরুতেই সেটিংসের PIN অংশ ঠিক অবস্থায় রাখো
updatePinSettings();
