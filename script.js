const toast = document.querySelector(".toast");
let toastTimer;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}

function readStorage(key, fallback, isValid) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    return isValid(value) ? value : fallback;
  } catch (error) {
    console.error(`Could not read saved ${key}`, error);
    showToast("সংরক্ষিত তথ্য পড়া যায়নি");
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.error(`Could not save ${key}`, error);
    showToast("তথ্য সংরক্ষণ করা যায়নি");
    return false;
  }
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.error("Service worker registration failed", error);
    });
  });
}

let deferredInstallPrompt;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  document.querySelector("#installApp").hidden = false;
});

document.querySelector("#installApp").addEventListener("click", async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  document.querySelector("#installApp").hidden = true;
});

const savedProgress = readStorage("shikhunProgress", { xp: 0, completed: 0 }, (value) =>
  value && Number.isFinite(value.xp) && value.xp >= 0 &&
  Number.isFinite(value.completed) && value.completed >= 0
);
savedProgress.byCategory = savedProgress.byCategory && typeof savedProgress.byCategory === "object"
  ? savedProgress.byCategory
  : {};
savedProgress.studyDates = Array.isArray(savedProgress.studyDates) ? savedProgress.studyDates : [];
savedProgress.completedCategories = Array.isArray(savedProgress.completedCategories)
  ? savedProgress.completedCategories
  : [];
const studentProfile = readStorage("shikhunProfile", { name: "", grade: "" }, (value) =>
  value && typeof value.name === "string" && typeof value.grade === "string"
);
const quizData = {
  "বর্ণমালা": {
    question: "বাংলা বর্ণমালার প্রথম স্বরবর্ণ কোনটি?",
    options: ["অ", "ক", "ম"],
    answer: "অ"
  },
  "শব্দ": {
    question: "“পুষ্প” শব্দের অর্থ কী?",
    options: ["ফুল", "ফল", "পাখি"],
    answer: "ফুল"
  },
  "বাক্য": {
    question: "কোনটি একটি পূর্ণ বাক্য?",
    options: ["আমি বিদ্যালয়ে যাই", "মনে", "লাল টেবিল"],
    answer: "আমি বিদ্যালয়ে যাই"
  },
  "কথোপকথন": {
    question: "কোনটি সম্ভাষণ হিসেবে ব্যবহার করা হয়?",
    options: ["শুভ সকাল", "পাঠ্যবই", "কলম"],
    answer: "শুভ সকাল"
  }
};
const tasks = readStorage("shikhunTasks", [], (value) =>
  Array.isArray(value) && value.every((task) =>
    task && typeof task.id === "string" && typeof task.title === "string" && typeof task.done === "boolean"
  )
);
const savedCategories = readStorage("shikhunSavedCategories", [], (value) =>
  Array.isArray(value) && value.every((category) => typeof category === "string")
);
const xpLabel = document.querySelector(".lesson-meta .meta-item:last-child strong");
const taskList = document.querySelector("#taskList");
const savedList = document.querySelector("#savedList");

function bengaliNumber(number) {
  return String(number).replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]);
}

function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function currentStreak() {
  const studyDays = new Set(savedProgress.studyDates);
  const cursor = new Date();
  if (!studyDays.has(dateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let count = 0;
  while (studyDays.has(dateKey(cursor))) {
    count += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

function renderStudyDays() {
  const container = document.querySelector(".streak-days");
  const weekdays = ["রবি", "সোম", "মঙ্গল", "বুধ", "বৃহঃ", "শুক্র", "শনি"];
  const today = new Date();
  const studyDays = new Set(savedProgress.studyDates);
  container.replaceChildren();

  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date(today);
    date.setDate(today.getDate() - offset);
    const key = dateKey(date);
    const day = document.createElement("div");
    day.className = `day${studyDays.has(key) ? " done" : ""}${offset === 0 ? " current" : ""}`;
    const dayNumber = document.createElement("span");
    dayNumber.textContent = studyDays.has(key) ? "✓" : bengaliNumber(date.getDate());
    const weekday = document.createElement("small");
    weekday.textContent = weekdays[date.getDay()];
    day.append(dayNumber, weekday);
    container.append(day);
  }
}

function renderReport() {
  const streak = currentStreak();
  document.querySelector("#reportCompleted").textContent = bengaliNumber(savedProgress.completed);
  document.querySelector("#reportXp").textContent = bengaliNumber(savedProgress.xp);
  document.querySelector("#reportStreak").textContent = `${bengaliNumber(streak)} দিন`;
  document.querySelector("#streakCount").textContent = `${bengaliNumber(streak)} দিন ধারাবাহিক!`;
  document.querySelector("#streakHint").textContent =
    savedProgress.studyDates.includes(dateKey(new Date())) ? "আজকের অনুশীলন সম্পন্ন" : "আজ একটু অনুশীলন করুন";

  const reportList = document.querySelector("#reportList");
  reportList.replaceChildren();
  Object.keys(quizData).forEach((category) => {
    const storedResult = savedProgress.byCategory[category];
    const result = storedResult &&
      Number.isFinite(storedResult.attempts) && Number.isFinite(storedResult.correct)
      ? storedResult
      : { attempts: 0, correct: 0 };
    const accuracy = result.attempts ? Math.round((result.correct / result.attempts) * 100) : 0;
    const row = document.createElement("div");
    row.className = "report-row";
    const heading = document.createElement("div");
    heading.className = "report-row-heading";
    const title = document.createElement("strong");
    title.textContent = category;
    const summary = document.createElement("span");
    summary.textContent = `${bengaliNumber(result.correct)} / ${bengaliNumber(result.attempts)} সঠিক`;
    const track = document.createElement("div");
    track.className = "report-track";
    track.setAttribute("role", "progressbar");
    track.setAttribute("aria-label", `${category} সঠিক উত্তরের হার`);
    track.setAttribute("aria-valuemin", "0");
    track.setAttribute("aria-valuemax", "100");
    track.setAttribute("aria-valuenow", String(accuracy));
    const bar = document.createElement("span");
    bar.style.width = `${accuracy}%`;
    track.append(bar);
    heading.append(title, summary);
    row.append(heading, track);
    reportList.append(row);
  });
  renderStudyDays();
}

function renderStudentProfile() {
  const profileLabel = document.querySelector("#profileLabel");
  const profileInitial = document.querySelector("#profileInitial");
  const name = studentProfile.name.trim();
  profileLabel.textContent = name || "শিক্ষার্থী";
  profileInitial.textContent = name ? name.charAt(0) : "শি";
  document.querySelector("#reportLearner").textContent =
    `${name || "শিক্ষার্থী"}${studentProfile.grade ? ` · ${bengaliNumber(studentProfile.grade)} শ্রেণি` : ""}`;
}

function renderProgress() {
  if (xpLabel) xpLabel.textContent = `+${bengaliNumber(savedProgress.xp)}`;
  document.querySelector(".lesson-count").textContent =
    `${bengaliNumber(savedProgress.completed)} বিভাগ সম্পন্ন`;
  document.querySelector(".lesson-progress span").style.width =
    `${Math.min(100, (savedProgress.completed / 4) * 100)}%`;
  renderReport();
}

function renderTasks() {
  taskList.replaceChildren();
  document.querySelector("#taskCount").textContent = `${bengaliNumber(tasks.length)} কাজ`;
  if (!tasks.length) {
    const empty = document.createElement("li");
    empty.className = "empty-list";
    empty.textContent = "এখনো কোনো কাজ যোগ করা হয়নি।";
    taskList.append(empty);
    return;
  }

  tasks.forEach((task) => {
    const row = document.createElement("li");
    row.className = `task-row${task.done ? " completed" : ""}`;
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(task.done);
    checkbox.dataset.taskId = task.id;
    const text = document.createElement("span");
    text.textContent = task.title;
    label.append(checkbox, text);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-item";
    remove.dataset.removeTask = task.id;
    remove.setAttribute("aria-label", `${task.title} মুছুন`);
    remove.textContent = "×";
    row.append(label, remove);
    taskList.append(row);
  });
}

function renderSavedCategories() {
  savedList.replaceChildren();
  if (!savedCategories.length) {
    const empty = document.createElement("li");
    empty.className = "empty-list";
    empty.textContent = "বিভাগের ♡ চাপলে এখানে সংরক্ষিত থাকবে।";
    savedList.append(empty);
  } else {
    savedCategories.forEach((category) => {
      const row = document.createElement("li");
      row.className = "saved-row";
      const title = document.createElement("span");
      title.textContent = category;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "remove-item";
      remove.dataset.removeCategory = category;
      remove.setAttribute("aria-label", `${category} সংরক্ষিত তালিকা থেকে সরান`);
      remove.textContent = "×";
      row.append(title, remove);
      savedList.append(row);
    });
  }

  document.querySelectorAll(".category-card").forEach((card) => {
    const button = card.querySelector(".save-category");
    const isSaved = savedCategories.includes(card.dataset.category);
    button.classList.toggle("saved", isSaved);
    button.textContent = isSaved ? "♥" : "♡";
    button.setAttribute("aria-pressed", String(isSaved));
  });
}

renderProgress();
renderTasks();
renderSavedCategories();
renderStudentProfile();

const profileButton = document.querySelector(".profile-button");
profileButton.addEventListener("click", () => {
  document.querySelector("#studentName").value = studentProfile.name;
  document.querySelector("#studentGrade").value = studentProfile.grade;
  document.querySelector("#profileDialog").showModal();
});

document.querySelector("#editProfile").addEventListener("click", () => profileButton.click());

document.querySelector("#profileForm").addEventListener("submit", (event) => {
  event.preventDefault();
  studentProfile.name = document.querySelector("#studentName").value.trim();
  studentProfile.grade = document.querySelector("#studentGrade").value;
  if (!writeStorage("shikhunProfile", studentProfile)) return;
  renderStudentProfile();
  document.querySelector("#profileDialog").close();
  showToast("প্রোফাইল সংরক্ষণ হয়েছে");
});

function openLesson(category) {
  const data = quizData[category] || quizData["শব্দ"];
  document.querySelector("#lessonTitle").textContent = category;
  document.querySelector("#quizQuestion > span").textContent = data.question;
  const options = document.querySelector(".quiz-options");
  options.replaceChildren();
  data.options.forEach((answer) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.answer = answer;
    button.textContent = answer;
    options.append(button);
  });
  document.querySelector("#lessonDialog").showModal();
}

document.querySelector("#startLesson").addEventListener("click", () => openLesson("শব্দ"));

document.querySelector(".category-grid").addEventListener("click", (event) => {
  const saveButton = event.target.closest(".save-category");
  if (saveButton) {
    const category = saveButton.closest(".category-card").dataset.category;
    const index = savedCategories.indexOf(category);
    if (index >= 0) savedCategories.splice(index, 1);
    else savedCategories.push(category);
    if (writeStorage("shikhunSavedCategories", savedCategories)) {
      renderSavedCategories();
      showToast(index >= 0 ? "সংরক্ষিত বিভাগ সরানো হয়েছে" : "বিভাগটি তালিকায় সংরক্ষিত হয়েছে");
    } else if (index >= 0) savedCategories.splice(index, 0, category);
    else savedCategories.pop();
    return;
  }

  const openButton = event.target.closest(".category-open");
  if (openButton) openLesson(openButton.dataset.category);
});

document.querySelector(".text-button").addEventListener("click", () => {
  document.querySelector("#books").scrollIntoView({ behavior: "smooth", block: "start" });
});

document.querySelector(".icon-button").addEventListener("click", () => {
  document.querySelector("#notificationDialog").showModal();
});

document.querySelectorAll(".nav-links a").forEach((link) => {
  link.addEventListener("click", () => {
    document.querySelectorAll(".nav-links a").forEach((item) => item.classList.remove("active"));
    link.classList.add("active");
  });
});

document.querySelector("#quizQuestion").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-answer]");
  if (!button || button.disabled) return;
  const category = document.querySelector("#lessonTitle").textContent;
  const correctAnswer = (quizData[category] || quizData["শব্দ"]).answer;
  const isCorrect = button.dataset.answer === correctAnswer;
  document.querySelectorAll(".quiz-options button").forEach((option) => {
    option.disabled = true;
    if (option.dataset.answer === correctAnswer) option.classList.add("correct");
  });
  if (!isCorrect) button.classList.add("wrong");
  const progressBeforeAnswer = JSON.parse(JSON.stringify(savedProgress));
  const categoryResult = savedProgress.byCategory[category];
  if (!categoryResult || !Number.isFinite(categoryResult.attempts) || !Number.isFinite(categoryResult.correct)) {
    savedProgress.byCategory[category] = { attempts: 0, correct: 0 };
  }
  savedProgress.byCategory[category].attempts += 1;
  if (isCorrect) savedProgress.byCategory[category].correct += 1;
  const today = dateKey(new Date());
  if (!savedProgress.studyDates.includes(today)) savedProgress.studyDates.push(today);

  let firstCompletion = false;
  if (isCorrect) {
    firstCompletion = !savedProgress.completedCategories.includes(category);
    if (firstCompletion) {
      savedProgress.completedCategories.push(category);
      savedProgress.completed += 1;
      savedProgress.xp += 10;
    }
  }

  if (writeStorage("shikhunProgress", savedProgress)) {
    renderProgress();
  } else {
    Object.assign(savedProgress, progressBeforeAnswer);
  }
  showToast(!isCorrect
    ? "উত্তরটি ঠিক হয়নি—সঠিক উত্তরটি দেখুন"
    : firstCompletion ? "সঠিক উত্তর! +১০ পয়েন্ট" : "সঠিক উত্তর! বিভাগটি আগেই সম্পন্ন হয়েছে");
});

document.querySelector("#taskForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.querySelector("#taskInput");
  const title = input.value.trim();
  if (!title) return;
  const task = { id: crypto.randomUUID(), title, done: false };
  tasks.unshift(task);
  if (writeStorage("shikhunTasks", tasks)) {
    input.value = "";
    renderTasks();
    showToast("শেখার কাজ তালিকায় যোগ হয়েছে");
  } else tasks.shift();
});

taskList.addEventListener("change", (event) => {
  const checkbox = event.target.closest("input[data-task-id]");
  if (!checkbox) return;
  const task = tasks.find((item) => item.id === checkbox.dataset.taskId);
  if (!task) return;
  const previous = task.done;
  task.done = checkbox.checked;
  if (writeStorage("shikhunTasks", tasks)) renderTasks();
  else {
    task.done = previous;
    renderTasks();
  }
});

taskList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-remove-task]");
  if (!button) return;
  const index = tasks.findIndex((task) => task.id === button.dataset.removeTask);
  if (index === -1) return;
  const [removed] = tasks.splice(index, 1);
  if (writeStorage("shikhunTasks", tasks)) renderTasks();
  else tasks.splice(index, 0, removed);
});

savedList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-remove-category]");
  if (!button) return;
  const index = savedCategories.indexOf(button.dataset.removeCategory);
  if (index < 0) return;
  const [removed] = savedCategories.splice(index, 1);
  if (writeStorage("shikhunSavedCategories", savedCategories)) renderSavedCategories();
  else savedCategories.splice(index, 0, removed);
});

document.querySelector("#clearData").addEventListener("click", () => {
  if (!window.confirm("আপনার শেখার কাজ, সংরক্ষিত বিভাগ ও অগ্রগতি মুছে ফেলবেন?")) return;
  ["shikhunTasks", "shikhunSavedCategories", "shikhunProgress", "shikhunProfile"]
    .forEach((key) => localStorage.removeItem(key));
  tasks.splice(0, tasks.length);
  savedCategories.splice(0, savedCategories.length);
  savedProgress.xp = 0;
  savedProgress.completed = 0;
  savedProgress.byCategory = {};
  savedProgress.studyDates = [];
  savedProgress.completedCategories = [];
  studentProfile.name = "";
  studentProfile.grade = "";
  renderProgress();
  renderTasks();
  renderSavedCategories();
  renderStudentProfile();
  showToast("সংরক্ষিত শেখার তথ্য মুছে ফেলা হয়েছে");
});

const bookGrid = document.querySelector("#bookGrid");
const banglaNumbers = ["", "১ম", "২য়", "৩য়", "৪র্থ", "৫ম", "৬ষ্ঠ", "৭ম", "৮ম", "৯ম", "১০ম"];
const subjects = [
  "বাংলা সহপাঠ ও ব্যাকরণ",
  "বাংলা পাঠ ও ব্যাকরণ",
  "বাংলা বই ও ভাষা",
  "বাংলা পাঠ ও রচনা",
  "বাংলা সাহিত্য ও ব্যাকরণ",
  "বাংলা ভাষা ও সাহিত্য",
  "বাংলা প্রথম পত্র",
  "সকল পাঠ্যপুস্তক ও PDF",
  "বাংলা ও ভাষাবিজ্ঞান",
  "বাংলা প্রথম ও দ্বিতীয় পত্র"
];
const nctbCatalogUrl = "https://nctb.gov.bd/site/view/ebooks/";

for (let grade = 1; grade <= 10; grade += 1) {
  const card = document.createElement("article");
  card.className = "book-card";
  card.dataset.class = String(grade);
  const title = document.createElement("h3");
  title.textContent = `${banglaNumbers[grade]} শ্রেণি`;
  const badge = document.createElement("span");
  badge.className = "book-badge";
  badge.textContent = String(grade);
  const description = document.createElement("p");
  description.textContent = subjects[grade - 1];
  const link = document.createElement("a");
  link.className = "book-open";
  link.href = nctbCatalogUrl;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = grade === 8 ? "অষ্টম শ্রেণির সব PDF" : "অফিসিয়াল PDF দেখুন";
  card.append(badge, title, description, link);
  bookGrid.append(card);
}

document.querySelector("#classFilter").addEventListener("change", (event) => {
  const selected = event.target.value;
  document.querySelectorAll(".book-card").forEach((card) => {
    card.classList.toggle("hidden", selected !== "all" && card.dataset.class !== selected);
  });
});

const aiStatus = document.querySelector("#aiStatus");
const chatForm = document.querySelector("#chatForm");
const chatInput = document.querySelector("#chatInput");
const chatSend = document.querySelector("#chatSend");
const chatMessages = document.querySelector("#chatMessages");
const aiEndpoint = typeof window.SHIKHUN_AI_ENDPOINT === "string" ? window.SHIKHUN_AI_ENDPOINT.trim() : "";
const chatHistory = [];

if (aiEndpoint) {
  aiStatus.textContent = "API ঠিকানা সেট";
  aiStatus.classList.add("connected");
} else {
  aiStatus.textContent = "সংযোগের অপেক্ষায়";
}

function appendMessage(role, text) {
  const message = document.createElement("p");
  message.className = `chat-message ${role === "user" ? "user-message" : "assistant-message"}`;
  message.textContent = text;
  chatMessages.append(message);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

chatForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const question = chatInput.value.trim();
  if (!question) return;
  appendMessage("user", question);
  chatInput.value = "";

  if (!aiEndpoint) {
    appendMessage("assistant", "AI সেবা এখনো সার্ভারের সঙ্গে যুক্ত নয়। নিরাপদ backend endpoint সেট করলে আমি আপনার প্রশ্নের উত্তর দিতে পারব। API key সরাসরি ওয়েবসাইটে দেবেন না।");
    return;
  }

  let endpoint;
  try {
    endpoint = new URL(aiEndpoint, window.location.origin);
  } catch (error) {
    console.error("Invalid AI endpoint configured", error);
    appendMessage("assistant", "AI সংযোগের ঠিকানা সঠিক নয়। পরিচালকের সঙ্গে যোগাযোগ করুন।");
    return;
  }
  if (endpoint.protocol !== "https:" &&
      !(endpoint.origin === window.location.origin && window.location.hostname === "localhost")) {
    appendMessage("assistant", "AI endpoint অবশ্যই HTTPS হতে হবে।");
    return;
  }

  chatHistory.push({ role: "user", content: question });
  if (chatHistory.length > 12) chatHistory.splice(0, chatHistory.length - 12);
  chatSend.disabled = true;
  chatSend.textContent = "অপেক্ষা...";
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: chatHistory })
    });
    if (!response.ok) throw new Error(`AI service returned HTTP ${response.status}`);
    const result = await response.json();
    if (!result || typeof result.reply !== "string" || !result.reply.trim()) {
      throw new Error("AI response did not contain a reply");
    }
    chatHistory.push({ role: "assistant", content: result.reply });
    appendMessage("assistant", result.reply);
  } catch (error) {
    console.error("AI request failed", error);
    appendMessage("assistant", "AI-তে সংযোগ করা যায়নি। কিছুক্ষণ পরে আবার চেষ্টা করুন।");
  } finally {
    chatSend.disabled = false;
    chatSend.textContent = "পাঠান";
  }
});
