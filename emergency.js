// ===== ধাপ ২: ইমার্জেন্সি =====
// এই ফিচার AI বা ইন্টারনেট ছাড়াই কাজ করে।
// (load আর save ফাংশন app.js থেকে আসছে)

const DEFAULT_SOS_TEXT = "আমি বিপদে আছি, দ্রুত সাহায্য দরকার!";

const sosModal = document.getElementById("sosModal");
const contactListEl = document.getElementById("contactList");
const nameInput = document.getElementById("contactName");
const numberInput = document.getElementById("contactNumber");
const sosMessageInput = document.getElementById("sosMessage");
const sosStatus = document.getElementById("sosStatus");

let contacts = load("contacts", []); // [{name, number}]

// ---------- কন্টাক্ট লিস্ট দেখানো ----------
function renderContacts() {
  contactListEl.innerHTML = "";
  if (contacts.length === 0) {
    contactListEl.innerHTML = '<li class="empty">এখনো কোনো কন্টাক্ট নেই। নিচে যোগ করুন।</li>';
    return;
  }
  contacts.forEach((c, i) => {
    const li = document.createElement("li");

    const info = document.createElement("span");
    info.textContent = c.name;
    const num = document.createElement("small");
    num.textContent = c.number;
    info.appendChild(num);

    const call = document.createElement("a");
    call.href = "tel:" + c.number;
    call.textContent = "📞";

    const del = document.createElement("button");
    del.textContent = "❌";
    del.onclick = () => {
      if (confirm(c.name + "-কে লিস্ট থেকে মুছবেন?")) {
        contacts.splice(i, 1);
        save("contacts", contacts);
        renderContacts();
      }
    };

    li.append(info, call, del);
    contactListEl.appendChild(li);
  });
}

// ---------- কন্টাক্ট যোগ করা ----------
document.getElementById("addContact").onclick = () => {
  const name = nameInput.value.trim();
  const number = numberInput.value.replace(/[^\d+]/g, "");
  if (!name || number.length < 5) {
    sosStatus.textContent = "নাম আর সঠিক নম্বর দুটোই দিন।";
    return;
  }
  contacts.push({ name, number });
  save("contacts", contacts);
  nameInput.value = "";
  numberInput.value = "";
  sosStatus.textContent = "";
  renderContacts();
};

// ---------- SMS-এর লেখা সেভ ----------
sosMessageInput.addEventListener("change", () => {
  save("sosText", sosMessageInput.value.trim() || DEFAULT_SOS_TEXT);
});

// ---------- লোকেশন বের করা ----------
function getLocation() {
  return new Promise(resolve => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      pos => resolve(pos.coords),
      () => resolve(null), // অনুমতি না দিলে বা না পেলে লোকেশন ছাড়াই যাবে
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  });
}

// ---------- লোকেশনসহ SMS ----------
document.getElementById("sendSosSms").onclick = async () => {
  if (contacts.length === 0) {
    sosStatus.textContent = "আগে অন্তত একজন জরুরি কন্টাক্ট যোগ করুন।";
    return;
  }

  sosStatus.textContent = "লোকেশন খোঁজা হচ্ছে...";
  const coords = await getLocation();

  let text = load("sosText", DEFAULT_SOS_TEXT);
  if (coords) {
    const lat = coords.latitude.toFixed(6);
    const lng = coords.longitude.toFixed(6);
    text += `\nআমার লোকেশন: https://maps.google.com/?q=${lat},${lng}`;
    sosStatus.textContent = "লোকেশন পাওয়া গেছে ✅ SMS অ্যাপ খুলছে...";
  } else {
    sosStatus.textContent = "লোকেশন পাওয়া যায়নি, লোকেশন ছাড়াই SMS যাচ্ছে।";
  }

  const numbers = contacts.map(c => c.number).join(",");
  window.location.href = `sms:${numbers}?body=${encodeURIComponent(text)}`;
};

// ---------- খোলা/বন্ধ ----------
document.getElementById("sosBtn").onclick = () => {
  sosMessageInput.value = load("sosText", DEFAULT_SOS_TEXT);
  sosStatus.textContent = "";
  renderContacts();
  sosModal.classList.remove("hidden");
};
document.getElementById("closeSos").onclick = () => sosModal.classList.add("hidden");
