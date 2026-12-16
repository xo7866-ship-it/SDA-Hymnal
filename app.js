"use strict";
const $ = selector => document.querySelector(selector);
const body = document.body;
const list = $("#list");
const query = $("#query");
const page = $("#page");
const mobile = matchMedia("(max-width: 820px)");
const firstReading = 760;
const normalize = text => text.normalize().toLowerCase().replace(/\s/g, "");
const entries = hymnal.map(([title, lines], index) => ({
  number: index + 1, title, lines, key: normalize(title),
  text: lines.join(" ").replace(/\n/g, " "), reading: index + 1 >= firstReading
}));
for (const item of entries) item.lyrics = normalize(item.text);

function fromHash() {
  return entries[Number(location.hash.slice(1)) - 1];
}
let current = fromHash() || entries[14];
let filter = "all", collection = "", sheet = false, zoom = 100;
let saved = {};
try { saved = JSON.parse(localStorage.getItem("hymnal-v1")) || {}; } catch {}
const pins = new Set(saved.pins);
const songs = (saved.songs || []).map(n => entries[n-1]);
let position = -1;
let recent = saved.recent || [];
let size = saved.size || (mobile.matches ? 21 : 24);

function save() {
  try {
    localStorage.setItem("hymnal-v1", JSON.stringify({
      pins: [...pins], songs: songs.map(item => item.number),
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
function findEntries(items, term) {
  if (!term) return items;
  const chapter = term.match(chapterPattern);
  if (chapter) return items.filter(item => item.number === Number(chapter[1]));
  const rank = item => item.key === term ? 0 : item.key.includes(term) ? 1 : 2;
  return items.filter(item => item.key.includes(term) || item.lyrics.includes(term))
    .sort((a,b) => rank(a) - rank(b));
}

function renderList() {
  const term = normalize(query.value);
  for (const match of page.querySelectorAll("mark")) match.replaceWith(match.textContent);
  const chapter = chapterPattern.test(term);
  let results = collection === "history" ? recent.map(n => entries[n-1]) : entries;
  if (collection === "saved") results = results.filter(item => pins.has(item.number));
  if (filter !== "all") results = results.filter(item => item.reading === (filter === "reading"));
  if (collection !== "history" && $("select").value === "title") {
    results = [...results].sort((a,b) => a.title.localeCompare(b.title, "ko"));
  }
  results = findEntries(results, term);

  $("#clear").hidden = !query.value;
  $("kbd").hidden = !!query.value;
  $("#reset").hidden = !collection;
  $("#order").hidden = collection === "history";
  pressed($("#history"), collection === "history");
  pressed($("#saved"), collection === "saved");
  for (const button of $("#filters").children) pressed(button, filter === button.dataset.filter);
  const name = collection === "history" ? "최근 본 항목" : collection === "saved" ? "북마크" : term ? "검색 결과" : "총";
  $("#count").innerHTML = name + " <b>" + results.length + "</b>개";
  list.innerHTML = results.map(({number, title, key, text}) => {
    const snippet = term && !chapter && !key.includes(term) ? "<small>" + highlight(text, term, true) + "</small>" : "";
    const pinned = pins.has(number);
    return '<div class="item' + (number === current.number ? " current" : "") + '" data-number="' + number + '">' +
      '<button class="open" aria-current="' + (number === current.number) + '"><span class="num">' + number + '장</span>' +
      '<span class="name">' + highlight(title, term) + snippet + '</span></button>' +
      '<button class="pin" aria-pressed="' + pinned + '" aria-label="' + number + '장 북마크">' +
      '<svg><use href="#bookmark"/></svg></button></div>';
  }).join("");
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
  markButton();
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

function drawer(open) {
  body.classList.toggle("drawer", open && mobile.matches);
  $("main").inert = $("header").inert = open && mobile.matches;
  if (!open) query.blur();
}
function search() {
  focusMode(false);
  drawer(true);
  query.focus();
  query.select();
}
$("#browse").onclick = search;
$("#close").onclick = $("#backdrop").onclick = () => drawer(false);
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
function openEntry(item, push = true) {
  if (!item) return;
  current = item;
  if (push && fromHash() !== item) history.pushState(null, "", "#" + item.number);
  recent = [item.number, ...recent.filter(n => n !== item.number)].slice(0, 30);
  save();
  drawer(false);
  if (collection === "history") renderList();
  else {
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
    if (row.querySelector("small")) sheet = false;
    openEntry(entries[n-1]);
  }
};
window.onhashchange = () => {
  position = -1;
  planner.close();
  openEntry(fromHash() || entries[14], false);
};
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
  if (event.key === "Escape") {
    if (position >= 0 && !body.classList.contains("focused")) endService();
    else if (body.classList.contains("drawer")) drawer(false);
    else if (event.target === query) query.blur();
    else focusMode(false);
  }
  if (event.target.matches("input,select")) return;
  if (event.key === "/" && position < 0) {
    event.preventDefault();
    search();
  }
  if (body.classList.contains("drawer") || (sheet && page.scrollWidth > page.clientWidth)) return;
  if (event.key === "ArrowLeft") $("#prev").click();
  if (event.key === "ArrowRight") $("#next").click();
});

const planner = $("#planner");
const songQuery = $("#find-song");
const playlist = $("#playlist");
const matches = $("#matches");
const hymns = entries.filter(item => !item.reading);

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
  updateNavigation();
  focusMode(false);
  reveal("center");
}

function renderMatches() {
  const term = normalize(songQuery.value);
  const found = term ? findEntries(hymns, term) : current.reading ? [] : [current];
  $("#clear-song").hidden = !songQuery.value;
  matches.innerHTML = found.map(({number, title, key, text}) => {
    const snippet = term && !chapterPattern.test(term) && !key.includes(term) ?
      "<small>" + highlight(text, term, true) + "</small>" : "";
    return `<button data-number="${number}" aria-label="${number}장 찬양 순서에 추가">
      <span class="name">${term ? "" : "현재 곡 · "}${number}장 ${highlight(title, term)}${snippet}</span>
      <b><svg><use href="#plus"/></svg>추가</b></button>`;
  }).join("");
  if (!found.length) matches.textContent = term ? "검색 결과가 없습니다." : "찬미가 1~759장에서 곡을 찾아 추가하세요.";
  matches.scrollTop = 0;
}
function renderSongs() {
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
renderList();
openEntry(current, false);
reveal("center");
