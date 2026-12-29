(() => {
  const status = document.getElementById("network");
  const install = document.getElementById("install");
  let installPrompt = null;
  const updateNetwork = () => {
    const online = navigator.onLine;
    status.textContent = online ? "Online" : "Offline";
    status.dataset.state = online ? "online" : "offline";
  };
  window.addEventListener("online", updateNetwork);
  window.addEventListener("offline", updateNetwork);
  updateNetwork();
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    installPrompt = event;
    install.hidden = false;
  });
  install.addEventListener("click", async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
    install.hidden = true;
  });
  window.addEventListener("appinstalled", () => {
    install.hidden = true;
    installPrompt = null;
  });
})();

const checks = [...document.querySelectorAll("#prepare input")];
const planKey = "lifeboat.plan.v1";
function updatePlan() {
  document.querySelector("#count").textContent =
    checks.filter(box => box.checked).length + " of " + checks.length;
}
try {
  const saved = localStorage.getItem(planKey) || "";
  checks.forEach((box, i) => box.checked = saved[i] === "1");
} catch {
  document.querySelector("#storage").textContent = "Progress is temporary.";
}
updatePlan();
document.querySelector("#prepare").addEventListener("change", () => {
  updatePlan();
  try {
    localStorage.setItem(planKey, checks.map(box => Number(box.checked)).join(""));
  } catch {
    document.querySelector("#storage").textContent = "Progress is temporary.";
  }
});

const limit = 50 * 1024 * 1024;
const encoder = new TextEncoder();
const magic = encoder.encode("LFB1");

// LFB1 | salt (16) | IV (12) | authenticated ciphertext of name length, name and file.
async function transform(file, password, encrypt) {
  if (file.size > limit + (encrypt ? 0 : 1074)) throw Error("File exceeds the size limit.");
  const data = new Uint8Array(await file.arrayBuffer());
  if (!encrypt && (data.length < 51 || !magic.every((v,i) => data[i] === v))) {
    throw Error("Choose a valid LIFEBOAT web backup.");
  }
  const salt = encrypt ? crypto.getRandomValues(new Uint8Array(16)) : data.slice(4,20);
  const iv = encrypt ? crypto.getRandomValues(new Uint8Array(12)) : data.slice(20,32);
  const base = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    {name:"PBKDF2", salt, iterations:600000, hash:"SHA-256"}, base,
    {name:"AES-GCM", length:256}, false, [encrypt ? "encrypt" : "decrypt"]
  );
  const params = {name:"AES-GCM", iv, additionalData:magic};
  if (encrypt) {
    const name = encoder.encode(file.name);
    if (name.length > 1024) throw Error("Shorten the file name and retry.");
    const payload = new Uint8Array(2 + name.length + data.length);
    new DataView(payload.buffer).setUint16(0, name.length);
    payload.set(name, 2);
    payload.set(data, 2 + name.length);
    const sealed = await crypto.subtle.encrypt(params, key, payload);
    return new File([magic, salt, iv, sealed], "backup-" + Date.now() + ".lifeboat");
  }
  const plain = await crypto.subtle.decrypt(params, key, data.subarray(32));
  const length = new DataView(plain).getUint16(0);
  if (!length || length > 1024 || length + 2 > plain.byteLength) throw Error("Invalid file header.");
  const name = new TextDecoder("utf-8", {fatal:true}).decode(new Uint8Array(plain,2,length));
  return new File([plain.slice(2 + length)], name.replace(/[\\/\x00-\x1f\u202a-\u202e]/g,"_"));
}

for (const form of document.forms) {
  const encrypt = form.id === "backup";
  const {source, secret, repeat} = form.elements;
  const output = form.querySelector("output");
  let url;
  function clearResult() {
    if (url) URL.revokeObjectURL(url);
    url = null;
    output.replaceChildren();
  }
  form.addEventListener("input", clearResult);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    clearResult();
    if (!window.crypto?.subtle) {
      output.textContent = "Open LIFEBOAT over HTTPS in a browser with Web Crypto.";
      return;
    }
    if (encrypt && (secret.value.trim().length < 12 || secret.value !== repeat.value)) {
      output.textContent = "Enter matching passphrases of at least 12 characters.";
      return;
    }
    const controls = form.querySelectorAll("input,button");
    controls.forEach(control => control.disabled = true);
    output.textContent = encrypt ? "Encrypting…" : "Verifying…";
    try {
      const result = await transform(source.files[0], secret.value, encrypt);
      const link = document.createElement("a");
      link.href = url = URL.createObjectURL(result);
      link.download = result.name;
      link.textContent = "Download " + result.name;
      output.textContent = encrypt ? "Ready to save. Keep a copy off this device." : "Verified. The restored file is unencrypted.";
      output.append(link);
      form.reset();
    } catch (error) {
      output.textContent = error instanceof DOMException
        ? (encrypt ? "Could not encrypt. Try a smaller file." : "Check your passphrase and backup file.")
        : error.message;
    } finally {
      controls.forEach(control => control.disabled = false);
    }
  });
}
