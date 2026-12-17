"use strict";
let hymnal, accessKey;
const decodeBytes = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));

function unseal(data, name) {
  const bytes = typeof data === "string" ? decodeBytes(data) : data;
  return crypto.subtle.decrypt({
    name: "AES-GCM", iv: bytes.subarray(0, 12), additionalData: new TextEncoder().encode(name)
  }, accessKey, bytes.subarray(12));
}

const form = document.querySelector("#unlock");
const message = document.querySelector("#message");
const remember = document.querySelector("#remember");
const forget = document.querySelector("#forget");

// IndexedDB can store a non-extractable CryptoKey without exporting its bytes.
function keyStore(mode, action) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("sda-hymnal-access", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("keys");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      try {
        const tx = db.transaction("keys", mode);
        const result = action(tx.objectStore("keys"));
        tx.oncomplete = () => resolve(result.result);
        tx.onabort = () => reject(tx.error);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

async function unlockLibrary() {
  const bytes = await unseal(library.data, "library");
  hymnal = JSON.parse(new TextDecoder().decode(bytes));
}

function showHymnal() {
  const script = document.createElement("script");
  script.src = "app.js?v=9";
  script.onload = () => {
    document.body.classList.remove("locked");
    form.parentElement.remove();
    reveal("center");
  };
  script.onerror = () => {
    form.hidden = false;
    message.textContent = "화면을 불러오지 못했습니다. 새로고침해 주세요.";
  };
  document.head.append(script);
}

async function restoreAccess() {
  try {
    accessKey = await keyStore("readonly", store => store.get("library"));
    if (accessKey) {
      await unlockLibrary();
      forget.hidden = false;
      showHymnal();
      return;
    }
  } catch {
    if (!accessKey) {
      remember.checked = false;
      remember.disabled = true;
      message.textContent = "브라우저 저장소를 사용할 수 없어 자동 로그인이 꺼졌습니다.";
    }
    accessKey = null;
  }
  form.hidden = false;
}

forget.onclick = async () => {
  try {
    await keyStore("readwrite", store => store.delete("library"));
    location.reload();
  } catch {
    alert("자동 로그인을 해제하지 못했습니다. 브라우저에서 이 사이트의 데이터를 지워 주세요.");
  }
};

form.onsubmit = async event => {
  event.preventDefault();
  const password = document.querySelector("#password");
  const submit = form.querySelector("button");
  message.textContent = "";
  submit.disabled = true;
  submit.textContent = "확인 중…";
  try {
    const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password.value),
      "PBKDF2", false, ["deriveKey"]);
    accessKey = await crypto.subtle.deriveKey({
      name: "PBKDF2", salt: decodeBytes(library.salt), iterations: library.iterations, hash: "SHA-256"
    }, material, {name: "AES-GCM", length: 256}, false, ["decrypt"]);
    await unlockLibrary();
    password.value = "";
    if (remember.checked) {
      try {
        await keyStore("readwrite", store => store.put(accessKey, "library"));
        forget.hidden = false;
      } catch {
        alert("자동 로그인을 저장하지 못했습니다. 이번에는 비밀번호로만 접속합니다.");
      }
    }
    showHymnal();
  } catch (error) {
    message.textContent = error.name === "OperationError" ? "비밀번호가 맞지 않습니다." :
      "자료를 열 수 없습니다. 최신 브라우저에서 다시 열어 주세요.";
    password.select();
    submit.disabled = false;
    submit.textContent = "열기";
  }
};

restoreAccess();

const publishedSite = "https://xo7866-ship-it.github.io/SDA-Hymnal/";
// file: pages can load local scripts, but cannot fetch local binary files.
const trackData = new Map();
async function loadRecording(number, signal) {
  const path = "audio/" + number;
  const local = location.protocol === "file:";
  let data;
  if (local) {
    const script = document.createElement("script");
    script.src = path + ".js";
    try {
      await new Promise(resolve => {
        script.onload = script.onerror = resolve;
        document.head.append(script);
      });
      data = trackData.get(number);
    } finally {
      trackData.delete(number);
      script.remove();
    }
  }
  // A source checkout may contain only .bin files. Fetch the encrypted copy on demand.
  if (!data) {
    const url = (local ? publishedSite : "") + path + ".bin";
    const response = await fetch(url, {signal, credentials:"omit", referrerPolicy:"no-referrer"});
    if (!response.ok) throw new Error("Audio " + response.status);
    data = new Uint8Array(await response.arrayBuffer());
  }
  return new Blob([await unseal(data, path)], {type:"audio/mp4"});
}

// Script payloads keep individual scores available from a local file as well as HTTPS.
const scoreData = new Map();
function loadScore(image, number) {
  const request = document.createElement("script");
  const fail = () => {
    request.remove();
    image.replaceWith("악보를 불러올 수 없습니다. 악보 버튼을 다시 눌러 주세요.");
  };
  request.src = "sealed/" + number + ".js";
  request.onerror = fail;
  request.onload = async () => {
    request.remove();
    const payload = scoreData.get(number);
    scoreData.delete(number);
    if (!image.isConnected) return;
    try {
      const bytes = await unseal(payload, String(number));
      const url = URL.createObjectURL(new Blob([bytes], {type:"image/png"}));
      image.onload = image.onerror = () => URL.revokeObjectURL(url);
      image.src = url;
    } catch { fail(); }
  };
  document.head.append(request);
}
