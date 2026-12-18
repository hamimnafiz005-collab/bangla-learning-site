const toast = document.querySelector(".toast");

document.querySelectorAll(".social-login").forEach((button) => {
  button.addEventListener("click", () => {
    const provider = button.dataset.provider;
    localStorage.setItem("shikhunUser", JSON.stringify({
      name: provider === "Google" ? "গুগল ব্যবহারকারী" : "ফেসবুক ব্যবহারকারী",
      provider
    }));
    toast.textContent = `${provider} দিয়ে লগইন করা হয়েছে`;
    toast.classList.add("show");
    setTimeout(() => {
      window.location.href = "index.html";
    }, 650);
  });
});
