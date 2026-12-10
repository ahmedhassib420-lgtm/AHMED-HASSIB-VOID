(() => {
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

  function setStatus(el, msg, kind = "") {
    if (!el) return;
    el.textContent = msg || "";
    el.className = "status" + (kind ? " " + kind : "");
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

  let works = [];
  let briefs = [];
  let editingId = null;
  let busy = false;
  let db = null;

  function getClient() {
    if (db) return db;
    if (!window.supabase || typeof window.supabase.createClient !== "function") {
      throw new Error("Supabase SDK failed to load from CDN.");
    }
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
      throw new Error("Missing SUPABASE_URL or SUPABASE_ANON_KEY in config.js.");
    }
    db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true }
    });
    return db;
  }

  function setBusy(state) {
    busy = state;
    document.querySelectorAll("button, input, select, textarea").forEach((el) => {
      el.disabled = state;
    });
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
    const client = getClient();
    if (!allowedTypes.includes(file.type)) {
      throw new Error(`Unsupported file format: ${file.type}`);
    }
    if (file.size > maxBytes) {
      throw new Error("File size exceeds the allowed upload limit.");
    }
    const { data: userRes, error: userErr } = await client.auth.getUser();
    if (userErr || !userRes?.user) {
      throw new Error("Session expired. Please sign in again.");
    }
    const rawExt = (file.name.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const ext = rawExt || (file.type.startsWith("video/") ? "mp4" : "jpg");
    const uniqueName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const storagePath = `${userRes.user.id}/${folder}/${uniqueName}`;

    const { error: upErr } = await client.storage
      .from(BUCKET)
      .upload(storagePath, file, { contentType: file.type, upsert: false });
    if (upErr) throw upErr;

    const { data: pub } = client.storage.from(BUCKET).getPublicUrl(storagePath);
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
      workList.appendChild(empty);
      return;
    }

    filtered.forEach((w) => {
      const row = document.createElement("article");
      row.className = "work-row";

      const thumbSrc = getCardThumbnail(w);
      if (thumbSrc) {
        const img = document.createElement("img");
        img.className = "work-thumb";
        img.src = thumbSrc;
        img.alt = w.title || "Work preview";
        img.loading = "lazy";
        row.appendChild(img);
      } else {
        const ph = document.createElement("div");
        ph.className = "work-thumb";
        ph.textContent = String(w.media_type || "MEDIA").toUpperCase();
        row.appendChild(ph);
      }

      const body = document.createElement("div");
      const titleEl = document.createElement("div");
      titleEl.className = "work-title";
      titleEl.textContent = w.title || "Untitled";

      const metaEl = document.createElement("div");
      metaEl.className = "work-meta";
      metaEl.textContent = `Category: ${w.category} · Type: ${w.media_type} · Order: ${w.sort_order ?? 0}`;

      const pubBadge = document.createElement("span");
      pubBadge.className = "badge " + (w.is_published ? "live" : "draft");
      pubBadge.textContent = w.is_published ? "Published" : "Hidden";

      body.append(titleEl, metaEl, pubBadge);

      if (w.description) {
        const descEl = document.createElement("p");
        descEl.className = "work-meta";
        descEl.textContent = w.description;
        body.appendChild(descEl);
      }

      const actions = document.createElement("div");
      actions.className = "work-actions";

      const makeBtn = (label, cls, handler) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `btn small ${cls}`;
        b.textContent = label;
        b.addEventListener("click", handler);
        return b;
      };

      actions.append(
        makeBtn("Edit", "secondary", () => startEditWork(w)),
        makeBtn(w.is_published ? "Hide" : "Publish", "secondary", () => togglePublish(w)),
        makeBtn("↑ Up", "secondary", () => moveWork(w, -1)),
        makeBtn("↓ Down", "secondary", () => moveWork(w, 1)),
        makeBtn("Delete", "danger", () => deleteWork(w))
      );

      body.appendChild(actions);
      row.appendChild(body);
      workList.appendChild(row);
    });
  }

  async function loadWorks() {
    setStatus(listStatus, "Loading works...");
    try {
      const client = getClient();
      const { data, error } = await client
        .from("works")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false });
      if (error) throw error;
      works = data || [];
      renderWorks();
      setStatus(listStatus, `${works.length} work item(s) loaded.`, "ok");
    } catch (err) {
      setStatus(listStatus, err?.message || "Failed to load works.", "err");
    }
  }

  async function handleSaveWork(e) {
    e.preventDefault();
    if (busy) return;

    const title = $("workTitle")?.value.trim() || "";
    const category = $("workCategory")?.value || "commercials";
    const mediaType = $("mediaType")?.value || "youtube";
    const description = $("workDescription")?.value.trim() || null;
    const sortOrder = Number.parseInt($("sortOrder")?.value || "0", 10);
    const isPublished = Boolean($("isPublished")?.checked);

    const ytInput = $("youtubeUrl")?.value.trim() || "";
    const videoFile = $("videoFile")?.files?.[0] || null;
    const videoFallback = $("videoUrlFallback")?.value.trim() || "";
    const imageFile = $("imageFile")?.files?.[0] || null;
    const imageFallback = $("imageUrlFallback")?.value.trim() || "";
    const thumbFile = $("thumbFile")?.files?.[0] || null;
    let thumbUrl = $("thumbUrl")?.value.trim() || "";

    const existingItem = editingId ? works.find((item) => item.id === editingId) : null;

    if (!title) {
      setStatus(formStatus, "Work title is required.", "err");
      return;
    }
    if (!Number.isFinite(sortOrder)) {
      setStatus(formStatus, "Sort order must be a valid number.", "err");
      return;
    }

    setBusy(true);
    setStatus(formStatus, "Uploading media and saving work...");

    try {
      const client = getClient();
      let mediaUrl = "";

      if (mediaType === "youtube") {
        if (!getYouTubeId(ytInput)) {
          throw new Error("Please enter a valid YouTube video or Shorts URL.");
        }
        mediaUrl = ytInput;
      } else if (mediaType === "video") {
        if (videoFile) {
          mediaUrl = await uploadToStorage(
            videoFile,
            "videos",
            ALLOWED_VIDEO_TYPES,
            MAX_VIDEO_BYTES
          );
        } else if (videoFallback && isValidUrl(videoFallback)) {
          mediaUrl = videoFallback;
        } else if (existingItem?.media_type === "video" && existingItem.media_url) {
          mediaUrl = existingItem.media_url;
        } else {
          throw new Error("Please upload a video file or enter a direct video URL.");
        }
      } else if (mediaType === "image") {
        if (imageFile) {
          mediaUrl = await uploadToStorage(
            imageFile,
            "images",
            ALLOWED_IMAGE_TYPES,
            MAX_IMAGE_BYTES
          );
        } else if (imageFallback && isValidUrl(imageFallback)) {
          mediaUrl = imageFallback;
        } else if (existingItem?.media_type === "image" && existingItem.media_url) {
          mediaUrl = existingItem.media_url;
        } else {
          throw new Error("Please upload an image file or enter an image URL.");
        }
      }

      if (thumbFile) {
        thumbUrl = await uploadToStorage(
          thumbFile,
          "thumbnails",
          ALLOWED_IMAGE_TYPES,
          MAX_IMAGE_BYTES
        );
      } else if (!thumbUrl) {
        if (mediaType === "image") {
          thumbUrl = mediaUrl;
        } else if (existingItem && existingItem.media_url === mediaUrl) {
          thumbUrl = existingItem.thumbnail_url || "";
        }
      }

      if (thumbUrl && !isValidUrl(thumbUrl)) {
        throw new Error("Thumbnail URL must start with http:// or https://.");
      }

      const payload = {
        title,
        category,
        media_type: mediaType,
        media_url: mediaUrl,
        thumbnail_url: thumbUrl || null,
        description,
        sort_order: sortOrder,
        is_published: isPublished
      };

      const res = editingId
        ? await client.from("works").update(payload).eq("id", editingId)
        : await client.from("works").insert(payload);

      if (res.error) throw res.error;

      resetWorkForm();
      setStatus(formStatus, "Work saved successfully.", "ok");
      await loadWorks();
    } catch (err) {
      setStatus(formStatus, err?.message || "Failed to save work.", "err");
    } finally {
      setBusy(false);
    }
  }

  async function togglePublish(w) {
    if (busy) return;
    setBusy(true);
    try {
      const client = getClient();
      const { error } = await client
        .from("works")
        .update({ is_published: !w.is_published })
        .eq("id", w.id);
      if (error) throw error;
      await loadWorks();
    } catch (err) {
      setStatus(listStatus, err?.message || "Could not update status.", "err");
    } finally {
      setBusy(false);
    }
  }

  async function moveWork(w, dir) {
    if (busy) return;
    const sorted = [...works].sort(
      (a, b) =>
        (a.sort_order ?? 0) - (b.sort_order ?? 0) ||
        String(a.created_at).localeCompare(String(b.created_at))
    );
    const idx = sorted.findIndex((x) => x.id === w.id);
    const target = sorted[idx + dir];
    if (!target) return;

    setBusy(true);
    try {
      const client = getClient();
      const u1 = await client
        .from("works")
        .update({ sort_order: Number(target.sort_order) || 0 })
        .eq("id", w.id);
      if (u1.error) throw u1.error;

      const u2 = await client
        .from("works")
        .update({ sort_order: Number(w.sort_order) || 0 })
        .eq("id", target.id);
      if (u2.error) throw u2.error;

      await loadWorks();
    } catch (err) {
      setStatus(listStatus, err?.message || "Could not reorder works.", "err");
    } finally {
      setBusy(false);
    }
  }

  async function deleteWork(w) {
    if (busy) return;
    if (!confirm(`Delete "${w.title}"?`)) return;
    setBusy(true);
    try {
      const client = getClient();
      const { error } = await client.from("works").delete().eq("id", w.id);
      if (error) throw error;
      if (editingId === w.id) resetWorkForm();
      await loadWorks();
    } catch (err) {
      setStatus(listStatus, err?.message || "Could not delete work.", "err");
    } finally {
      setBusy(false);
    }
  }

  async function loadSettings() {
    setStatus(settingsStatus, "Loading site settings...");
    try {
      const client = getClient();
      const { data, error } = await client
        .from("site_settings")
        .select("*")
        .eq("id", 1)
        .maybeSingle();
      if (error) throw error;
      if (data) {
        if ($("heroTitleInput")) $("heroTitleInput").value = data.hero_title || "AHMED HASEEB";
        if ($("heroSubtitleInput")) {
          $("heroSubtitleInput").value =
            data.hero_subtitle || "DIRECTOR OF PHOTOGRAPHY — IAEMS";
        }
        if ($("heroDescInput")) $("heroDescInput").value = data.hero_description || "";
        if ($("showreelInput")) $("showreelInput").value = data.showreel_url || "";
        if ($("aboutTextInput")) $("aboutTextInput").value = data.about_text || "";
      }
      setStatus(settingsStatus, "Settings loaded.", "ok");
    } catch (err) {
      setStatus(settingsStatus, err?.message || "Failed to load settings.", "err");
    }
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    if (busy) return;
    const showreel = $("showreelInput")?.value.trim() || "";
    if (showreel && !isValidUrl(showreel)) {
      setStatus(settingsStatus, "Showreel URL must start with http:// or https://.", "err");
      return;
    }

    setBusy(true);
    setStatus(settingsStatus, "Saving settings...");
    try {
      const client = getClient();
      const payload = {
        id: 1,
        hero_title: $("heroTitleInput")?.value.trim() || "AHMED HASEEB",
        hero_subtitle:
          $("heroSubtitleInput")?.value.trim() || "DIRECTOR OF PHOTOGRAPHY — IAEMS",
        hero_description: $("heroDescInput")?.value.trim() || "",
        showreel_url: showreel,
        about_text: $("aboutTextInput")?.value.trim() || "",
        updated_at: new Date().toISOString()
      };
      const { error } = await client.from("site_settings").upsert(payload, { onConflict: "id" });
      if (error) throw error;
      setStatus(settingsStatus, "Site settings & showreel saved.", "ok");
    } catch (err) {
      setStatus(settingsStatus, err?.message || "Could not save settings.", "err");
    } finally {
      setBusy(false);
    }
  }

  function renderBriefs() {
    if (!briefsList) return;
    briefsList.replaceChildren();
    if (!briefs.length) {
      const p = document.createElement("p");
      p.className = "lead";
      p.textContent = "No project briefs submitted yet.";
      briefsList.appendChild(p);
      return;
    }

    briefs.forEach((b) => {
      const card = document.createElement("article");
      card.className = "brief-card";

      const top = document.createElement("div");
      top.className = "brief-top";
      const left = document.createElement("span");
      left.textContent = `${b.client_name}${b.company_or_agency ? " — " + b.company_or_agency : ""}`;
      const right = document.createElement("span");
      right.textContent = b.contact_info || "";
      top.append(left, right);

      const meta = document.createElement("div");
      meta.className = "brief-meta";
      meta.textContent = `Type: ${b.project_type}${b.shoot_dates ? " · Timeline: " + b.shoot_dates : ""}${
        b.budget_range ? " · Budget: " + b.budget_range : ""
      }`;

      const body = document.createElement("p");
      body.className = "brief-body";
      body.textContent = b.brief_details || "";

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn danger small";
      delBtn.style.marginTop = "12px";
      delBtn.textContent = "Delete Brief";
      delBtn.addEventListener("click", () => deleteBrief(b.id));

      card.append(top, meta, body, delBtn);
      briefsList.appendChild(card);
    });
  }

  async function loadBriefs() {
    setStatus(briefsStatus, "Loading project briefs...");
    try {
      const client = getClient();
      const { data, error } = await client
        .from("briefs")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      briefs = data || [];
      renderBriefs();
      setStatus(briefsStatus, `${briefs.length} brief(s) received.`, "ok");
    } catch (err) {
      setStatus(briefsStatus, err?.message || "Failed to load briefs.", "err");
    }
  }

  async function deleteBrief(id) {
    if (busy || !confirm("Delete this brief?")) return;
    setBusy(true);
    try {
      const client = getClient();
      const { error } = await client.from("briefs").delete().eq("id", id);
      if (error) throw error;
      await loadBriefs();
    } catch (err) {
      setStatus(briefsStatus, err?.message || "Could not delete brief.", "err");
    } finally {
      setBusy(false);
    }
  }

  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (busy) return;
      setBusy(true);
      setStatus(loginStatus, "Signing in...");
      try {
        const client = getClient();
        const { error } = await client.auth.signInWithPassword({
          email: $("loginEmail")?.value.trim() || "",
          password: $("loginPassword")?.value || ""
        });
        if (error) throw error;
        showDashboard();
        await Promise.all([loadWorks(), loadSettings(), loadBriefs()]);
      } catch (err) {
        showLogin();
        setStatus(loginStatus, err?.message || "Login failed.", "err");
      } finally {
        setBusy(false);
      }
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
      if (busy) return;
      setBusy(true);
      try {
        const client = getClient();
        await client.auth.signOut();
        resetWorkForm();
        showLogin();
        setStatus(loginStatus, "Signed out.");
      } finally {
        setBusy(false);
      }
    });
  }

  if (settingsForm) settingsForm.addEventListener("submit", handleSaveSettings);
  if (workForm) workForm.addEventListener("submit", handleSaveWork);
  if (resetWorkBtn) resetWorkBtn.addEventListener("click", resetWorkForm);
  if (cancelEditBtn) cancelEditBtn.addEventListener("click", resetWorkForm);
  if (refreshWorksBtn) refreshWorksBtn.addEventListener("click", loadWorks);
  if (refreshBriefsBtn) refreshBriefsBtn.addEventListener("click", loadBriefs);
  if (filterCategory) filterCategory.addEventListener("change", renderWorks);
  if (filterStatus) filterStatus.addEventListener("change", renderWorks);

  async function init() {
    toggleMediaInputs();
    try {
      const client = getClient();
      const { data } = await client.auth.getSession();
      if (data?.session) {
        showDashboard();
        await Promise.all([loadWorks(), loadSettings(), loadBriefs()]);
      } else {
        showLogin();
      }
    } catch (err) {
      showLogin();
      setStatus(loginStatus, err?.message || "Session check failed.", "err");
    }
  }

  init();
})();
