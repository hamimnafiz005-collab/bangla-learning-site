const toast = document.querySelector(".toast");
let toastTimer;

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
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

const savedProgress = JSON.parse(localStorage.getItem("shikhunProgress") || '{"xp":30,"completed":0}');
const xpLabel = document.querySelector(".lesson-meta .meta-item:last-child strong");
if (xpLabel) xpLabel.textContent = `+${savedProgress.xp}`;

const profileButton = document.querySelector(".profile-button");
const savedUser = localStorage.getItem("shikhunUser");

if (savedUser) {
  try {
    const user = JSON.parse(savedUser);
    const profileText = profileButton.querySelector("span:first-child");
    if (user.picture) {
      profileText.innerHTML = "";
      profileText.style.backgroundImage = `url("${user.picture}")`;
      profileText.style.backgroundSize = "cover";
      profileText.style.backgroundPosition = "center";
    } else {
      profileText.textContent = user.name.charAt(0);
    }
  } catch (error) {
    localStorage.removeItem("shikhunUser");
  }
}

profileButton.addEventListener("click", () => {
  window.location.href = "login.html";
});

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2200);
}

document.querySelector("#startLesson").addEventListener("click", () => {
  document.querySelector("#lessonTitle").textContent = "শব্দ ও ভাষা";
  document.querySelector("#lessonDialog").showModal();
});

document.querySelectorAll(".category-card").forEach((card) => {
  card.addEventListener("click", () => {
    document.querySelector("#lessonTitle").textContent = card.dataset.category;
    document.querySelector("#quizQuestion > span").textContent =
      card.dataset.category === "বর্ণমালা" ? "বাংলা বর্ণমালার প্রথম স্বরবর্ণ কোনটি?" :
      card.dataset.category === "শব্দ" ? "“পুষ্প” শব্দের অর্থ কী?" :
      card.dataset.category === "বাক্য" ? "কোনটি একটি পূর্ণ বাক্য?" :
      "কোনটি সম্ভাষণ হিসেবে ব্যবহার করা হয়?";
    const options = card.dataset.category === "বর্ণমালা" ? ["অ", "ক", "ম"] :
      card.dataset.category === "শব্দ" ? ["ফুল", "ফল", "পাখি"] :
      card.dataset.category === "বাক্য" ? ["আমি বিদ্যালয়ে যাই", "মনে", "লাল টেবিল"] :
      ["শুভ সকাল", "পাঠ্যবই", "কলম"];
    document.querySelector(".quiz-options").innerHTML = options.map((option) =>
      `<button type="button" data-answer="${option}">${option}</button>`
    ).join("");
    document.querySelector("#lessonDialog").showModal();
  });
});

document.querySelector(".text-button").addEventListener("click", () => {
  document.querySelector(".category-grid").scrollIntoView({ behavior: "smooth", block: "center" });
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
  if (!button) return;
  const correctAnswers = ["ফুল", "অ", "আমি বিদ্যালয়ে যাই", "শুভ সকাল"];
  const isCorrect = correctAnswers.includes(button.dataset.answer);
  document.querySelectorAll(".quiz-options button").forEach((option) => {
    option.disabled = true;
    if (correctAnswers.includes(option.dataset.answer)) option.classList.add("correct");
  });
  if (!isCorrect) button.classList.add("wrong");
  if (isCorrect) {
    savedProgress.xp += 10;
    savedProgress.completed += 1;
    localStorage.setItem("shikhunProgress", JSON.stringify(savedProgress));
    if (xpLabel) xpLabel.textContent = `+${savedProgress.xp}`;
  }
  showToast(isCorrect ? "সঠিক উত্তর! +১০ পয়েন্ট" : "আবার চেষ্টা করুন");
});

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

const bookGrid = document.querySelector("#bookGrid");

for (let grade = 1; grade <= 10; grade += 1) {
  const card = document.createElement("article");
  card.className = "book-card";
  card.dataset.class = String(grade);
  const buttonText = grade === 8 ? "অষ্টম শ্রেণির সব PDF" : "অফিসিয়াল PDF দেখুন";
  card.innerHTML = `
    <span class="book-badge">${grade}</span>
    <h3>${banglaNumbers[grade]} শ্রেণি</h3>
    <p>${subjects[grade - 1]}</p>
    <a class="book-open" href="${nctbCatalogUrl}" target="_blank" rel="noopener noreferrer" data-grade="${grade}">${buttonText}</a>
  `;
  bookGrid.appendChild(card);
}

document.querySelector("#classFilter").addEventListener("change", (event) => {
  const selected = event.target.value;
  document.querySelectorAll(".book-card").forEach((card) => {
    card.classList.toggle("hidden", selected !== "all" && card.dataset.class !== selected);
  });
});

bookGrid.addEventListener("click", (event) => {
  const link = event.target.closest(".book-open");
  if (link) showToast(`${banglaNumbers[Number(link.dataset.grade)]} শ্রেণির এনসিটিবি PDF তালিকা খুলবে`);
});
