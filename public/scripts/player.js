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
  let userWantsPause = false;

  // Silent audio loop to keep browser audio thread active in background/lockscreen
  const silentAudio = document.createElement("audio");
  silentAudio.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";
  silentAudio.loop = true;
  silentAudio.setAttribute("playsinline", "true");
  silentAudio.style.display = "none";
  document.body.appendChild(silentAudio);

  // Web Audio Context Keep-Alive to maintain Chrome audio thread priority
  let audioCtx = null;
  function initAudioContext() {
    try {
      if (!audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
          audioCtx = new AudioContextClass();
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          gain.gain.value = 0.001; // virtually silent
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start();
        }
      }
      if (audioCtx && audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
    } catch (e) {}
  }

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

  function updateMediaSession(t) {
    if ("mediaSession" in navigator && t) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.title,
        artist: t.artist,
        album: "9XM Radio",
        artwork: t.cover ? [{ src: t.cover, sizes: "512x512", type: "image/png" }] : [],
      });
      try {
        navigator.mediaSession.setActionHandler("play", () => {
          userWantsPause = false;
          player?.playVideo();
          silentAudio.play().catch(() => {});
        });
        navigator.mediaSession.setActionHandler("pause", () => {
          userWantsPause = true;
          player?.pauseVideo();
          silentAudio.pause();
        });
        navigator.mediaSession.setActionHandler("previoustrack", () => goTo(stepIndex(-1)));
        navigator.mediaSession.setActionHandler("nexttrack", () => goTo(stepIndex(1)));
      } catch (e) {}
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
    updateMediaSession(t);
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
          enablejsapi: 1,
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
            if (e.data === S.PLAYING) {
              userWantsPause = false;
              setPlaying(true);
              silentAudio.play().catch(() => {});
              if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "playing";
            } else if (e.data === S.PAUSED) {
              if (!userWantsPause && (document.hidden || document.visibilityState === "hidden")) {
                // Background auto-pause prevention: keep playing if user didn't manually pause
                setTimeout(() => {
                  player?.playVideo();
                  silentAudio.play().catch(() => {});
                }, 100);
              } else {
                setPlaying(false);
                silentAudio.pause();
                if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "paused";
              }
            } else if (e.data === S.ENDED) {
              goTo(stepIndex(1));
            }
          },
        },
      });
    }).catch((error) => {
      console.warn("YouTube API failed to load:", error);
    });
  }

  if (playBtn) {
    playBtn.addEventListener("click", () => {
      initAudioContext();
      if (playing) {
        userWantsPause = true;
        player?.pauseVideo();
        silentAudio.pause();
      } else {
        userWantsPause = false;
        player?.playVideo();
        silentAudio.play().catch(() => {});
      }
    });
  }

  // Continuous background audio keep-alive: Resumes playback immediately if browser or OS pauses while in background
  setInterval(() => {
    if (playing && !userWantsPause && player && typeof player.getPlayerState === "function") {
      try {
        const state = player.getPlayerState();
        if (state === window.YT?.PlayerState?.PAUSED || state === window.YT?.PlayerState?.BUFFERING) {
          player.playVideo();
          silentAudio.play().catch(() => {});
          if (audioCtx && audioCtx.state === "suspended") {
            audioCtx.resume().catch(() => {});
          }
        }
      } catch (err) {}
    }
  }, 300);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (playing && !userWantsPause && player?.playVideo) {
        player.playVideo();
        silentAudio.play().catch(() => {});
      }
    } else {
      if (playing && player?.getPlayerState && !userWantsPause) {
        const state = player.getPlayerState();
        if (state !== window.YT?.PlayerState?.PLAYING) {
          player.playVideo();
          silentAudio.play().catch(() => {});
        }
      }
    }
  });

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

  // --- Live Ephemeral Chat Implementation ---
  const chatToggleBtn = document.getElementById("chat-toggle-btn");
  const chatCloseBtn = document.getElementById("chat-close-btn");
  const chatModal = document.getElementById("chat-modal");
  const chatUnreadBadge = document.getElementById("chat-unread-badge");
  const chatMessagesEl = document.getElementById("chat-messages");
  const chatEmptyState = document.getElementById("chat-empty-state");
  const chatForm = document.getElementById("chat-form");
  const chatInput = document.getElementById("chat-input");
  const chatSendBtn = document.getElementById("chat-send-btn");
  const chatNicknameInput = document.getElementById("chat-nickname-input");

  let isChatOpen = false;

  // Nickname handling
  const defaultNickname = `Listener #${visitorId.slice(-4)}`;
  let currentNickname = localStorage.getItem("listener-nickname") || defaultNickname;
  if (chatNicknameInput) {
    chatNicknameInput.value = currentNickname;
    chatNicknameInput.addEventListener("change", () => {
      const val = chatNicknameInput.value.trim();
      currentNickname = val ? val.slice(0, 16) : defaultNickname;
      chatNicknameInput.value = currentNickname;
      localStorage.setItem("listener-nickname", currentNickname);
    });
  }

  // Active messages tracking map: msgId -> { el, timestamp }
  const activeMessageMap = new Map();

  function toggleChatModal(show) {
    isChatOpen = typeof show === "boolean" ? show : !isChatOpen;
    if (chatModal) {
      chatModal.classList.toggle("hidden", !isChatOpen);
    }
    if (isChatOpen) {
      if (chatUnreadBadge) chatUnreadBadge.classList.add("hidden");
      if (chatInput) chatInput.focus();
    }
  }

  if (chatToggleBtn) {
    chatToggleBtn.addEventListener("click", () => toggleChatModal());
  }
  if (chatCloseBtn) {
    chatCloseBtn.addEventListener("click", () => toggleChatModal(false));
  }

  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text || "";
    return div.innerHTML;
  }

  function renderMessageItem(msg) {
    if (activeMessageMap.has(msg.id)) return;

    if (chatEmptyState) {
      chatEmptyState.classList.add("hidden");
    }

    const isSelf = msg.senderId === visitorId;
    const item = document.createElement("div");
    item.id = `chat-msg-${msg.id}`;
    item.className = `relative overflow-hidden rounded-2xl p-3 transition-all duration-300 border shadow-lg ${
      isSelf
        ? "bg-gradient-to-br from-amber-500/20 via-amber-600/15 to-orange-600/10 border-amber-400/35 text-right rounded-tr-xs shadow-[0_4px_16px_rgba(245,158,11,0.12)]"
        : "bg-white/10 backdrop-blur-md border-white/15 text-left rounded-tl-xs"
    }`;

    item.innerHTML = `
      <div class="flex items-center justify-between gap-2 text-[10px] text-white/70 mb-1">
        <span class="font-bold tracking-wide ${isSelf ? "text-amber-300" : "text-amber-400"}">${escapeHtml(msg.senderName)}</span>
        <span class="text-[9px] font-mono text-amber-300/90 bg-amber-400/10 px-1.5 py-0.5 rounded-md border border-amber-400/20 self-destruct-timer">10.0s</span>
      </div>
      <p class="text-xs text-white/95 leading-relaxed break-words font-normal">${escapeHtml(msg.text)}</p>
      <div class="absolute bottom-0 left-0 h-[2px] bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.8)] transition-all duration-75 progress-bar" style="width: 100%"></div>
    `;

    if (chatMessagesEl) {
      chatMessagesEl.appendChild(item);
      chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
    }

    activeMessageMap.set(msg.id, {
      el: item,
      timestamp: msg.timestamp,
    });

    if (!isChatOpen && !isSelf) {
      if (chatUnreadBadge) chatUnreadBadge.classList.remove("hidden");
    }
  }

  // 100ms loop for smooth 10-second countdown progress bar & DOM removal
  setInterval(() => {
    const now = Date.now();
    const TTL = 10000;

    for (const [id, data] of activeMessageMap.entries()) {
      const elapsed = now - data.timestamp;
      const remaining = Math.max(0, TTL - elapsed);
      const pct = (remaining / TTL) * 100;

      if (remaining <= 0) {
        if (data.el && data.el.parentNode) {
          data.el.style.opacity = "0";
          data.el.style.transform = "scale(0.95)";
          setTimeout(() => {
            if (data.el.parentNode) data.el.parentNode.removeChild(data.el);
            if (chatMessagesEl && chatMessagesEl.children.length === 1 && chatEmptyState) {
              chatEmptyState.classList.remove("hidden");
            }
          }, 200);
        }
        activeMessageMap.delete(id);
      } else {
        const progressEl = data.el.querySelector(".progress-bar");
        const timerEl = data.el.querySelector(".self-destruct-timer");
        if (progressEl) progressEl.style.width = `${pct}%`;
        if (timerEl) timerEl.textContent = `${(remaining / 1000).toFixed(1)}s`;
      }
    }
  }, 100);

  // Fetch messages from backend
  async function syncChatMessages() {
    try {
      const res = await fetch(`/api/chat?tenant=${encodeURIComponent(tenantKey)}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.messages)) {
        data.messages.forEach(renderMessageItem);
      }
    } catch (err) {
      console.warn("Chat sync failed:", err);
    }
  }

  // Poll chat every 1.2s
  syncChatMessages();
  setInterval(syncChatMessages, 1200);

  // Handle message submission
  if (chatForm) {
    chatForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!chatInput) return;
      const text = chatInput.value.trim();
      if (!text) return;

      chatInput.value = "";
      if (chatSendBtn) chatSendBtn.disabled = true;

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tenant: tenantKey,
            senderId: visitorId,
            senderName: currentNickname,
            text: text,
          }),
        });

        if (res.ok) {
          const data = await res.json();
          if (data.message) {
            renderMessageItem(data.message);
          }
        }
      } catch (err) {
        console.warn("Send message failed:", err);
      } finally {
        if (chatSendBtn) chatSendBtn.disabled = false;
        if (chatInput) chatInput.focus();
      }
    });
  }
})();
