const toast = document.querySelector(".toast");
const requestForm = document.querySelector("#requestOtpForm");
const verifyForm = document.querySelector("#verifyOtpForm");
const phoneInput = document.querySelector("#phoneNumber");
const serviceMessage = document.querySelector("#serviceMessage");
let currentPhone = "";
let otpEnabled = false;
let toastTimer;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
}

function setBusy(form, busy, label) {
  form.querySelectorAll("button").forEach((button) => {
    button.disabled = busy;
  });
  if (label) {
    const submit = form.querySelector("[type='submit']");
    if (busy) {
      submit.dataset.originalLabel = submit.textContent;
      submit.textContent = label;
    } else if (submit.dataset.originalLabel) {
      submit.textContent = submit.dataset.originalLabel;
      delete submit.dataset.originalLabel;
    }
  }
}

function setOtpAvailability(available) {
  otpEnabled = available;
  requestForm.querySelectorAll("input, button").forEach((control) => {
    control.disabled = !available;
  });
  if (!available) {
    serviceMessage.textContent = "SMS OTP backend এখনো চালু নয়। পরিচালকের কাছে জানাতে পারেন।";
    serviceMessage.classList.add("service-unavailable");
  } else {
    serviceMessage.textContent = "আপনার বাংলাদেশি মোবাইল নম্বরে SMS OTP পাঠিয়ে নিরাপদে লগইন করুন।";
    serviceMessage.classList.remove("service-unavailable");
  }
}

async function postJson(path, payload) {
  const response = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.detail || "অনুরোধ সম্পন্ন হয়নি। পরে আবার চেষ্টা করুন।");
  }
  return result;
}

async function requestOtp() {
  if (!otpEnabled) return;
  currentPhone = phoneInput.value.trim();
  const button = document.querySelector("#requestOtpButton");
  button.disabled = true;
  button.textContent = "পাঠানো হচ্ছে...";
  try {
    await postJson("/api/auth/otp/request", { phone: currentPhone });
    document.querySelector("#otpDestination").textContent = currentPhone;
    requestForm.hidden = true;
    verifyForm.hidden = false;
    document.querySelector("#otpCode").focus();
    showToast("OTP পাঠানো হয়েছে; ৫ মিনিটের মধ্যে দিন");
  } catch (error) {
    showToast(error.message);
  } finally {
    button.disabled = false;
    button.textContent = "SMS OTP পাঠান";
  }
}

requestForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!phoneInput.reportValidity()) return;
  requestOtp();
});

document.querySelector("#resendOtp").addEventListener("click", requestOtp);
document.querySelector("#changePhone").addEventListener("click", () => {
  verifyForm.hidden = true;
  requestForm.hidden = false;
  document.querySelector("#otpCode").value = "";
  phoneInput.focus();
});

verifyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const codeInput = document.querySelector("#otpCode");
  if (!codeInput.reportValidity()) return;
  setBusy(verifyForm, true, "যাচাই হচ্ছে...");
  try {
    await postJson("/api/auth/otp/verify", {
      phone: currentPhone,
      code: codeInput.value.trim()
    });
    showToast("OTP যাচাই হয়েছে; লগইন সম্পন্ন");
    window.location.href = "index.html";
  } catch (error) {
    showToast(error.message);
  } finally {
    setBusy(verifyForm, false);
  }
});

document.querySelector("#logoutButton").addEventListener("click", async () => {
  try {
    await postJson("/api/auth/logout", {});
    window.location.reload();
  } catch (error) {
    showToast(error.message);
  }
});

async function initializeLogin() {
  try {
    const response = await fetch("/health", { credentials: "same-origin" });
    if (!response.ok) throw new Error(`Backend health returned HTTP ${response.status}`);
    const health = await response.json();
    const sessionResponse = await fetch("/api/auth/me", { credentials: "same-origin" });
    if (!sessionResponse.ok) throw new Error(`Session check returned HTTP ${sessionResponse.status}`);
    const session = await sessionResponse.json();
    if (session.authenticated) {
      requestForm.hidden = true;
      verifyForm.hidden = true;
      document.querySelector("#loggedInState").hidden = false;
      document.querySelector("#loggedInPhone").textContent = session.phone;
      serviceMessage.textContent = "আপনার ফোন নম্বর যাচাই করা হয়েছে।";
      serviceMessage.classList.remove("service-unavailable");
      return;
    }
    setOtpAvailability(Boolean(health.otp_configured));
  } catch (error) {
    console.error("Could not check OTP backend availability", error);
    setOtpAvailability(false);
  }
}

initializeLogin();
