(() => {
  const dataEl = document.getElementById("tenant-data");
  if (!dataEl) return;

  let tracks = [];
  try {
    tracks = JSON.parse(dataEl.textContent || "{}").tracks || [];
  } catch (error) {
    console.warn("Failed to parse tenant data:", error);
  }

  const clockEl = document.getElementById("clock");
  const fmt = new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

  function renderClock() {
    if (!clockEl) return;
    const parts = fmt.formatToParts(new Date());
    const get = (type) => parts.find((part) => part.type === type)?.value || "";
    clockEl.innerHTML =
      `${get("hour")}<span class="animate-[blink_1s_step-end_infinite]">:</span>` +
      `${get("minute")}<span class="ml-1.5 text-white/70">${get("dayPeriod")}</span>`;
  }

  renderClock();
  setInterval(renderClock, 1000);

  const fsBtn = document.getElementById("fullscreen-btn");
  const fsEnter = document.getElementById("fs-enter-icon");
  const fsExit = document.getElementById("fs-exit-icon");
  const fsLabel = document.getElementById("fs-label");

  if (fsBtn) {
    fsBtn.addEventListener("click", () => {
      if (document.fullscreenElement) {
        void document.exitFullscreen();
      } else {
        void document.documentElement.requestFullscreen().catch((err) => {
          console.warn("fullscreen request failed:", err);
        });
      }
    });
  }

  document.addEventListener("fullscreenchange", () => {
    const active = !!document.fullscreenElement;
    if (fsEnter && fsExit) {
      fsEnter.classList.toggle("hidden", active);
      fsExit.classList.toggle("hidden", !active);
    }
    if (fsLabel) fsLabel.textContent = active ? "Exit" : "Fullscreen";
  });

  let index = Math.floor(Math.random() * tracks.length);
  let shuffle = false;
  let player = null;
  let playing = false;

  const disc = document.getElementById("disc");
  const cover = document.getElementById("cover");
  const coverFallback = document.getElementById("cover-fallback");
  const titleEl = document.getElementById("track-title");
  const artistEl = document.getElementById("track-artist");
  const onlineCountEl = document.getElementById("online-count-number");
  const playBtn = document.getElementById("play-btn");
  const playIcon = document.getElementById("play-icon");
  const pauseIcon = document.getElementById("pause-icon");
  const seekBar = document.getElementById("seek-bar");
  const seekFill = document.getElementById("seek-fill");
  const seekKnob = document.getElementById("seek-knob");
  const timeEl = document.getElementById("time");

  const tenantDataElement = document.getElementById("tenant-data");
  let tenantKey = "9xm";
  if (tenantDataElement) {
    try {
      const parsed = JSON.parse(tenantDataElement.textContent || "{}");
      tenantKey = parsed.tenantKey || tenantKey;
    } catch (error) {
      console.warn("Unable to parse tenant data for online count", error);
    }
  }

  function updateOnlineCount(value) {
    if (!onlineCountEl) return;
    onlineCountEl.textContent = String(value);
  }

  function makeVisitorId() {
    const existing = localStorage.getItem("visitor-id");
    if (existing) return existing;
    const id = typeof crypto?.randomUUID === "function"
      ? crypto.randomUUID()
      : `visitor-${Math.random().toString(36).slice(2)}-${Date.now()}`;
    localStorage.setItem("visitor-id", id);
    return id;
  }

  const visitorId = makeVisitorId();
  const onlineEndpointBase = `/api/online?tenant=${encodeURIComponent(tenantKey)}&id=${encodeURIComponent(visitorId)}`;

  async function refreshOnlineCount() {
    try {
      const response = await fetch(`${onlineEndpointBase}&ping=1`, { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json();
      updateOnlineCount(data?.count ?? 0);
    } catch (error) {
      console.warn("Online count request failed", error);
    }
  }

  refreshOnlineCount();
  setInterval(refreshOnlineCount, 6000);

  function setPlaying(next) {
    playing = next;
    if (disc) disc.style.animationPlayState = next ? "running" : "paused";
    if (playIcon) playIcon.classList.toggle("hidden", next);
    if (pauseIcon) pauseIcon.classList.toggle("hidden", !next);
    if (playBtn) {
      playBtn.setAttribute("aria-label", next ? "Pause" : "Play");
      playBtn.setAttribute("aria-pressed", String(next));
    }
  }

  function showTrack(i) {
    const t = tracks[i];
    if (!t) return;
    if (titleEl) titleEl.textContent = t.title;
    if (artistEl) artistEl.textContent = t.artist;
    if (cover && coverFallback) {
      if (t.cover) {
        cover.src = t.cover;
        cover.alt = `Cover art for ${t.title}`;
        cover.classList.remove("hidden");
        coverFallback.classList.add("hidden");
        coverFallback.classList.remove("grid");
      } else {
        cover.removeAttribute("src");
        cover.alt = "";
        cover.classList.add("hidden");
        coverFallback.classList.remove("hidden");
        coverFallback.classList.add("grid");
      }
    }
  }

  function goTo(i) {
    index = (i + tracks.length) % tracks.length;
    showTrack(index);
    if (player?.loadVideoById) {
      player.loadVideoById(tracks[index].youtubeId);
    }
  }

  function stepIndex(delta) {
    if (shuffle && tracks.length > 1) {
      let r = index;
      while (r === index) r = Math.floor(Math.random() * tracks.length);
      return r;
    }
    return (index + delta + tracks.length) % tracks.length;
  }

  function fmtTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
    return `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, "0")}`;
  }

  function updateSeekMeter(current, duration) {
    const pct = duration > 0 ? (current / duration) * 100 : 0;
    if (seekFill) seekFill.style.width = `${pct}%`;
    if (seekKnob) seekKnob.style.left = `${pct}%`;
    if (seekBar) seekBar.setAttribute("aria-valuenow", String(Math.round(pct)));
    if (seekBar) seekBar.setAttribute("aria-valuetext", `${fmtTime(current)} of ${fmtTime(duration)}`);
    if (timeEl) timeEl.textContent = `${fmtTime(current)} / ${fmtTime(duration)}`;
  }

  if (tracks.length > 0) {
    showTrack(index);
  }

  const shuffleBtn = document.getElementById("shuffle-btn");
  if (shuffleBtn) {
    shuffleBtn.addEventListener("click", () => {
      shuffle = !shuffle;
      shuffleBtn.setAttribute("aria-pressed", String(shuffle));
      shuffleBtn.classList.toggle("bg-white/15", shuffle);
      shuffleBtn.classList.toggle("text-white", shuffle);
      shuffleBtn.classList.toggle("text-white/80", !shuffle);
    });
  }

  function loadYouTubeApi() {
    const w = window;
    if (w.YT?.Player) return Promise.resolve(w.YT);
    return new Promise((resolve, reject) => {
      const prev = w.onYouTubeIframeAPIReady;
      w.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve(w.YT);
      };
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => reject(new Error("YouTube iframe API failed to load"));
      document.head.appendChild(script);
    });
  }

  if (tracks.length > 0) {
    loadYouTubeApi().then((api) => {
      player = new api.Player("yt-mount", {
        host: "https://www.youtube-nocookie.com",
        videoId: tracks[index].youtubeId,
        playerVars: {
          controls: 0,
          disablekb: 1,
          playsinline: 1,
          rel: 0,
          modestbranding: 1,
          iv_load_policy: 3,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            if (playBtn) playBtn.disabled = false;
          },
          onStateChange: (e) => {
            const S = window.YT.PlayerState;
            if (e.data === S.PLAYING) setPlaying(true);
            else if (e.data === S.PAUSED) setPlaying(false);
            else if (e.data === S.ENDED) goTo(stepIndex(1));
          },
        },
      });
    }).catch((error) => {
      console.warn("YouTube API failed to load:", error);
    });
  }

  if (playBtn) {
    playBtn.addEventListener("click", () => {
      if (playing) player?.pauseVideo();
      else player?.playVideo();
    });
  }

  const prevBtn = document.getElementById("prev-btn");
  const nextBtn = document.getElementById("next-btn");
  if (prevBtn) prevBtn.addEventListener("click", () => goTo(stepIndex(-1)));
  if (nextBtn) nextBtn.addEventListener("click", () => goTo(stepIndex(1)));

  document.addEventListener("keydown", (event) => {
    const target = event.target;
    if (!target || !(target instanceof HTMLElement)) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable) return;

    if (event.key === " ") {
      event.preventDefault();
      if (playing) player?.pauseVideo();
      else player?.playVideo();
    } else if (event.key.toLowerCase() === "s") {
      if (shuffleBtn) shuffleBtn.click();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      goTo(stepIndex(1));
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      goTo(stepIndex(-1));
    }
  });

  function seekToFraction(fraction) {
    if (!player) return;
    const duration = player.getDuration();
    if (!duration) return;
    player.seekTo(duration * Math.min(1, Math.max(0, fraction)), true);
  }

  if (seekBar) {
    seekBar.addEventListener("click", (event) => {
      if (!player) return;
      const rect = seekBar.getBoundingClientRect();
      const fraction = (event.clientX - rect.left) / rect.width;
      seekToFraction(fraction);
    });

    seekBar.addEventListener("keydown", (event) => {
      if (!player) return;
      const duration = player.getDuration();
      if (!duration) return;
      const current = player.getCurrentTime() || 0;
      let next = current;
      if (event.key === "ArrowRight" || event.key === "ArrowUp") {
        event.preventDefault();
        next = Math.min(duration, current + Math.max(5, duration * 0.05));
      } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
        event.preventDefault();
        next = Math.max(0, current - Math.max(5, duration * 0.05));
      } else if (event.key === "Home") {
        event.preventDefault();
        next = 0;
      } else if (event.key === "End") {
        event.preventDefault();
        next = duration;
      }
      if (next !== current) {
        player.seekTo(next, true);
      }
    });
  }

  setInterval(() => {
    if (!player || typeof player.getCurrentTime !== "function") return;
    const current = player.getCurrentTime() || 0;
    const duration = player.getDuration() || 0;
    updateSeekMeter(current, duration);
  }, 400);
})();
