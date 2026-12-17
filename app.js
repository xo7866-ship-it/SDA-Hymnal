"use strict";
const $ = selector => document.querySelector(selector);
const body = document.body;
const list = $("#list");
const query = $("#query");
const page = $("#page");
const mobile = matchMedia("(max-width: 820px), (max-width: 960px) and (max-height: 520px)");
const firstReading = 760;
const normalize = text => text.normalize().toLowerCase().replace(/\s/g, "");
const entries = hymnal.map(([title, lines], index) => ({
  number: index + 1, title, lines, key: normalize(title),
  text: lines.join(" ").replace(/\n/g, " "), reading: index + 1 >= firstReading
}));
for (const item of entries) item.lyrics = normalize(item.text);

// Bethlehem 찬미가 차례. 각 숫자는 해당 주제의 마지막 장이며 교독문까지 연속된다.
const contents = [
  ["예배", [["영광송",14], ["경배와 찬양",51], ["명상, 예배준비",61], ["폐회",64],
    ["안식일",83], ["헌금",87], ["아침",96], ["저녁",105]]],
  ["삼위",106], ["성부",121],
  ["성자", [["초림",125], ["생애와 봉사",128], ["고난과 죽으심",147], ["부활",154],
    ["중보와 심판",159], ["사랑과 자비",182], ["영광과 찬송",195], ["재림",215]]],
  ["성령",229], ["성경",240], ["계명",242],
  ["교회", [["교회",248], ["선교",280]]],
  ["예식", [["침례",282], ["성찬",284], ["혼례",286], ["봉헌",287], ["장례",289]]],
  ["초기 재림운동",295], ["부르심",316],
  ["그리스도인의 생활", [["회개",332], ["구원과 속량",355], ["믿음과 신뢰",387],
    ["소망",408], ["헌신",431], ["명상과 기도",495], ["인도와 보호",534], ["순례",543],
    ["순종",546], ["시련과 승리",565], ["경성",578], ["천국",608], ["그리스도인 사랑",609],
    ["그리스도인 가정",614], ["기쁨과 화평",646], ["성도의 삶",653], ["봉사와 구제",655],
    ["절제",656], ["신유",660], ["축복과 감사",664]]],
  ["재림청년", [["어린이",693], ["개척대",696], ["청년",699]]],
  ["기타", [["송년과 신년",701], ["생일",703], ["이별",704]]],
  ["특창",755], ["애국",758], ["애국가",759], ["교독문",859]
];
let topicStart = 0;
function indexTopic([name, value], parent = "") {
  const start = topicStart;
  const children = Array.isArray(value) ? value.map(child => indexTopic(child, name)) : [];
  if (!children.length) {
    const path = parent && parent !== name ? parent + " › " + name : name;
    while (topicStart < value) entries[topicStart++].topic = path;
  }
  return {name, start, end: topicStart, children};
}
const topics = contents.map(group => indexTopic(group));
for (const item of entries) item.topicKey = normalize(item.topic).replace("›", "");

function fromHash() {
  return entries[Number(location.hash.slice(1)) - 1];
}
let current = null;
let filter = "all", collection = "", sheet = false, zoom = 100;
let saved = {};
try { saved = JSON.parse(localStorage.getItem("hymnal-v1")) || {}; } catch {}
const pins = new Set(saved.pins);
const personalSongs = (saved.songs || []).map(n => entries[n-1]);
let songs = personalSongs;
let position = -1;
let recent = saved.recent || [];
let size = saved.size || (mobile.matches ? 21 : 24);

function save() {
  try {
    localStorage.setItem("hymnal-v1", JSON.stringify({
      pins: [...pins], songs: personalSongs.map(item => item.number),
      recent, size, dark: body.classList.contains("dark")
    }));
  } catch { /* Keep the controls usable when browser storage is disabled. */ }
}

function label(button, text) {
  button.title = text;
  button.setAttribute("aria-label", text);
}
function pressed(button, value) {
  button.setAttribute("aria-pressed", String(value));
}
function setTheme(dark) {
  body.classList.toggle("dark", dark);
  $("#theme use").setAttribute("href", dark ? "#sun" : "#moon");
  label($("#theme"), dark ? "라이트 모드" : "다크 모드");
}
$("#theme").onclick = () => {
  setTheme(!body.classList.contains("dark"));
  save();
};

const escapeText = text => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
function highlight(text, term, snippet = false) {
  if (!term) return escapeText(text);
  const start = normalize(text).indexOf(term);
  if (start < 0) return escapeText(text);
  const chars = [...text.matchAll(/\S/g)];
  const a = chars[start].index, b = chars[start + term.length - 1].index + 1;
  const left = snippet ? Math.max(0, a - 5) : 0;
  return (left ? "…" : "") + escapeText(text.slice(left, a)) +
    "<mark>" + escapeText(text.slice(a, b)) + "</mark>" + escapeText(text.slice(b));
}

const chapterPattern = /^(?:제)?(\d+)장?$/;
const topicMatch = (item, term) => term.length >= 2 && item.topicKey.includes(term);
function findEntries(items, term) {
  if (!term) return items;
  const chapter = term.match(chapterPattern);
  if (chapter) return items.filter(item => item.number === Number(chapter[1]));
  const rank = item => topicMatch(item, term) ? 0 : item.key === term ? 1 : item.key.includes(term) ? 2 : 3;
  return items.filter(item => topicMatch(item, term) || item.key.includes(term) || item.lyrics.includes(term))
    .sort((a,b) => rank(a) - rank(b));
}

function searchDetail(item, term) {
  if (topicMatch(item, term)) return '<small class="topic-path">' + highlight(item.topic, term) + '</small>';
  if (!term || chapterPattern.test(term) || item.key.includes(term)) return "";
  return "<small>" + highlight(item.text, term, true) + "</small>";
}

function listItem(item, term) {
  const { number, title } = item;
  const active = number === current?.number;
  return `<div class="item${active ? " current" : ""}" data-number="${number}">
    <button class="open" aria-current="${active}"><span class="num">${number}장</span>
      <span class="name">${highlight(title,term)}${searchDetail(item,term)}</span></button>
    <button class="pin" aria-pressed="${pins.has(number)}" aria-label="${number}장 북마크">
      <svg><use href="#bookmark"/></svg></button></div>`;
}

function topicBranch({name, start, end, children}) {
  const rows = children.length ? children.map(topicBranch).join("") :
    entries.slice(start, end).map(item => listItem(item, "")).join("");
  return `<details${name === "예배" ? " open" : ""}>
    <summary><svg><use href="#arrow"/></svg>${name}<small>${start + 1}${start+1 === end ? "" : "–"+end}장</small></summary>
    ${rows}</details>`;
}

function renderList() {
  const term = normalize(query.value);
  for (const match of page.querySelectorAll("mark")) match.replaceWith(match.textContent);
  const tree = filter === "topics" && !term;
  let results = collection === "history" ? recent.map(n => entries[n-1]) : entries;
  if (collection === "saved") results = results.filter(item => pins.has(item.number));
  if (filter === "reading") results = results.filter(item => item.reading);
  if (collection !== "history" && $("select").value === "title") {
    results = [...results].sort((a,b) => a.title.localeCompare(b.title, "ko"));
  }
  results = findEntries(results, term);

  $("#clear").hidden = !query.value;
  $("kbd").hidden = !!query.value;
  $("#reset").hidden = !collection;
  $("#order").hidden = tree || collection === "history";
  pressed($("#history"), collection === "history");
  pressed($("#saved"), collection === "saved");
  for (const button of $("#filters").children) pressed(button, filter === button.dataset.filter);
  const name = collection === "history" ? "최근 본 항목" : collection === "saved" ? "북마크" : term ? "검색 결과" : "총";
  $("#count").innerHTML = tree ? "대분류 <b>" + topics.length + "</b>개" : name + " <b>" + results.length + "</b>개";
  list.innerHTML = tree ? topics.map(topicBranch).join("") : results.map(item => listItem(item, term)).join("");
  if (!results.length) {
    list.innerHTML = '<p class="empty">' + (collection === "saved" && !pins.size ?
      "저장한 북마크가 없습니다.<br>북마크 아이콘을 눌러 추가하세요." :
      "일치하는 항목이 없습니다.<br>검색어나 목록 종류를 바꿔 보세요.") + '</p>';
  }
  list.scrollTop = 0;
}
function markButton() {
  pressed($("#mark"), pins.has(current.number));
  label($("#mark"), pins.has(current.number) ? "북마크 삭제" : "북마크 추가");
}
function togglePin(n) {
  if (pins.has(n)) pins.delete(n);
  else pins.add(n);
  save();
  if (current) markButton();
  if (collection === "saved") {
    const top = list.scrollTop;
    renderList();
    list.scrollTop = top;
  } else {
    const button = list.querySelector('[data-number="' + n + '"] .pin');
    if (button) pressed(button, pins.has(n));
  }
}
$("#mark").onclick = () => togglePin(current.number);

function setNumber(value) {
  query.value = value;
  const item = entries[Number(value) - 1];
  $("#open-number").disabled = !item;
  $("#open-number span").textContent = item ? item.number + "장 " + item.title :
    value ? "1~" + entries.length + "장을 입력해 주세요" : "찬미가 열기";
}
function showHome() {
  stopRecording();
  current = null;
  filter = "all";
  collection = "";
  sheet = false;
  body.classList.remove("worship", "searching");
  body.classList.add("home");
  focusMode(false);
  drawer(false);
  document.title = "SDA찬미가";
  pressed($("#history"), false);
  pressed($("#saved"), false);
  setNumber("");
}
$("#home").onclick = () => {
  if (location.hash) history.pushState(null, "", location.href.split("#")[0]);
  showHome();
};
function dial(key) {
  if (key === "Enter") openEntry(entries[Number(query.value) - 1]);
  else if (key === "Backspace") setNumber(query.value.slice(0, -1));
  else if (key === "Escape") setNumber("");
  else if (query.value.length < 3) setNumber(query.value.replace(/^0/, "") + key);
}
$("#dial").onclick = event => {
  const button = event.target.closest("button");
  if (!button) return;
  const keys = {"reset-number": "Escape", erase: "Backspace", "open-number": "Enter"};
  dial(keys[button.id] || button.textContent);
};
$("#show-list").onclick = () => showCollection("");
query.onfocus = () => {
  if (!current && !body.classList.contains("searching")) {
    body.classList.add("searching");
    renderList();
  }
};

function drawer(open) {
  if (!current && open) body.classList.add("searching");
  const overlay = open && mobile.matches && !!current;
  body.classList.toggle("drawer", overlay);
  $("main").inert = $("header").inert = overlay;
  if (!open) query.blur();
}
function search() {
  focusMode(false);
  if (mobile.matches && (collection || filter !== "all")) {
    collection = "";
    filter = "all";
    renderList();
  }
  if (current) drawer(true);
  query.focus({preventScroll: true});
  query.select();
}
$("#browse").onclick = search;
$("#close").onclick = $("#backdrop").onclick = () => current ? drawer(false) : showHome();
mobile.onchange = () => drawer(false);
query.oninput = renderList;
query.onkeydown = event => {
  if (event.key === "Enter" && !event.isComposing) list.querySelector(".open")?.click();
};
$("#clear").onclick = () => {
  query.value = "";
  renderList();
  reveal("center");
  query.focus();
};
$("#filters").onclick = event => {
  if (!event.target.dataset.filter) return;
  filter = event.target.dataset.filter;
  if (filter === "topics") {
    collection = "";
    query.value = "";
  }
  renderList();
};
$("select").onchange = event => {
  $("#order span").textContent = event.target.selectedOptions[0].textContent;
  renderList();
};
function showCollection(id) {
  collection = collection === id ? "" : id;
  filter = "all";
  query.value = "";
  renderList();
  drawer(true);
  if (!collection) reveal("center");
}
$("#saved").onclick = () => showCollection("saved");
$("#history").onclick = () => showCollection("history");
$("#reset").onclick = () => showCollection("");

function resize(amount) {
  if (sheet) zoom = Math.min(300, Math.max(50, zoom + amount * 25));
  else size = Math.min(48, Math.max(16, size + amount * 2));
  page.style.setProperty("--size", size + "px");
  page.style.setProperty("--zoom", zoom + "%");
  $("#smaller").disabled = sheet ? zoom <= 50 : size <= 16;
  $("#larger").disabled = sheet ? zoom >= 300 : size >= 48;
  if (amount && !sheet) save();
}

function renderPage() {
  const {number, title, reading, lines} = current;
  if (reading) sheet = false;
  document.title = number + "장 " + title + " · SDA찬미가";
  $("#chapter").textContent = "제" + number + "장";
  $("#title").textContent = title;
  const banner = $(".banner");
  const scene = chapterScenes[number];
  banner.dataset.scene = scene?.name || "chapel";
  if (scene) {
    banner.style.setProperty("--art", "url(" + scene.file + ".png)");
    banner.style.setProperty("--row", scene.row * 50 + "%");
  }
  updateNavigation();
  $("#words span").textContent = reading ? "교독문" : "가사";
  $("#score").hidden = reading;
  pressed($("#words"), !sheet);
  pressed($("#score"), sheet);
  markButton();
  page.className = reading ? "reading" : sheet ? "sheet" : "";
  if (sheet) {
    const image = new Image();
    image.alt = number + "장 " + title + " 악보";
    page.replaceChildren(image);
    loadScore(image, number);
  } else {
    const term = position >= 0 ? "" : normalize(query.value);
    const match = current.key.includes(term) || chapterPattern.test(term) ? "" : term;
    page.innerHTML = lines.map((line, i) => {
      if (reading) return '<p class="' + (i % 2 ? "response" : "") + '">' + highlight(line, match) + '</p>';
      const [verse, chorus] = line.split("\n");
      return "<h2>" + (i+1) + "절</h2><p>" + highlight(verse, match) + "</p>" +
        (chorus ? "<h2>후렴</h2><p>" + highlight(chorus, match) + "</p>" : "");
    }).join("");
  }
  for (const id of ["#smaller", "#larger"]) {
    $(id + " span").hidden = sheet;
    $(id + " svg").toggleAttribute("hidden", !sheet);
  }
  label($("#smaller"), sheet ? "악보 축소" : "글자 작게");
  label($("#larger"), sheet ? "악보 확대" : "글자 크게");
  resize(0);
  page.scrollTo(0, 0);
  const first = page.querySelector("mark");
  if (first && first.getBoundingClientRect().bottom > page.getBoundingClientRect().bottom) {
    first.scrollIntoView({block: "center"});
  }
}

function reveal(block) {
  list.querySelector(".current")?.scrollIntoView({block});
}

const audio = $("#recording");
const listen = $("#listen");
const seek = $("#seek");
const audioStatus = $("#audio-status");
let trackRequest;
let speed = 100, pitch = 0;
let soundContext, source, shifter, pitchLoading = false, pitchUnavailable = false;

function updateTuning() {
  audio.preservesPitch = true;
  audio.playbackRate = speed / 100;
  $("#speed").value = audio.playbackRate.toFixed(2) + "×";
  $("#pitch").value = pitchUnavailable ? "불가" : pitchLoading ? "…" :
    pitch ? (pitch > 0 ? "+" : "") + pitch : "원키";
  $("#slower").disabled = speed <= 50;
  $("#faster").disabled = speed >= 150;
  $("#lower").disabled = pitchLoading || pitchUnavailable || pitch <= -6;
  $("#higher").disabled = pitchLoading || pitchUnavailable || pitch >= 6;
  $("#reset-tuning").disabled = speed === 100 && pitch === 0;
}
// Keep the unshifted recording on a direct path, without processing latency.
function setPitch(next) {
  if (next) shifter.schedule({active: true, semitones: next});
  if (next && !pitch) {
    source.disconnect();
    source.connect(shifter);
    shifter.connect(soundContext.destination);
  } else if (!next && pitch) {
    source.disconnect();
    shifter.disconnect();
    source.connect(soundContext.destination);
  }
  pitch = next;
  updateTuning();
}
function resetTuning() {
  speed = 100;
  setPitch(0);
}
async function changePitch(step) {
  if (shifter) return setPitch(pitch + step);
  const item = current;
  pitchLoading = true;
  updateTuning();
  try {
    soundContext = new AudioContext();
    await soundContext.resume();
    shifter = await SignalsmithStretch(soundContext, {
      numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1]
    });
    source = soundContext.createMediaElementSource(audio);
    source.connect(soundContext.destination);
    if (audio.paused) soundContext.suspend();
  } catch {
    pitchUnavailable = true;
    soundContext?.close();
    soundContext = null;
  }
  pitchLoading = false;
  if (!pitchUnavailable && item === current && trackRequest) setPitch(step);
  else updateTuning();
}
$("#slower").onclick = () => { speed -= 5; updateTuning(); };
$("#faster").onclick = () => { speed += 5; updateTuning(); };
$("#lower").onclick = () => changePitch(-1);
$("#higher").onclick = () => changePitch(1);
$("#reset-tuning").onclick = resetTuning;

function showPlayback() {
  const playing = !audio.paused;
  listen.classList.toggle("playing", playing);
  $("#listen use").setAttribute("href", playing ? "#pause" : "#play");
  $("#listen span").textContent = playing ? "멈춤" : "재생";
  label(listen, playing ? "일시정지" : "찬미가 재생");
}
function stopRecording() {
  trackRequest?.abort();
  trackRequest = null;
  resetTuning();
  if (audio.src) {
    audio.pause();
    if (source) soundContext.suspend();
    URL.revokeObjectURL(audio.src);
    audio.removeAttribute("src");
    audio.load();
  }
  listen.disabled = false;
  showPlayback();
  $("#player").hidden = $("#timeline").hidden = true;
  audioStatus.textContent = "";
}
function timeLabel(seconds) {
  return Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
}
audio.ontimeupdate = () => {
  seek.value = audio.currentTime;
  $("#elapsed").textContent = timeLabel(audio.currentTime);
};
audio.onloadedmetadata = () => {
  seek.max = audio.duration;
  $("#duration").textContent = timeLabel(audio.duration);
  $("#timeline").hidden = false;
  audio.ontimeupdate();
};
seek.oninput = () => { audio.currentTime = Number(seek.value); };
audio.onplay = () => {
  if (source && !audio.paused && soundContext.state === "suspended") soundContext.resume();
  showPlayback();
};
audio.onended = showPlayback;
audio.onpause = () => {
  if (audio.paused && source) soundContext.suspend();
  showPlayback();
};
$("#stop").onclick = stopRecording;
listen.onclick = async () => {
  if (!audio.paused) return audio.pause();
  if (soundContext && soundContext.state !== "running") soundContext.resume();
  const request = trackRequest = new AbortController();
  $("#player").hidden = false;
  audioStatus.textContent = "";
  try {
    if (!audio.src) {
      listen.disabled = true;
      audioStatus.textContent = "음원을 불러오는 중…";
      const blob = await loadRecording(current.number, request.signal);
      if (request.signal.aborted) return;
      audio.src = URL.createObjectURL(blob);
      listen.disabled = false;
      audioStatus.textContent = "";
    }
    await audio.play();
  } catch (error) {
    if (request.signal.aborted || error.name === "AbortError") return;
    if (error.name === "NotAllowedError") {
      audioStatus.textContent = "재생을 한 번 더 눌러 주세요.";
      return;
    }
    stopRecording();
    $("#player").hidden = false;
    audioStatus.textContent = location.protocol === "file:" ?
      "오프라인 음원 파일과 인터넷 연결을 확인해 주세요." :
      "음원을 열지 못했습니다. 다시 눌러 주세요.";
  }
};

function openEntry(item, push = true) {
  if (!item) return;
  stopRecording();
  const missing = [124, 608, 759].includes(item.number);
  listen.hidden = item.reading || missing;
  $("#no-track").hidden = !missing;
  const fromDial = !current && !body.classList.contains("searching");
  body.classList.remove("home", "searching");
  if (fromDial) query.value = "";
  current = item;
  if (push && songs === personalSongs && fromHash() !== item) history.pushState(null, "", "#" + item.number);
  recent = [item.number, ...recent.filter(n => n !== item.number)].slice(0, 30);
  save();
  drawer(false);
  if (fromDial || collection === "history") {
    renderList();
    reveal("center");
  } else {
    const last = list.querySelector(".current");
    last?.classList.remove("current");
    last?.firstElementChild.setAttribute("aria-current", "false");
    const active = list.querySelector('[data-number="' + item.number + '"]');
    active?.classList.add("current");
    active?.firstElementChild.setAttribute("aria-current", "true");
    reveal("nearest");
  }
  renderPage();
}
list.onclick = event => {
  const row = event.target.closest(".item");
  if (!row) return;
  const n = Number(row.dataset.number);
  if (event.target.closest(".pin")) togglePin(n);
  else {
    if (row.querySelector("small:not(.topic-path)")) sheet = false;
    openEntry(entries[n-1]);
  }
};
window.onhashchange = openLink;
$("#prev").onclick = () => step(-1);
$("#next").onclick = () => step(1);
$("#words").onclick = () => { sheet = false; renderPage(); };
$("#score").onclick = () => { sheet = true; renderPage(); };
$("#smaller").onclick = () => resize(-1);
$("#larger").onclick = () => resize(1);

function focusMode(enabled) {
  body.classList.toggle("focused", enabled);
  $("#focus use").setAttribute("href", enabled ? "#shrink" : "#expand");
  label($("#focus"), enabled ? "집중 모드 종료" : "집중 모드");
  if (!enabled) reveal("nearest");
}
$("#focus").onclick = () => focusMode(!body.classList.contains("focused"));
document.addEventListener("keydown", event => {
  if (planner.open || event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
  if (!current && !body.classList.contains("searching") && /^(\d|Backspace|Escape|Enter)$/.test(event.key)) {
    if (event.key === "Enter" && event.target.closest("button")) return;
    event.preventDefault();
    dial(event.key);
    if (/^\d$/.test(event.key)) $("#open-number").focus();
    return;
  }
  if (event.key === "Escape") {
    if (!current) showHome();
    else if (position >= 0 && !body.classList.contains("focused")) endService();
    else if (body.classList.contains("drawer")) drawer(false);
    else if (event.target === query) query.blur();
    else focusMode(false);
  }
  if (event.target.matches("input,select")) return;
  if (event.key === "/" && position < 0) {
    event.preventDefault();
    search();
  }
  if (!current || body.classList.contains("drawer") || (sheet && page.scrollWidth > page.clientWidth)) return;
  if (event.key === "ArrowLeft") $("#prev").click();
  if (event.key === "ArrowRight") $("#next").click();
});

const planner = $("#planner");
const songQuery = $("#find-song");
const playlist = $("#playlist");
const matches = $("#matches");
const hymns = entries.filter(item => !item.reading);

function openLink() {
  planner.close();
  position = -1;
  songs = personalSongs;
  if (location.hash.startsWith("#praise=")) {
    const numbers = location.hash.slice("#praise=".length).split("-");
    if (numbers.every(n => /^[1-9]\d{0,2}$/.test(n) && Number(n) <= hymns.length)) {
      songs = numbers.map(n => entries[Number(n)-1]);
      playSong(0);
      return;
    }
    alert("찬양 순서 링크에 잘못된 장 번호가 있습니다. 링크를 다시 확인해 주세요.");
    history.replaceState(null, "", location.pathname);
  }
  const item = fromHash();
  if (item) openEntry(item, false);
  else showHome();
}

$("#share").onclick = async () => {
  const url = new URL(location.protocol === "file:" ? publishedSite : location.origin + location.pathname);
  url.hash = "praise=" + songs.map(item => item.number).join("-");
  const field = $("#share-url");
  field.value = url.href;
  $("#share-result").hidden = false;
  $("#share-result span").textContent = "공유 링크";
  try {
    await navigator.clipboard.writeText(url.href);
    $("#share-result span").textContent = "링크를 복사했습니다. 비밀번호는 별도로 알려 주세요.";
  } catch {
    $("#share-result span").textContent = "아래 링크를 복사해 공유하세요.";
    field.select();
  }
};
$("#share-url").onclick = event => event.target.select();

function updateNavigation() {
  const active = position >= 0;
  body.classList.toggle("worship", active);
  $("#service").hidden = !active;
  $("#prev").disabled = active ? position === 0 : current.number === 1;
  $("#next").disabled = active ? position === songs.length - 1 : current.number === entries.length;
  label($("#prev"), active ? "이전 곡" : "이전 장");
  label($("#next"), active ? "다음 곡" : "다음 장");
  if (active) {
    $("#progress").textContent = (position + 1) + " / " + songs.length;
    const next = songs[position + 1];
    $("#upcoming").textContent = next ? "다음 곡  ·  " + next.number + "장 " + next.title : "마지막 곡";
  }
}
function playSong(index) {
  if (!songs[index]) return;
  position = index;
  planner.close();
  openEntry(songs[index]);
}
function step(delta) {
  if (position >= 0) playSong(position + delta);
  else openEntry(entries[current.number - 1 + delta]);
}
function endService() {
  position = -1;
  if (songs !== personalSongs) {
    songs = personalSongs;
    history.replaceState(null, "", "#" + current.number);
  }
  updateNavigation();
  focusMode(false);
  reveal("center");
}

function renderMatches() {
  const term = normalize(songQuery.value);
  const found = term ? findEntries(hymns, term) : current && !current.reading ? [current] : [];
  $("#clear-song").hidden = !songQuery.value;
  matches.innerHTML = found.map(item => {
    const {number, title} = item;
    const snippet = searchDetail(item, term);
    return `<button data-number="${number}" aria-label="${number}장 찬양 순서에 추가">
      <span class="name">${term ? "" : "현재 곡 · "}${number}장 ${highlight(title, term)}${snippet}</span>
      <b><svg><use href="#plus"/></svg>추가</b></button>`;
  }).join("");
  if (!found.length) matches.textContent = term ? "검색 결과가 없습니다." : "찬미가 1~759장에서 곡을 찾아 추가하세요.";
  matches.scrollTop = 0;
}
function renderSongs() {
  $("#share-result").hidden = true;
  $("#share").disabled = !songs.length;
  $("#planner-title span").textContent = songs === personalSongs ? "경배와 찬양" : "공유받은 찬양 순서";
  $("#total").textContent = songs.length + "곡";
  $("#start").disabled = !songs.length;
  $("#start span").textContent = position < 0 ? "경배와 찬양 시작" : "처음부터 시작";
  playlist.innerHTML = songs.map(({number, title}, i) => `
    <li data-index="${i}">
      <button class="jump" aria-current="${i === position}" title="이 곡부터 시작">
        <b>${i + 1}</b><span>${number}장 ${escapeText(title)}</span>
      </button>
      <button class="up" aria-label="${i+1}번 곡 위로" ${i === 0 ? "disabled" : ""}><svg><use href="#arrow"/></svg></button>
      <button class="down" aria-label="${i+1}번 곡 아래로" ${i === songs.length-1 ? "disabled" : ""}><svg><use href="#arrow"/></svg></button>
      <button class="remove" aria-label="${i+1}번 곡 삭제"><svg><use href="#cross"/></svg></button>
    </li>`).join("");
  if (!songs.length) playlist.innerHTML = '<li class="hint">곡을 추가하면 담은 순서대로 찬양할 수 있어요.</li>';
}
function showPlanner() {
  songQuery.value = "";
  renderMatches();
  renderSongs();
  planner.showModal();
  if (!mobile.matches) songQuery.focus();
  playlist.querySelector('[aria-current="true"]')?.scrollIntoView({block:"nearest"});
}
$("#worship").onclick = $("#edit").onclick = showPlanner;
$("#dismiss").onclick = () => planner.close();
$("#exit").onclick = endService;
$("#start").onclick = () => playSong(0);
planner.onclose = () => {
  if (position < 0) return;
  if (!songs.length) endService();
  else if (songs[position] !== current) openEntry(songs[position]);
  else updateNavigation();
};
songQuery.oninput = renderMatches;
songQuery.onkeydown = event => {
  if (event.key === "Enter" && !event.isComposing) matches.querySelector("button")?.click();
};
$("#clear-song").onclick = () => {
  songQuery.value = "";
  renderMatches();
  songQuery.focus();
};
matches.onclick = event => {
  const button = event.target.closest("button");
  if (!button) return;
  songs.push(entries[Number(button.dataset.number)-1]);
  save();
  renderSongs();
  playlist.scrollTop = playlist.scrollHeight;
  songQuery.value = "";
  renderMatches();
  if (!mobile.matches) songQuery.focus();
};
playlist.onclick = event => {
  const button = event.target.closest("button");
  if (!button) return;
  const i = Number(button.closest("li").dataset.index);
  if (button.classList.contains("jump")) return playSong(i);
  let target = i;
  if (button.classList.contains("remove")) {
    songs.splice(i, 1);
    if (i < position || (i === position && i === songs.length && i > 0)) position--;
  } else {
    target += button.classList.contains("up") ? -1 : 1;
    [songs[i], songs[target]] = [songs[target], songs[i]];
    if (position === i) position = target;
    else if (position === target) position = i;
  }
  save();
  renderSongs();
  playlist.children[target]?.scrollIntoView({block:"nearest"});
};

setTheme(!!saved.dark);
openLink();
reveal("center");
