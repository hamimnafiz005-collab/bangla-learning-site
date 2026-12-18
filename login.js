const toast = document.querySelector(".toast");
let toastTimer;

document.querySelectorAll(".social-login").forEach((button) => {
  button.addEventListener("click", () => {
    const provider = button.dataset.provider;
    toast.textContent = `${provider} লগইন এখনো সংযুক্ত নয়`;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
  });
});
