"use strict";
let hymnal, accessKey;
const decodeBytes = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));

function unseal(data, name) {
  const bytes = decodeBytes(data);
  return crypto.subtle.decrypt({
    name: "AES-GCM", iv: bytes.subarray(0, 12), additionalData: new TextEncoder().encode(name)
  }, accessKey, bytes.subarray(12));
}

const form = document.querySelector("#unlock");
const message = document.querySelector("#message");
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
    hymnal = JSON.parse(new TextDecoder().decode(await unseal(library.data, "library")));
    password.value = "";
    const script = document.createElement("script");
    script.src = "app.js?v=2";
    script.onload = () => {
      document.body.classList.remove("locked");
      form.parentElement.remove();
      reveal("center");
    };
    script.onerror = () => {
      message.textContent = "화면을 불러오지 못했습니다. 새로고침해 주세요.";
    };
    document.head.append(script);
  } catch (error) {
    message.textContent = error.name === "OperationError" ? "비밀번호가 맞지 않습니다." :
      "자료를 열 수 없습니다. 최신 브라우저에서 다시 열어 주세요.";
    password.select();
    submit.disabled = false;
    submit.textContent = "열기";
  }
};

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
