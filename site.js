(() => {
  const cfg = window.HASEEB_CONFIG || {};
  const SUPABASE_URL = cfg.SUPABASE_URL || "";
  const SUPABASE_ANON_KEY = cfg.SUPABASE_ANON_KEY || "";

  const topbar = document.getElementById("topbar");
  const nav = document.getElementById("mainNav");
  const navToggle = document.getElementById("navToggle");
  const heroMedia = document.getElementById("heroMedia");
  const heroTitle = document.getElementById("heroTitle");
  const heroSubtitle = document.getElementById("heroSubtitle");
  const heroDescription = document.getElementById("heroDescription");
  const aboutText = document.getElementById("aboutText");
  const watchShowreelBtn = document.getElementById("watchShowreelBtn");
  const grid = document.getElementById("projectGrid");
  const statusEl = document.getElementById("workStatus");
  const modal = document.getElementById("mediaModal");
  const modalStage = document.getElementById("modalStage");
  const modalClose = document.getElementById("modalClose");
  const briefForm = document.getElementById("briefForm");
  const briefStatus = document.getElementById("briefStatus");

  let allWorks = [];
  let activeShowreelUrl = "";
  let previousFocus = null;

  const db =
    window.supabase && SUPABASE_URL && SUPABASE_ANON_KEY
      ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
      : null;

  function syncHeader() {
    if (!topbar) return;
    topbar.classList.toggle("scrolled", window.scrollY > 20);
  }
  syncHeader();
  window.addEventListener("scroll", syncHeader, { passive: true });

  if (navToggle && nav) {
    navToggle.addEventListener("click", () => {
      const isOpen = nav.classList.toggle("open");
      navToggle.setAttribute("aria-expanded", String(isOpen));
      navToggle.textContent = isOpen ? "CLOSE −" : "MENU +";
      document.body.classList.toggle("menu-open", isOpen);
    });

    nav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        nav.classList.remove("open");
        navToggle.setAttribute("aria-expanded", "false");
        navToggle.textContent = "MENU +";
        document.body.classList.remove("menu-open");
      });
    });
  }

  function getYouTubeId(url) {
    if (!url) return "";
    try {
      const parsed = new URL(url);
      const host = parsed.hostname.toLowerCase();
      if (host === "youtu.be" || host === "www.youtu.be") {
        return parsed.pathname.split("/").filter(Boolean)[0] || "";
      }
      if (host.includes("youtube.com") || host.includes("youtube-nocookie.com")) {
        if (parsed.pathname === "/watch") return parsed.searchParams.get("v") || "";
        const parts = parsed.pathname.split("/").filter(Boolean);
        if (["embed", "shorts", "live"].includes(parts[0])) return parts[1] || "";
      }
      return /^[A-Za-z0-9_-]{11}$/.test(url.trim()) ? url.trim() : "";
    } catch {
      return /^[A-Za-z0-9_-]{11}$/.test(url.trim()) ? url.trim() : "";
    }
  }

  function getMediaKind(work) {
    const type = String(work.media_type || "").toLowerCase();
    const url = String(work.media_url || "");
    if (type === "image" || /\.(png|jpe?g|webp|gif|avif)(\?.*)?$/i.test(url)) {
      return "image";
    }
    if (type === "video" || /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url)) {
      return "video";
    }
    if (type === "youtube" || getYouTubeId(url)) {
      return "youtube";
    }
    return "link";
  }

  function formatCategory(cat) {
    const map = {
      commercials: "Commercials",
      television: "Television",
      reels: "Reels",
      breakdown: "Breakdown",
      bts: "BTS"
    };
    const key = String(cat || "").toLowerCase();
    return map[key] || String(cat || "Work").replace(/[-_]+/g, " ");
  }

  function renderShowreelBackground(url) {
    if (!heroMedia) return;
    heroMedia.replaceChildren();
    activeShowreelUrl = url || "";
    const ytId = getYouTubeId(url);
    if (ytId) {
      const frame = document.createElement("iframe");
      frame.src = `https://www.youtube.com/embed/${encodeURIComponent(
        ytId
      )}?autoplay=1&mute=1&controls=0&loop=1&playlist=${encodeURIComponent(
        ytId
      )}&playsinline=1&rel=0&modestbranding=1`;
      frame.title = "Ahmed Haseeb Showreel";
      frame.allow = "autoplay; encrypted-media; picture-in-picture";
      frame.setAttribute("aria-hidden", "true");
      heroMedia.appendChild(frame);
      return;
    }
    if (url && /\.(mp4|webm|ogg)(\?.*)?$/i.test(url)) {
      const video = document.createElement("video");
      video.src = url;
      video.autoplay = true;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      heroMedia.appendChild(video);
    }
  }

  function openModal(work) {
    if (!modal || !modalStage) return;
    previousFocus = document.activeElement;
    modalStage.replaceChildren();

    const kind = getMediaKind(work);
    const url = String(work.media_url || "").trim();

    if (kind === "youtube") {
      const ytId = getYouTubeId(url);
      if (!ytId) return;
      const frame = document.createElement("iframe");
      frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(
        ytId
      )}?autoplay=1&rel=0`;
      frame.title = work.title || "Project Film";
      frame.allow =
        "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      frame.allowFullscreen = true;
      modalStage.appendChild(frame);
    } else if (kind === "video") {
      const video = document.createElement("video");
      video.src = url;
      video.controls = true;
      video.autoplay = true;
      video.playsInline = true;
      modalStage.appendChild(video);
    } else if (kind === "image") {
      const img = document.createElement("img");
      img.src = url;
      img.alt = work.title || "Project Frame";
      modalStage.appendChild(img);
    } else if (url) {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }

    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    if (modalClose) modalClose.focus();
  }

  function closeModal() {
    if (!modal || !modalStage) return;
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    modalStage.replaceChildren();
    document.body.style.overflow = "";
    if (previousFocus && typeof previousFocus.focus === "function") {
      previousFocus.focus();
    }
  }

  if (watchShowreelBtn) {
    watchShowreelBtn.addEventListener("click", () => {
      if (activeShowreelUrl) {
        openModal({
          title: "Ahmed Haseeb — Director of Photography Showreel",
          media_url: activeShowreelUrl
        });
      } else {
        const workSec = document.getElementById("work");
        if (workSec) workSec.scrollIntoView({ behavior: "smooth" });
      }
    });
  }

  if (modalClose) modalClose.addEventListener("click", closeModal);
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal && modal.classList.contains("open")) {
      closeModal();
    }
  });

  function buildProjectCard(work, index) {
    const card = document.createElement("article");
    card.className = "project-card";
    card.dataset.category = String(work.category || "commercials").toLowerCase();

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "project-thumb-btn";
    btn.setAttribute("aria-label", `Open ${work.title || "project"}`);

    const kind = getMediaKind(work);
    const ytId = getYouTubeId(work.media_url || "");
    const thumbSrc =
      work.thumbnail_url ||
      (ytId ? `https://img.youtube.com/vi/${encodeURIComponent(ytId)}/hqdefault.jpg` : "") ||
      (kind === "image" ? work.media_url : "");

    if (thumbSrc) {
      const img = document.createElement("img");
      img.src = thumbSrc;
      img.alt = work.title || "Project thumbnail";
      img.loading = "lazy";
      img.onerror = () => {
        if (ytId && img.src.includes("hqdefault.jpg")) {
          img.src = `https://img.youtube.com/vi/${encodeURIComponent(ytId)}/mqdefault.jpg`;
        }
      };
      btn.appendChild(img);
    }

    if (kind === "youtube" || kind === "video") {
      const badge = document.createElement("span");
      badge.className = "play-badge";
      badge.setAttribute("aria-hidden", "true");
      btn.appendChild(badge);
    }

    btn.addEventListener("click", () => openModal(work));

    const info = document.createElement("div");
    info.className = "project-info";

    const titleEl = document.createElement("h3");
    titleEl.className = "project-title";
    const numSpan = document.createElement("span");
    numSpan.className = "project-idx";
    numSpan.textContent = String(index + 1).padStart(2, "0");
    titleEl.append(numSpan, document.createTextNode(work.title || "Untitled Work"));

    const catEl = document.createElement("span");
    catEl.className = "project-cat";
    catEl.textContent = formatCategory(card.dataset.category);

    info.append(titleEl, catEl);
    card.append(btn, info);

    if (work.description) {
      const descEl = document.createElement("p");
      descEl.className = "project-desc";
      descEl.textContent = work.description;
      card.appendChild(descEl);
    }

    return card;
  }

  function applyFilter(filterKey) {
    document.querySelectorAll(".filter-btn").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.filter === filterKey));
    });

    let visibleCount = 0;
    grid.querySelectorAll(".project-card").forEach((card) => {
      const match = filterKey === "all" || card.dataset.category === filterKey;
      card.hidden = !match;
      if (match) visibleCount++;
    });

    if (!allWorks.length) return;
    if (statusEl) {
      statusEl.textContent =
        visibleCount === 0
          ? "No published works in this category yet."
          : `Showing ${visibleCount} of ${allWorks.length} published work${
              allWorks.length === 1 ? "" : "s"
            }.`;
    }
  }

  document.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => applyFilter(btn.dataset.filter || "all"));
  });

  async function loadSiteSettings() {
    if (!db) return;
    try {
      const { data, error } = await db
        .from("site_settings")
        .select("*")
        .eq("id", 1)
        .maybeSingle();
      if (error || !data) return;

      if (data.hero_subtitle && heroSubtitle) heroSubtitle.textContent = data.hero_subtitle;
      if (data.hero_description && heroDescription) {
        heroDescription.textContent = data.hero_description;
      }
      if (data.about_text && aboutText) aboutText.textContent = data.about_text;
      if (data.showreel_url) renderShowreelBackground(data.showreel_url);

      if (data.hero_title && heroTitle) {
        const parts = String(data.hero_title).trim().split(/\s+/);
        if (parts.length > 1) {
          const last = parts.pop();
          heroTitle.innerHTML = "";
          heroTitle.append(
            document.createTextNode(parts.join(" ")),
            document.createElement("span")
          );
          heroTitle.querySelector("span").textContent = last;
        }
      }
    } catch {
      // Keep default copy on network issue
    }
  }

  async function loadPublishedWorks() {
    if (!grid) return;
    if (!db) {
      if (statusEl) {
        statusEl.textContent =
          "Database connection is not configured yet. Please verify config.js.";
      }
      return;
    }

    try {
      const { data, error } = await db
        .from("works")
        .select("*")
        .eq("is_published", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false });

      if (error) throw error;

      allWorks = data || [];
      grid.replaceChildren();

      if (!allWorks.length) {
        if (statusEl) {
          statusEl.textContent =
            "Portfolio archive is ready. Add and publish works from the Admin dashboard.";
        }
        return;
      }

      allWorks.forEach((w, i) => grid.appendChild(buildProjectCard(w, i)));
      applyFilter("all");
    } catch {
      allWorks = [];
      grid.replaceChildren();
      if (statusEl) {
        statusEl.textContent =
          "Could not load published works right now. Please try refreshing the page.";
      }
    }
  }

  if (briefForm) {
    briefForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!db) {
        if (briefStatus) {
          briefStatus.textContent = "Database connection is not ready.";
          briefStatus.className = "brief-status err";
        }
        return;
      }

      const submitBtn = briefForm.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      if (briefStatus) {
        briefStatus.textContent = "Sending project brief...";
        briefStatus.className = "brief-status";
      }

      const payload = {
        client_name: document.getElementById("briefName")?.value.trim() || "",
        company_or_agency: document.getElementById("briefCompany")?.value.trim() || null,
        contact_info: document.getElementById("briefContact")?.value.trim() || "",
        project_type: document.getElementById("briefType")?.value || "Commercial",
        shoot_dates: document.getElementById("briefTimeline")?.value.trim() || null,
        budget_range: document.getElementById("briefBudget")?.value || null,
        brief_details: document.getElementById("briefDetails")?.value.trim() || ""
      };

      try {
        const { error } = await db.from("briefs").insert(payload);
        if (error) throw error;
        briefForm.reset();
        if (briefStatus) {
          briefStatus.textContent =
            "Project brief received. Ahmed Haseeb will review your details and reach out.";
          briefStatus.className = "brief-status ok";
        }
      } catch {
        if (briefStatus) {
          briefStatus.textContent =
            "Could not submit brief right now. Please try again in a moment.";
          briefStatus.className = "brief-status err";
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }

  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  loadSiteSettings();
  loadPublishedWorks();
})();