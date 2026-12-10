
async function loadPublicVideo() {
  const params = new URLSearchParams(window.location.search);
  const videoId = params.get("video");

  const error = document.getElementById("error");

  if (!videoId) {
    error.textContent = "No video was selected.";
    document.getElementById("title").textContent = "Video unavailable";
    return;
  }

  try {
    const response = await fetch(
      "/api/public/videos/" + encodeURIComponent(videoId)
    );

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || "Video not found.");
    }

    document.title = data.video.title + " | VALA RAJADAHANA";
    document.getElementById("title").textContent = data.video.title;
    document.getElementById("description").textContent =
      data.video.description;

    if (data.video.thumbnail) {
      const image = document.getElementById("thumbnail");
      image.src = data.video.thumbnail;
      image.hidden = false;
    }

  } catch (err) {
    document.getElementById("title").textContent = "Video unavailable";
    error.textContent = err.message;
  }
}

loadPublicVideo();
