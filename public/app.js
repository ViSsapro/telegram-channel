
const loginPanel = document.getElementById("loginPanel");
const dashboard = document.getElementById("dashboard");
const loginForm = document.getElementById("loginForm");
const videoForm = document.getElementById("videoForm");
const loginMessage = document.getElementById("loginMessage");
const message = document.getElementById("message");
const thumbnailInput = document.getElementById("thumbnail");
const preview = document.getElementById("preview");

let token = sessionStorage.getItem("adminToken") || "";

async function api(url, options = {}) {
  const headers = new Headers(options.headers || {});
  if (token) headers.set("Authorization", "Bearer " + token);

  const response = await fetch(url, { ...options, headers });
  const data = await response.json().catch(() => ({}));

  if (response.status === 401) {
    logout(false);
    throw new Error("Session expired. Please login again.");
  }

  if (!response.ok) {
    throw new Error(data.message || "Request failed.");
  }

  return data;
}

function showDashboard() {
  loginPanel.style.display = "none";
  dashboard.style.display = "block";
  loadVideos();
}

function logout(sendRequest = true) {
  const oldToken = token;

  token = "";
  sessionStorage.removeItem("adminToken");

  dashboard.style.display = "none";
  loginPanel.style.display = "block";

  if (sendRequest && oldToken) {
    fetch("/api/admin/logout", {
      method: "POST",
      headers: { Authorization: "Bearer " + oldToken }
    }).catch(() => {});
  }
}

loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  loginMessage.textContent = "Checking login...";

  try {
    const response = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        password: document.getElementById("password").value
      })
    });

    const data = await response.json();

    if (!response.ok) throw new Error(data.message || "Login failed.");

    token = data.token;
    sessionStorage.setItem("adminToken", token);
    loginForm.reset();
    loginMessage.textContent = "";
    showDashboard();

  } catch (error) {
    loginMessage.textContent = error.message;
  }
});

document.getElementById("logoutButton").addEventListener("click", () => {
  logout(true);
});

thumbnailInput.addEventListener("change", () => {
  const file = thumbnailInput.files[0];

  if (!file) {
    preview.removeAttribute("src");
    preview.style.display = "none";
    return;
  }

  const allowed = ["image/jpeg", "image/png", "image/webp"];

  if (!allowed.includes(file.type) || file.size > 5 * 1024 * 1024) {
    alert("Choose a JPG, PNG or WEBP image smaller than 5 MB.");
    thumbnailInput.value = "";
    preview.removeAttribute("src");
    preview.style.display = "none";
    return;
  }

  if (preview.dataset.objectUrl) {
    URL.revokeObjectURL(preview.dataset.objectUrl);
  }

  const objectUrl = URL.createObjectURL(file);
  preview.dataset.objectUrl = objectUrl;
  preview.src = objectUrl;
  preview.style.display = "block";
});

videoForm.addEventListener("submit", async event => {
  event.preventDefault();

  const button = document.getElementById("addButton");
  const formData = new FormData();

  formData.append("title", document.getElementById("title").value);
  formData.append("description", document.getElementById("description").value);
  formData.append("fileId", document.getElementById("fileId").value);

  if (thumbnailInput.files[0]) {
    formData.append("thumbnail", thumbnailInput.files[0]);
  }

  button.disabled = true;
  button.textContent = "SAVING...";
  message.textContent = "";

  try {
    const result = await api("/api/admin/videos", {
      method: "POST",
      body: formData
    });

    message.textContent = result.message;
    videoForm.reset();
    preview.removeAttribute("src");
    preview.style.display = "none";
    await loadVideos();

  } catch (error) {
    message.textContent = error.message;
  } finally {
    button.disabled = false;
    button.textContent = "SAVE VIDEO";
  }
});

async function publishVideo(id, button) {
  if (!confirm("Publish this video to your Telegram channel?")) return;

  button.disabled = true;
  button.textContent = "PUBLISHING...";

  try {
    const result = await api(`/api/admin/videos/${encodeURIComponent(id)}/publish`, {
      method: "POST"
    });

    alert(result.message);
    await loadVideos();

  } catch (error) {
    alert(error.message);
    button.disabled = false;
    button.textContent = "PUBLISH TO TELEGRAM";
  }
}

async function loadVideos() {
  const list = document.getElementById("videoList");
  list.textContent = "Loading videos...";

  try {
    const videos = await api("/api/admin/videos");

    document.getElementById("videoCount").textContent = videos.length;
    list.replaceChildren();

    if (!videos.length) {
      list.textContent = "No videos added yet.";
      return;
    }

    videos.forEach(video => {
      const card = document.createElement("article");
      card.className = "video-card";

      if (video.thumbnail) {
        const image = document.createElement("img");
        image.src = video.thumbnail;
        image.alt = video.title;
        card.appendChild(image);
      }

      const info = document.createElement("div");
      info.className = "video-info";

      const title = document.createElement("h3");
      title.textContent = video.title;

      const description = document.createElement("p");
      description.textContent = video.description;

      const status = document.createElement("p");
      status.className = "status";
      status.textContent = video.published
        ? "✓ Published to Telegram"
        : "● Not published yet";

      info.append(title, description, status);

      if (!video.published) {
        const button = document.createElement("button");
        button.className = "primary";
        button.textContent = "PUBLISH TO TELEGRAM";
        button.addEventListener("click", () => publishVideo(video.id, button));
        info.appendChild(button);
      }

      card.appendChild(info);
      list.appendChild(card);
    });

  } catch (error) {
    list.textContent = error.message;
  }
}

if (token) {
  showDashboard();
} else {
  loginPanel.style.display = "block";
}
