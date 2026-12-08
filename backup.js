// ===== ব্যাকআপ: ডেটা ফাইলে সেভ / ফাইল থেকে ফেরত =====
// API key আর PIN ইচ্ছে করে ব্যাকআপে রাখা হয় না, যাতে ফাইল কারো হাতে গেলেও সমস্যা না হয়।
// (load আর save ফাংশন app.js থেকে আসছে)

const BACKUP_KEYS = ["history", "contacts", "sosText", "model"];

document.getElementById("exportBtn").onclick = () => {
  const data = { app: "amar-agent", version: 1, time: new Date().toISOString() };
  BACKUP_KEYS.forEach(k => {
    const v = load(k, null);
    if (v !== null) data[k] = v;
  });

  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `agent-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

const importFile = document.getElementById("importFile");
document.getElementById("importBtn").onclick = () => importFile.click();

importFile.onchange = async () => {
  const file = importFile.files[0];
  importFile.value = "";
  if (!file) return;

  let data;
  try {
    data = JSON.parse(await file.text());
  } catch (e) {
    alert("ফাইলটা পড়া যায়নি। সঠিক ব্যাকআপ ফাইল বাছুন।");
    return;
  }
  if (!data || data.app !== "amar-agent") {
    alert("এটা এই অ্যাপের ব্যাকআপ ফাইল না।");
    return;
  }
  if (!confirm("এখনকার চ্যাট আর কন্টাক্ট ব্যাকআপ দিয়ে বদলে যাবে। চালিয়ে যাবেন?")) return;

  if (Array.isArray(data.history)) {
    save("history", data.history.filter(m =>
      m && (m.role === "user" || m.role === "model") && typeof m.text === "string"));
  }
  if (Array.isArray(data.contacts)) {
    save("contacts", data.contacts.filter(c =>
      c && typeof c.name === "string" && typeof c.number === "string"));
  }
  if (typeof data.sosText === "string") save("sosText", data.sosText);
  if (typeof data.model === "string" && data.model) save("model", data.model);

  location.reload();
};
