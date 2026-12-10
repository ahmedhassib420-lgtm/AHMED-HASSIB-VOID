(() => {
  const cfg = window.HASEEB_CONFIG || {};
  const SUPABASE_URL = cfg.SUPABASE_URL || "";
  const SUPABASE_ANON_KEY = cfg.SUPABASE_ANON_KEY || "";
  const BUCKET = cfg.STORAGE_BUCKET || "media";

  const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
  const MAX_VIDEO_BYTES = 150 * 1024 * 1024;
  const ALLOWED_IMAGE_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/avif"
  ];
  const ALLOWED_VIDEO_TYPES = [
    "video/mp4",
    "video/webm",
    "video/ogg",
    "video/quicktime"
  ];

  const $ = (id) => document.getElementById(id);

  const loginView = $("loginView");
  const dashboardView = $("dashboardView");
  const logoutBtn = $("logoutBtn");
  const loginForm = $("loginForm");
  const loginStatus = $("loginStatus");

  const settingsForm = $("settingsForm");
  const settingsStatus = $("settingsStatus");

  const workForm = $("workForm");
  const formHeading = $("formHeading");
  const saveWorkBtn = $("saveWorkBtn");
  const cancelEditBtn = $("cancelEditBtn");
  const resetWorkBtn = $("resetWorkBtn");
  const formStatus = $("formStatus");

  const filterCategory = $("filterCategory");
  const filterStatus = $("filterStatus");
  const refreshWorksBtn = $("refreshWorksBtn");
  const listStatus = $("listStatus");
  const workList = $("workList");

  const briefsList = $("briefsList");
  const briefsStatus = $("briefsStatus");
  const refreshBriefsBtn = $("refreshBriefsBtn");

  let works = [];
  let briefs = [];
  let editingId = null;
  let busy = false;

  const db =
    window.supabase && SUPABASE_URL && SUPABASE_ANON_KEY
      ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
          auth: { persistSession: true, autoRefreshToken: true }
        })
      : null;

  function setStatus(el, msg, kind = "") {
    if (!el) return;
    el.textContent = msg || "";
    el.className = "status" + (kind ? " " + kind : "");
  }

  function setBusy(state) {
    busy = state;
    document.querySelectorAll("button, input, select, textarea").forEach((el) => {
      el.disabled = state;
    });
  }

  function showLogin() {
    if (loginView) loginView.classList.remove("hidden");
    if (dashboardView) dashboardView.classList.add("hidden");
    if (logoutBtn) logoutBtn.classList.add("hidden");
  }

  function showDashboard() {
    if (loginView) loginView.classList.add("hidden");
    if (dashboardView) dashboardView.classList.remove("hidden");
    if (logoutBtn) logoutBtn.classList.remove("hidden");
  }

  function isValidUrl(val) {
    try {
      const u = new URL(val);
      return u.protocol === "https:" || u.protocol === "http:";
    } catch {
      return false;
    }
  }

  function getYouTubeId(url) {
    if (!url) return "";
    try {
      const u = new URL(url);
      const host = u.hostname.toLowerCase();
      if (host === "youtu.be" || host === "www.youtu.be") {
        return u.pathname.split("/").filter(Boolean)[0] || "";
      }
      if (host.includes("youtube.com") || host.includes("youtube-nocookie.com")) {
        if (u.pathname === "/watch") return u.searchParams.get("v") || "";
        const parts = u.pathname.split("/").filter(Boolean);
        if (["embed", "shorts", "live"].includes(parts[0])) return parts[1] || "";
      }
      return "";
    } catch {
      return "";
    }
  }

  function getCardThumbnail(w) {
    if (w.thumbnail_url && isValidUrl(w.thumbnail_url)) return w.thumbnail_url;
    const ytId = getYouTubeId(w.media_url || "");
    if (ytId) return `https://img.youtube.com/vi/${encodeURIComponent(ytId)}/hqdefault.jpg`;
    if (w.media_type === "image" && w.media_url && isValidUrl(w.media_url)) {
      return w.media_url;
    }
    return "";
  }

  function toggleMediaInputs() {
    const type = $("mediaType")?.value || "youtube";
    $("youtubeGroup")?.classList.toggle("hidden", type !== "youtube");
    $("videoUploadGroup")?.classList.toggle("hidden", type !== "video");
    $("imageGroup")?.classList.toggle("hidden", type !== "image");
  }

  if ($("mediaType")) {
    $("mediaType").addEventListener("change", toggleMediaInputs);
  }

  function bindImagePreview(fileInputId, previewImgId) {
    const input = $(fileInputId);
    const img = $(previewImgId);
    if (!input || !img) return;
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) {
        img.removeAttribute("src");
        img.classList.add("hidden");
        return;
      }
      if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
        setStatus(formStatus, "Unsupported image type. Use JPG, PNG, WebP, GIF, or AVIF.", "err");
        input.value = "";
        img.classList.add("hidden");
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setStatus(formStatus, "Image exceeds 10 MB limit.", "err");
        input.value = "";
        img.classList.add("hidden");
        return;
      }
      img.src = URL.createObjectURL(file);
      img.classList.remove("hidden");
    });
  }

  bindImagePreview("imageFile", "imagePreview");
  bindImagePreview("thumbFile", "thumbPreview");

  async function uploadToStorage(file, folder, allowedTypes, maxBytes) {
    if (!allowedTypes.includes(file.type)) {
      throw new Error(`Unsupported file format: ${file.type}`);
    }
    if (file.size > maxBytes) {
      throw new Error("File size exceeds the allowed upload limit.");
    }
    const { data: userRes, error: userErr } = await db.auth.getUser();
    if (userErr || !userRes?.user) {
      throw new Error("Session expired. Please sign in again.");
    }
    const rawExt = (file.name.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const ext = rawExt || (file.type.startsWith("video/") ? "mp4" : "jpg");
    const uniqueName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const storagePath = `${userRes.user.id}/${folder}/${uniqueName}`;

    const { error: upErr } = await db.storage
      .from(BUCKET)
      .upload(storagePath, file, { contentType: file.type, upsert: false });
    if (upErr) throw upErr;

    const { data: pub } = db.storage.from(BUCKET).getPublicUrl(storagePath);
    if (!pub?.publicUrl) throw new Error("Failed to get public URL for uploaded file.");
    return pub.publicUrl;
  }

  function resetWorkForm() {
    editingId = null;
    if (workForm) workForm.reset();
    if ($("sortOrder")) $("sortOrder").value = "0";
    if ($("isPublished")) $("isPublished").checked = true;
    if (formHeading) formHeading.textContent = "ADD NEW WORK";
    if (saveWorkBtn) saveWorkBtn.textContent = "Save Work ↗";
    if (cancelEditBtn) cancelEditBtn.classList.add("hidden");
    ["imagePreview", "thumbPreview"].forEach((id) => {
      const el = $(id);
      if (el) {
        el.removeAttribute("src");
        el.classList.add("hidden");
      }
    });
    toggleMediaInputs();
    setStatus(formStatus, "");
  }

  function startEditWork(w) {
    resetWorkForm();
    editingId = w.id;
    $("workTitle").value = w.title || "";
    $("workCategory").value = w.category || "commercials";
    $("mediaType").value = w.media_type || "youtube";
    toggleMediaInputs();

    if (w.media_type === "youtube") {
      $("youtubeUrl").value = w.media_url || "";
    } else if (w.media_type === "video") {
      $("videoUrlFallback").value = w.media_url || "";
    } else if (w.media_type === "image") {
      $("imageUrlFallback").value = w.media_url || "";
    }

    $("thumbUrl").value = w.thumbnail_url || "";
    $("workDescription").value = w.description || "";
    $("sortOrder").value = String(w.sort_order ?? 0);
    $("isPublished").checked = Boolean(w.is_published);

    if (formHeading) formHeading.textContent = "EDIT WORK";
    if (saveWorkBtn) saveWorkBtn.textContent = "Update Work ↗";
    if (cancelEditBtn) cancelEditBtn.classList.remove("hidden");
    setStatus(formStatus, `Editing: ${w.title}`, "ok");
    workForm?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function renderWorks() {
    if (!workList) return;
    workList.replaceChildren();

    const catFilter = filterCategory?.value || "all";
    const pubFilter = filterStatus?.value || "all";

    const filtered = works.filter((w) => {
      const catMatch = catFilter === "all" || String(w.category).toLowerCase() === catFilter;
      const pubMatch =
        pubFilter === "all" ||
        (pubFilter === "published" && w.is_published) ||
        (pubFilter === "hidden" && !w.is_published);
      return catMatch && pubMatch;
    });

    if (!filtered.length) {
      const empty = document.createElement("p");
      empty.className = "lead";
      empty.textContent = "No works match the current filter.";
      workList.