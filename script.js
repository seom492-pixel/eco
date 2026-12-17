const MODEL_URL = "https://teachablemachine.withgoogle.com/models/tgNcY2ie7/";
const POINT_PER_RECYCLE = 10;
const LEVEL_THRESHOLDS = [0, 50, 100, 200, 300];

const CARBON_ESTIMATES = {
  PLASTIC: 0.08,
  PAPER: 0.05,
  CAN: 0.12,
  GLASS: 0.06,
  OTHER: 0.02
};

const recyclingGuides = {
  PLASTIC: {
    name: "플라스틱",
    guide: "1. 용기 안의 내용물을 비워주세요.\n2. 물로 깨끗하게 헹궈주세요.\n3. 라벨과 뚜껑 등 분리 가능한 부분을 제거해 주세요.\n4. 투명 페트병은 지역별 별도 배출 기준을 확인해 주세요.",
    checklist: ["내용물을 비웠나요?", "용기를 깨끗하게 헹궜나요?", "라벨 등 다른 재질을 분리했나요?"]
  },
  PAPER: {
    name: "종이",
    guide: "1. 종이에 붙어 있는 테이프와 이물질을 제거해 주세요.\n2. 물에 젖지 않도록 해주세요.\n3. 종이상자는 펼쳐서 부피를 줄여주세요.\n4. 종이팩은 일반 종이와 구분해 배출해 주세요.",
    checklist: ["종이에 붙은 테이프와 이물질을 제거했나요?", "종이가 젖거나 오염되지 않았나요?", "상자를 펼쳐서 정리했나요?"]
  },
  CAN: {
    name: "캔",
    guide: "1. 캔 안의 내용물을 비워주세요.\n2. 가능한 경우 물로 헹궈주세요.\n3. 부피를 줄일 수 있다면 압착해 주세요.\n4. 다른 재질이 붙어 있다면 분리해 주세요.",
    checklist: ["캔 안의 내용물을 비웠나요?", "캔을 깨끗하게 헹궜나요?", "가능한 경우 부피를 줄였나요?"]
  },
  GLASS: {
    name: "유리",
    guide: "1. 병 안의 내용물을 비워주세요.\n2. 가능한 경우 물로 헹궈주세요.\n3. 병뚜껑 등 다른 재질을 분리해 주세요.\n4. 깨진 유리는 일반 유리병과 배출 방법이 다를 수 있으니 지역별 기준을 확인해 주세요.",
    checklist: ["병 안의 내용물을 비웠나요?", "병을 깨끗하게 헹궜나요?", "뚜껑 등 다른 재질을 분리했나요?"]
  },
  OTHER: {
    name: "기타",
    guide: "AI가 일반적인 재활용 분류로 구분하기 어려운 물품입니다.\n1. 제품의 재질과 구성품을 확인해 주세요.\n2. 여러 재질이 섞여 있다면 분리 가능한 부분을 분리해 주세요.\n3. 정확한 배출 방법은 거주 지역의 분리배출 안내를 확인해 주세요.",
    checklist: ["제품의 재질을 확인했나요?", "분리할 수 있는 다른 재질을 분리했나요?", "지역별 배출 방법을 확인했나요?"]
  }
};

let model = null;
let currentCategory = null;
let currentFileKey = "";
let currentAwarded = false;

let calendarCursor = new Date();
calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth(), 1);

function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch (error) {
    console.warn("저장된 데이터를 읽지 못했습니다:", key, error);
    return fallback;
  }
}

let ecoScore = Number(readStorage("ecoScore", 0)) || 0;
let ecoHistory = readStorage("ecoHistory", []);
let awardedFiles = readStorage("awardedFiles", []);
let completedDays = readStorage("completedDays", {});

function saveAll() {
  localStorage.setItem("ecoScore", JSON.stringify(ecoScore));
  localStorage.setItem("ecoHistory", JSON.stringify(ecoHistory));
  localStorage.setItem("awardedFiles", JSON.stringify(awardedFiles));
  localStorage.setItem("completedDays", JSON.stringify(completedDays));
}

function getLevel(score = ecoScore) {
  if (score >= 300) return 5;
  if (score >= 200) return 4;
  if (score >= 100) return 3;
  if (score >= 50) return 2;
  return 1;
}

function getLevelName(level) {
  return ["", "새싹", "어린 잎", "작은 화분", "푸른 나무", "꽃이 핀 나무"][level];
}

function getNextThreshold(level) {
  return LEVEL_THRESHOLDS[level] ?? null;
}

function getTotalCarbon() {
  return ecoHistory.reduce((sum, item) => sum + (Number(item.carbon) || 0), 0);
}

function getDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDate(date = new Date()) {
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, "0")}.${String(date.getDate()).padStart(2, "0")}`;
}

function updateDashboard() {
  const level = getLevel();
  const totalCount = ecoHistory.length;
  const carbon = getTotalCarbon();

  document.getElementById("ecoScore").textContent = `${ecoScore} P`;
  document.getElementById("ecoLevel").textContent = `LEVEL ${level}`;
  document.getElementById("headerLevel").textContent = `LV. ${level}`;
  document.getElementById("homeCount").textContent = `${totalCount}회`;
  document.getElementById("homeScore").textContent = `${ecoScore} P`;
  document.getElementById("homeCarbon").textContent = `${carbon.toFixed(2)} kg`;
  document.getElementById("totalCount").textContent = `${totalCount}회`;
  document.getElementById("totalCarbon").textContent = `${carbon.toFixed(2)} kg`;
  document.getElementById("profileLevel").textContent = `LEVEL ${level} · ${getLevelName(level)} 단계`;

  const nextThreshold = getNextThreshold(level);
  const currentFloor = LEVEL_THRESHOLDS[level - 1];
  const progress = nextThreshold === null ? 100 : ((ecoScore - currentFloor) / (nextThreshold - currentFloor)) * 100;
  const remaining = nextThreshold === null ? 0 : nextThreshold - ecoScore;

  document.getElementById("nextLevel").textContent = nextThreshold === null ? "최고 레벨에 도달했어요!" : `다음 레벨까지 ${remaining}P`;
  document.getElementById("levelProgressBar").style.width = `${Math.max(0, Math.min(progress, 100))}%`;
  document.getElementById("levelProgressText").textContent = nextThreshold === null ? "MAX LEVEL" : `${ecoScore - currentFloor} / ${nextThreshold - currentFloor} P`;

  updateHome();
  updateMypage();
  updatePlant();
  renderHistory();
  renderCalendar();
}

function updateHome() {
  const level = getLevel();
  const next = getNextThreshold(level);
  const floor = LEVEL_THRESHOLDS[level - 1];
  const progress = next === null ? 100 : ((ecoScore - floor) / (next - floor)) * 100;
  const todayCount = completedDays[getDateKey()]?.count || 0;

  document.getElementById("homePlant").textContent = ["🌱", "🌿", "🪴", "🌳", "🌸"][level - 1];
  document.getElementById("homeLevel").textContent = `LV.${level} ${getLevelName(level)}`;
  document.getElementById("homeNext").textContent = next === null ? "최고 단계 달성!" : `다음 성장까지 ${next - ecoScore}P`;
  document.getElementById("homeProgressBar").style.width = `${Math.max(0, Math.min(progress, 100))}%`;

  if (todayCount > 0) {
    document.getElementById("todayTitle").textContent = `오늘 ${todayCount}번 실천했어요!`;
    document.getElementById("todayText").textContent = "좋아요. 하나 더 분리배출해 볼까요?";
  }
}

let showAllHistory = false;

// 오늘(또는 어제)부터 거꾸로 이어진 실천 일수
function getStreak() {
  const day = new Date();
  if (!completedDays[getDateKey(day)]) day.setDate(day.getDate() - 1);
  let streak = 0;
  while (completedDays[getDateKey(day)]) {
    streak++;
    day.setDate(day.getDate() - 1);
  }
  return streak;
}

function updateMypage() {
  const level = getLevel();
  const streak = getStreak();
  document.getElementById("nickname").textContent = readStorage("nickname", "초록 지킴이");
  document.getElementById("profileAvatar").textContent = ["🌱", "🌿", "🪴", "🌳", "🌸"][level - 1];
  document.getElementById("streakText").textContent = streak ? `🔥 ${streak}일 연속 실천 중` : "오늘 실천하면 연속 기록이 시작돼요.";

  // 최근 7일 막대그래프
  const days = [...Array(7)].map((_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - i));
    return { label: "일월화수목금토"[date.getDay()], count: completedDays[getDateKey(date)]?.count || 0 };
  });
  const max = Math.max(1, ...days.map(d => d.count));
  document.getElementById("weekChart").innerHTML = days.map(d =>
    `<div><b>${d.count}</b><i style="height:${(d.count / max) * 70 + 4}px"></i><small>${d.label}</small></div>`
  ).join("");

  // 재질별 횟수
  const counts = Object.keys(recyclingGuides).map(key => ({
    name: recyclingGuides[key].name,
    count: ecoHistory.filter(item => item.category === key).length
  }));
  const total = Math.max(1, ecoHistory.length);
  document.getElementById("materialStats").innerHTML = counts.map(m =>
    `<div class="material-row"><span>${m.name}</span><div class="progress-track"><span style="width:${(m.count / total) * 100}%"></span></div><b>${m.count}회</b></div>`
  ).join("");

  // 배지
  const kinds = counts.filter(m => m.count > 0).length;
  const badges = [
    { icon: "🌱", name: "첫걸음", goal: "첫 분리배출", done: ecoHistory.length >= 1 },
    { icon: "♻️", name: "꾸준이", goal: "10회 실천", done: ecoHistory.length >= 10 },
    { icon: "🔥", name: "3일 연속", goal: "3일 연속 실천", done: streak >= 3 },
    { icon: "🎨", name: "만능 분류", goal: "5가지 재질", done: kinds >= 5 },
    { icon: "🌳", name: "숲지기", goal: "200P 달성", done: ecoScore >= 200 },
    { icon: "🌸", name: "활짝", goal: "300P 달성", done: ecoScore >= 300 }
  ];
  document.getElementById("badgeCount").textContent = `${badges.filter(x => x.done).length} / ${badges.length}`;
  document.getElementById("badgeList").innerHTML = badges.map(x =>
    `<div class="badge ${x.done ? "earned" : ""}"><span>${x.icon}</span><b>${x.name}</b><small>${x.done ? "획득!" : x.goal}</small></div>`
  ).join("");
}

document.getElementById("moreHistory").addEventListener("click", () => {
  showAllHistory = !showAllHistory;
  renderHistory();
});

document.getElementById("editName").addEventListener("click", () => {
  const input = prompt("사용할 이름을 입력해 주세요. (최대 12자)", readStorage("nickname", "초록 지킴이"));
  const name = input?.trim().slice(0, 12);
  if (!name) return;
  localStorage.setItem("nickname", JSON.stringify(name));
  updateMypage();
});

function updatePlant() {
  const level = getLevel();
  const plants = [
    { emoji: "🌱", title: "작은 새싹", desc: "첫 번째 실천이 작은 생명을 깨웠어요.", label: "SEED" },
    { emoji: "🌿", title: "어린 잎", desc: "꾸준한 실천으로 새 잎이 자라났어요.", label: "SPROUT" },
    { emoji: "🪴", title: "작은 화분", desc: "당신의 습관이 단단한 뿌리가 되었어요.", label: "GROWING" },
    { emoji: "🌳", title: "푸른 나무", desc: "작은 행동이 풍성한 초록으로 자랐어요.", label: "TREE" },
    { emoji: "🌸", title: "꽃이 핀 나무", desc: "멋져요! 당신의 실천이 아름다운 결실을 맺었어요.", label: "BLOOM" }
  ];

  const plant = plants[level - 1];
  document.getElementById("bigPlant").textContent = plant.emoji;
  document.getElementById("plantName").textContent = plant.title;
  document.getElementById("plantDescription").textContent = plant.desc;
  document.getElementById("plantLevelLabel").textContent = `LEVEL ${level} · ${plant.label}`;

  const next = getNextThreshold(level);
  const floor = LEVEL_THRESHOLDS[level - 1];
  const progress = next === null ? 100 : ((ecoScore - floor) / (next - floor)) * 100;

  document.getElementById("plantProgressBar").style.width = `${Math.max(0, Math.min(progress, 100))}%`;
  document.getElementById("plantProgressText").textContent = next === null ? "최고 단계에 도달했어요!" : `다음 성장까지 ${next - ecoScore}P`;
}

function renderHistory() {
  const list = document.getElementById("ecoHistory");
  list.innerHTML = "";
  document.getElementById("moreHistory").hidden = true;

  if (!ecoHistory.length) {
    const li = document.createElement("li");
    li.textContent = "아직 기록이 없습니다. 첫 번째 분리배출을 시작해 보세요!";
    list.appendChild(li);
    return;
  }

  const more = document.getElementById("moreHistory");
  more.hidden = ecoHistory.length <= 5;
  more.textContent = showAllHistory ? "접기" : `전체 보기 (${ecoHistory.length}개)`;

  ecoHistory.slice(0, showAllHistory ? ecoHistory.length : 5).forEach(item => {
    const li = document.createElement("li");
    li.textContent = `${item.date}  ·  ${item.name} 분리배출 완료  ·  +${POINT_PER_RECYCLE}P`;
    list.appendChild(li);
  });
}

function renderCalendar() {
  const year = calendarCursor.getFullYear();
  const month = calendarCursor.getMonth();
  document.getElementById("calendarMonth").textContent = `${year}년 ${month + 1}월`;

  const firstDay = new Date(year, month, 1).getDay();
  const lastDate = new Date(year, month + 1, 0).getDate();
  const todayKey = getDateKey();
  const today = new Date();
  const grid = document.getElementById("calendarGrid");

  grid.innerHTML = "";

  for (let i = 0; i < firstDay; i++) {
    const blank = document.createElement("div");
    grid.appendChild(blank);
  }

  let activeDays = 0;
  let monthPoints = 0;

  for (let day = 1; day <= lastDate; day++) {
    const date = new Date(year, month, day);
    const key = getDateKey(date);
    const isDone = Boolean(completedDays[key]);

    if (isDone) {
      activeDays++;
      monthPoints += completedDays[key].points || POINT_PER_RECYCLE;
    }

    const button = document.createElement("div");
    button.className = "calendar-day";
    button.textContent = day;

    if (key === todayKey) button.classList.add("today");

    if (isDone) {
      button.classList.add("done");
      const mark = document.createElement("span");
      mark.className = "day-mark";
      mark.textContent = "●";
      button.appendChild(mark);
      button.title = "분리배출 실천 완료";
    } else if (date < new Date(today.getFullYear(), today.getMonth(), today.getDate())) {
      button.classList.add("missed");
      const mark = document.createElement("span");
      mark.className = "day-mark";
      mark.textContent = "○";
      button.appendChild(mark);
      button.title = "아직 실천 기록이 없는 날";
    }

    grid.appendChild(button);
  }

  document.getElementById("monthCount").textContent = `${activeDays}일`;
  document.getElementById("monthPoints").textContent = `${monthPoints} P`;
}

document.getElementById("prevMonth").addEventListener("click", () => {
  calendarCursor.setMonth(calendarCursor.getMonth() - 1);
  renderCalendar();
});

document.getElementById("nextMonth").addEventListener("click", () => {
  const next = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + 1, 1);
  const now = new Date();

  if (next <= new Date(now.getFullYear(), now.getMonth(), 1)) {
    calendarCursor = next;
    renderCalendar();
  }
});

// 페이지 전환
function showPage(pageName) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.toggle("active", page.dataset.page === pageName);
  });

  document.querySelectorAll(".nav-link").forEach(link => {
    link.classList.toggle("active", link.dataset.page === pageName);
  });

  if (pageName === "calendar") renderCalendar();

  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll(".nav-link, .logo, .footer-logo, .page-link:not([href='#recycle'])").forEach(link => {
  link.addEventListener("click", event => {
    const target = link.getAttribute("href");

    if (target && target.startsWith("#")) {
      const pageName = target.slice(1);

      if (["home", "calendar", "plant", "mypage"].includes(pageName)) {
        event.preventDefault();
        history.replaceState(null, "", `#${pageName}`);
        showPage(pageName);
      }
    }
  });
});

// 분리배출 시작 버튼들
document.querySelectorAll('a[href="#recycle"]').forEach(button => {
  button.addEventListener("click", event => {
    event.preventDefault();
    showPage("home");
    document.getElementById("recycle").scrollIntoView({ behavior: "smooth" });
  });
});

function getCategory(className) {
  const label = String(className).trim().toUpperCase();

  if (label.includes("PLASTIC") || label.includes("플라스틱") || label.includes("페트")) return "PLASTIC";
  if (label.includes("PAPER") || label.includes("종이")) return "PAPER";
  if (label.includes("CAN") || label.includes("캔")) return "CAN";
  if (label.includes("GLASS") || label.includes("유리")) return "GLASS";
  if (label.includes("OTHER") || label.includes("기타")) return "OTHER";

  return null;
}

// 사진 업로드
const imageInput = document.getElementById("imageInput");
const previewImage = document.getElementById("previewImage");
const analyzeBtn = document.getElementById("analyzeBtn");

imageInput.addEventListener("change", event => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  if (!file.type || !file.type.startsWith("image/")) {
    alert("이미지 파일을 선택해 주세요.");
    imageInput.value = "";
    return;
  }

  if (previewImage.dataset.objectUrl) {
    URL.revokeObjectURL(previewImage.dataset.objectUrl);
  }

  analyzeBtn.disabled = true;
  previewImage.style.display = "none";
  document.getElementById("loadingMessage").textContent = "사진을 불러오는 중이에요...";
  document.getElementById("resultSection").style.display = "none";

  const imageUrl = URL.createObjectURL(file);
  previewImage.dataset.objectUrl = imageUrl;
  currentFileKey = `${file.name}_${file.size}_${file.lastModified}`;
  currentAwarded = awardedFiles.includes(currentFileKey);
  currentCategory = null;

  previewImage.onload = () => {
    previewImage.style.display = "block";
    analyzeBtn.disabled = false;
    document.getElementById("loadingMessage").textContent = "사진이 준비되었어요. AI 분석을 시작해 주세요.";
    document.getElementById("completeMessage").textContent = "";
  };

  previewImage.onerror = () => {
    previewImage.style.display = "none";
    analyzeBtn.disabled = true;
    document.getElementById("loadingMessage").textContent = "사진을 불러오지 못했어요. 다른 이미지 파일을 선택해 주세요.";
    URL.revokeObjectURL(imageUrl);
    delete previewImage.dataset.objectUrl;
    currentFileKey = "";
  };

  previewImage.src = imageUrl;
});

// AI 모델 불러오기
async function loadAIModel() {
  if (model) return;

  document.getElementById("loadingMessage").textContent = "AI 모델을 불러오는 중이에요...";

  const modelURL = MODEL_URL + "model.json";
  const metadataURL = MODEL_URL + "metadata.json";

  model = await tmImage.load(modelURL, metadataURL);
}

// AI 분석 버튼
analyzeBtn.addEventListener("click", async () => {
  if (!previewImage.src || !currentFileKey) {
    alert("먼저 사진을 업로드해 주세요.");
    return;
  }

  try {
    analyzeBtn.disabled = true;
    document.getElementById("loadingMessage").textContent = "AI가 사진을 분석하고 있어요...";

    await loadAIModel();

    const predictions = await model.predict(previewImage);
    predictions.sort((a, b) => b.probability - a.probability);

    showResult(predictions[0].className, predictions[0].probability);

    document.getElementById("loadingMessage").textContent = "분석이 완료되었어요.";
    document.getElementById("resultSection").scrollIntoView({ behavior: "smooth", block: "start" });

  } catch (error) {
    console.error(error);
    document.getElementById("loadingMessage").textContent = "AI 분석 중 오류가 발생했어요.";
    alert("AI 모델을 불러오지 못했습니다. 모델 주소와 인터넷 연결, 모델 공개 설정을 확인해 주세요.");
  } finally {
    analyzeBtn.disabled = false;
  }
});

function showResult(className, probability) {
  const resultSection = document.getElementById("resultSection");
  const guide = recyclingGuides[getCategory(className)];
  const checklist = document.getElementById("checklist");
  const completeBtn = document.getElementById("completeBtn");

  resultSection.style.display = "block";
  checklist.innerHTML = "";
  completeBtn.disabled = true;
  document.getElementById("completeMessage").textContent = "";

  if (probability < 0.5 || !guide) {
    currentCategory = null;
    document.getElementById("resultName").textContent = "분류하기 어려워요";
    document.getElementById("resultConfidence").textContent = `AI 예측: ${className} (${(probability * 100).toFixed(1)}%)`;
    document.getElementById("resultGuide").textContent = "사진을 더 밝고 선명하게 촬영한 후 다시 분석해 주세요. 모델의 클래스 이름이 플라스틱, 종이, 유리, 캔, 기타 중 하나로 설정되어 있는지도 확인해 주세요.";
    document.getElementById("checklistSection").style.display = "none";
    return;
  }

  currentCategory = getCategory(className);
  document.getElementById("resultName").textContent = guide.name;
  document.getElementById("resultConfidence").textContent = `AI 분석 정확도: ${(probability * 100).toFixed(1)}%`;
  document.getElementById("resultGuide").textContent = guide.guide;
  document.getElementById("checklistSection").style.display = "block";

  guide.checklist.forEach((item, index) => {
    const row = document.createElement("div");
    row.className = "check-item";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.id = `check-${index}`;

    const label = document.createElement("label");
    label.htmlFor = checkbox.id;
    label.textContent = item;

    row.append(checkbox, label);
    checklist.appendChild(row);

    checkbox.addEventListener("change", updateChecklistState);
  });

  if (currentAwarded) {
    document.getElementById("completeMessage").textContent = "이 사진은 이미 포인트를 적립했어요. 다른 사진으로 실천을 이어가 보세요.";
  }

  updateChecklistState();
}

function updateChecklistState() {
  const checkboxes = [...document.querySelectorAll("#checklist input[type='checkbox']")];
  const checkedCount = checkboxes.filter(item => item.checked).length;
  const allChecked = checkboxes.length > 0 && checkedCount === checkboxes.length;

  document.getElementById("checkProgress").textContent = `${checkedCount} / ${checkboxes.length}`;
  document.getElementById("completeBtn").disabled = !allChecked || currentAwarded;
}

// 분리배출 완료 및 포인트 적립
document.getElementById("completeBtn").addEventListener("click", () => {
  if (currentAwarded || !currentFileKey || !currentCategory) return;

  const checkboxes = [...document.querySelectorAll("#checklist input[type='checkbox']")];

  if (!checkboxes.length || !checkboxes.every(item => item.checked)) {
    alert("체크리스트를 모두 확인해 주세요.");
    return;
  }

  const name = recyclingGuides[currentCategory].name;
  const carbon = CARBON_ESTIMATES[currentCategory] || 0;
  const todayKey = getDateKey();
  const date = formatDate();

  ecoScore += POINT_PER_RECYCLE;
  currentAwarded = true;
  awardedFiles.push(currentFileKey);

  ecoHistory.unshift({
    name,
    date,
    dateKey: todayKey,
    carbon,
    category: currentCategory
  });

  completedDays[todayKey] = completedDays[todayKey] || { points: 0, count: 0 };
  completedDays[todayKey].points += POINT_PER_RECYCLE;
  completedDays[todayKey].count += 1;

  saveAll();
  updateDashboard();

  document.getElementById("completeBtn").disabled = true;
  document.getElementById("completeMessage").textContent =
    `🎉 분리배출 완료! +${POINT_PER_RECYCLE}P가 적립되었어요. 추정 탄소 절감량은 ${carbon.toFixed(2)}kg이에요.`;
});

// 첫 화면 초기화
const initialPage = location.hash.replace("#", "");

if (["home", "calendar", "plant", "mypage"].includes(initialPage)) {
  showPage(initialPage);
}

updateDashboard();