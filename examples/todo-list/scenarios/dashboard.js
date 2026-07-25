const summaryEl = document.getElementById("summary");
const scenariosEl = document.getElementById("scenarios");
const template = document.getElementById("scenario-template");
const reloadButton = document.getElementById("reload-data");

const NOTES_STORAGE_KEY = "stl.dashboard.notes.v1";
let notesState = loadNotesState();

reloadButton?.addEventListener("click", () => {
  loadDashboard(true).catch(renderError);
});

loadDashboard(false).catch(renderError);

async function loadDashboard(forceRefresh) {
  const cacheBuster = forceRefresh ? `?t=${Date.now()}` : "";
  const response = await fetch(`./dashboard-data.json${cacheBuster}`);
  if (!response.ok) {
    throw new Error(`Unable to load dashboard-data.json (${response.status})`);
  }

  const data = await response.json();
  renderSummary(data);
  renderScenarios(data.scenarios || []);
}

function renderSummary(data) {
  const summary = data.summary || {};
  const generatedAt = data.generatedAt ? new Date(data.generatedAt).toLocaleString() : "unknown";

  summaryEl.innerHTML = `
    <p><strong>Generated:</strong> ${escapeHtml(generatedAt)}</p>
    <div class="summary-grid">
      <div><strong>Scenarios</strong><br />${summary.scenarioCount ?? 0}</div>
      <div><strong>Runs</strong><br />${summary.runCount ?? 0}</div>
      <div><strong>Scenario statuses</strong><br />${formatCounts(summary.scenarioStatusCounts)}</div>
      <div><strong>Run statuses</strong><br />${formatCounts(summary.runStatusCounts)}</div>
    </div>
  `;
}

function renderScenarios(scenarios) {
  scenariosEl.innerHTML = "";

  if (!scenarios.length) {
    scenariosEl.innerHTML = "<p>No scenarios found in dashboard-data.json</p>";
    return;
  }

  for (const scenario of scenarios) {
    const clone = template.content.cloneNode(true);
    const card = clone.querySelector(".scenario-card");
    const title = clone.querySelector(".scenario-title");
    const meta = clone.querySelector(".scenario-meta");
    const status = clone.querySelector(".scenario-status");
    const latestRunContainer = clone.querySelector(".latest-run");
    const previousRunsSection = clone.querySelector(".previous-runs-section");
    const previousRunCount = clone.querySelector(".previous-run-count");
    const previousRunsContainer = clone.querySelector(".previous-runs");

    title.textContent = `#${scenario.id} ${scenario.title}`;
    meta.textContent = `slug: ${scenario.slug} • priority: ${scenario.priority} • tags: ${(scenario.tags || []).join(", ") || "-"}`;
    status.textContent = scenario.status;
    status.classList.add(`status-${scenario.status}`);

    const runs = scenario.runs || [];
    const [latestRun, ...previousRuns] = runs;

    if (latestRun) {
      latestRunContainer.appendChild(createRunElement(latestRun, { featured: true }));
    } else {
      latestRunContainer.innerHTML = "<p class=\"run-empty\">No runs yet.</p>";
    }

    previousRunCount.textContent = String(previousRuns.length);
    if (previousRuns.length) {
      renderRuns(previousRunsContainer, previousRuns, { featured: false });
    } else {
      previousRunsSection.hidden = true;
    }

    card.dataset.scenarioId = String(scenario.id);
    scenariosEl.appendChild(clone);
  }
}

function renderRuns(container, runs, options = {}) {
  container.innerHTML = "";
  for (const run of runs) {
    container.appendChild(createRunElement(run, options));
  }
}

function createRunElement(run, { featured = false } = {}) {
  const runEl = document.createElement("section");
  runEl.className = `run${featured ? " run--featured" : ""}`;

  const duration = run.durationSeconds == null ? "-" : `${run.durationSeconds}s`;
  const startedAt = run.startedAt ? new Date(run.startedAt).toLocaleString() : "-";

  runEl.innerHTML = `
    <div class="run-header">
      <strong>Run #${run.id}</strong>
      <span class="badge status-${run.status}">${run.status}</span>
    </div>
    <p class="run-meta">
      codified test: ${run.codifiedTestId} • attempt: ${run.attempt} • exit: ${run.exitCode ?? "-"} • duration: ${duration}<br />
      started: ${escapeHtml(startedAt)}
    </p>
  `;

  runEl.appendChild(createRunNotesEditor(run));
  runEl.appendChild(renderLogs(run.logs || {}));
  runEl.appendChild(renderEvidence(run.evidence || {}, { featured, runId: run.id }));

  return runEl;
}

function createRunNotesEditor(run) {
  const wrapper = document.createElement("section");
  wrapper.className = "run-notes";

  const runState = getRunState(run.id);

  const label = document.createElement("label");
  label.textContent = "Run notes (for next agent run)";

  const textarea = document.createElement("textarea");
  textarea.className = "run-notes-input";
  textarea.rows = 3;
  textarea.placeholder = "Example: Deletion looked flaky around 00:04. Check selector stability and focus transitions.";
  textarea.value = runState.runNote || "";

  const controls = document.createElement("div");
  controls.className = "run-notes-controls";

  const copyButton = document.createElement("button");
  copyButton.type = "button";
  copyButton.textContent = "Copy handoff for agent";

  const saved = document.createElement("span");
  saved.className = "run-notes-saved";
  saved.textContent = "saved locally";

  textarea.addEventListener("input", () => {
    runState.runNote = textarea.value;
    saveNotesState();
  });

  copyButton.addEventListener("click", async () => {
    const handoff = buildRunHandoff(run);
    try {
      await navigator.clipboard.writeText(handoff);
      saved.textContent = "handoff copied";
      setTimeout(() => {
        saved.textContent = "saved locally";
      }, 1200);
    } catch {
      window.prompt("Copy handoff for agent:", handoff);
    }
  });

  controls.append(copyButton, saved);
  wrapper.append(label, textarea, controls);
  return wrapper;
}

function buildRunHandoff(run) {
  const runState = getRunState(run.id);
  const lines = [`Run #${run.id} (codified test ${run.codifiedTestId})`, ""];

  if (runState.runNote?.trim()) {
    lines.push("Run note:", runState.runNote.trim(), "");
  }

  const videoEntries = Object.entries(runState.videos || {});
  const annotationLines = [];

  for (const [videoPath, videoData] of videoEntries) {
    for (const annotation of videoData.annotations || []) {
      const screenshotSuffix = annotation.screenshotDataUrl
        ? ` [screenshot: ${annotation.screenshotFileName || "captured"}]`
        : "";
      annotationLines.push(
        `- ${videoPath} @ ${formatTime(annotation.time)}: ${annotation.note?.trim() || "drawing annotation"}${screenshotSuffix}`,
      );
    }
  }

  if (annotationLines.length) {
    lines.push("Video annotations:", ...annotationLines, "");
  }

  if (!runState.runNote?.trim() && !annotationLines.length) {
    lines.push("(No run notes or annotations were recorded.)");
  }

  lines.push("Please apply these notes before/during the next run.");
  return lines.join("\n");
}

function renderLogs(logs) {
  const wrapper = document.createElement("div");
  wrapper.className = "logs";

  const stdout = String(logs.stdout || "").trim();
  const stderr = String(logs.stderr || "").trim();

  if (!stdout && !stderr) {
    wrapper.innerHTML = "<p>No stdout/stderr logs captured.</p>";
    return wrapper;
  }

  if (stdout) {
    wrapper.appendChild(detailsWithPre("stdout", stdout));
  }

  if (stderr) {
    wrapper.appendChild(detailsWithPre("stderr", stderr));
  }

  return wrapper;
}

function detailsWithPre(title, content) {
  const details = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = title;
  const pre = document.createElement("pre");
  pre.textContent = content;
  details.append(summary, pre);
  return details;
}

function renderEvidence(evidence, { featured = false, runId } = {}) {
  const wrapper = document.createElement("div");
  wrapper.className = "evidence";

  const screenshots = evidence.screenshots || [];
  const videos = evidence.videos || [];
  const artifacts = evidence.artifacts || [];

  if (!screenshots.length && !videos.length && !artifacts.length) {
    wrapper.innerHTML = "<p>No screenshot/video artifacts for this run.</p>";
    return wrapper;
  }

  if (videos.length) {
    wrapper.appendChild(renderEvidenceSection("Videos", videos, "video", { featured, runId }));
  }

  if (screenshots.length) {
    wrapper.appendChild(renderEvidenceSection("Screenshots", screenshots, "image", { featured: false, runId }));
  }

  if (artifacts.length) {
    wrapper.appendChild(renderEvidenceSection("Artifacts", artifacts, "link", { featured: false, runId }));
  }

  return wrapper;
}

function renderEvidenceSection(title, items, kind, { featured = false, runId } = {}) {
  const section = document.createElement("section");
  const heading = document.createElement("strong");
  heading.textContent = title;

  const list = document.createElement("div");
  list.className = "evidence-list";

  items.forEach((item, index) => {
    const card = document.createElement("div");
    const isFeaturedVideo = featured && kind === "video" && index === 0;
    card.className = `evidence-item${isFeaturedVideo ? " evidence-item--featured" : ""}`;

    const link = document.createElement("a");
    link.textContent = item.path || "artifact";
    if (item.webPath) {
      link.href = item.webPath;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
    card.appendChild(link);

    const meta = document.createElement("div");
    meta.className = "evidence-meta";
    meta.textContent = [
      item.sizeBytes != null ? formatBytes(item.sizeBytes) : null,
      item.capturedAt ? new Date(item.capturedAt).toLocaleString() : null,
      item.source || null,
    ]
      .filter(Boolean)
      .join(" • ");
    if (meta.textContent) {
      card.appendChild(meta);
    }

    if (kind === "image" && item.webPath) {
      const image = document.createElement("img");
      image.loading = "lazy";
      image.src = item.webPath;
      image.alt = item.path || "screenshot";
      card.appendChild(image);
    }

    if (kind === "video" && item.webPath) {
      card.appendChild(createVideoAnnotationUI(item, { runId, featured: isFeaturedVideo }));
    }

    list.appendChild(card);
  });

  section.append(heading, list);
  return section;
}

function createVideoAnnotationUI(item, { runId, featured = false } = {}) {
  const wrapper = document.createElement("div");
  wrapper.className = `video-annotator${featured ? " video-annotator--featured" : ""}`;

  const stage = document.createElement("div");
  stage.className = "video-stage";

  const video = document.createElement("video");
  video.controls = true;
  video.preload = "metadata";
  video.src = item.webPath;
  if (featured) {
    video.classList.add("evidence-media--featured");
  }

  const canvas = document.createElement("canvas");
  canvas.className = "annotation-canvas";

  stage.append(video, canvas);

  const toolbar = document.createElement("div");
  toolbar.className = "annotation-toolbar";

  const drawToggle = document.createElement("button");
  drawToggle.type = "button";
  drawToggle.textContent = "Draw: off";

  const colorInput = document.createElement("input");
  colorInput.type = "color";
  colorInput.value = "#ff4d4d";
  colorInput.title = "Stroke color";

  const brushInput = document.createElement("input");
  brushInput.type = "range";
  brushInput.min = "1";
  brushInput.max = "12";
  brushInput.value = "3";
  brushInput.title = "Stroke width";

  const noteInput = document.createElement("textarea");
  noteInput.className = "annotation-note-input";
  noteInput.rows = 3;
  noteInput.placeholder = "Annotation note at current timestamp (multi-line supported)";

  const addAnnotationButton = document.createElement("button");
  addAnnotationButton.type = "button";
  addAnnotationButton.textContent = "Save annotation";

  const clearDraftButton = document.createElement("button");
  clearDraftButton.type = "button";
  clearDraftButton.textContent = "Clear draft";

  toolbar.append(drawToggle, colorInput, brushInput, noteInput, addAnnotationButton, clearDraftButton);

  const timeline = document.createElement("div");
  timeline.className = "annotation-timeline";

  const annotationList = document.createElement("div");
  annotationList.className = "annotation-list";

  wrapper.append(stage, timeline, toolbar, annotationList);

  const ctx = canvas.getContext("2d");
  const videoState = getVideoState(runId, item.webPath);

  let drawMode = false;
  let drawing = false;
  let currentStroke = null;
  let pendingStrokes = [];
  let activeAnnotationId = null;

  canvas.style.pointerEvents = "none";

  function setDrawMode(enabled) {
    drawMode = enabled;
    canvas.style.pointerEvents = enabled ? "auto" : "none";
    drawToggle.textContent = `Draw: ${enabled ? "on" : "off"}`;
    drawToggle.classList.toggle("active", enabled);
  }

  function syncCanvasSize() {
    const rect = video.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    redrawCanvas();
    renderTimeline();
  }

  function normalizePoint(event) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return null;
    }

    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;

    return {
      x: Math.min(1, Math.max(0, x)),
      y: Math.min(1, Math.max(0, y)),
    };
  }

  function drawStroke(stroke, alpha = 1) {
    if (!ctx || !stroke?.points?.length) {
      return;
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = stroke.color || "#ff4d4d";
    ctx.lineWidth = Number(stroke.width || 2);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();

    const [first, ...rest] = stroke.points;
    ctx.moveTo(first.x * canvas.width, first.y * canvas.height);
    for (const point of rest) {
      ctx.lineTo(point.x * canvas.width, point.y * canvas.height);
    }

    ctx.stroke();
    ctx.restore();
  }

  function redrawCanvas() {
    if (!ctx) {
      return;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const active = (videoState.annotations || []).find((item) => item.id === activeAnnotationId);
    if (active?.strokes?.length) {
      for (const stroke of active.strokes) {
        drawStroke(stroke, 1);
      }
    }

    for (const draftStroke of pendingStrokes) {
      drawStroke(draftStroke, 0.85);
    }
  }

  function setActiveAnnotation(annotationId) {
    activeAnnotationId = annotationId;
    redrawCanvas();
    renderAnnotationList();
    renderTimeline();
  }

  function sortedAnnotations() {
    return [...(videoState.annotations || [])].sort((a, b) => (a.time || 0) - (b.time || 0));
  }

  function renderTimeline() {
    timeline.innerHTML = "";

    const annotations = sortedAnnotations();
    if (!annotations.length) {
      timeline.innerHTML = "<p class=\"annotation-empty\">No saved annotation markers yet.</p>";
      return;
    }

    const rail = document.createElement("div");
    rail.className = "annotation-rail";

    const duration = Number.isFinite(video.duration) && video.duration > 0
      ? video.duration
      : Math.max(...annotations.map((item) => item.time || 0), 1);

    for (const annotation of annotations) {
      const marker = document.createElement("button");
      marker.type = "button";
      marker.className = `annotation-marker${annotation.id === activeAnnotationId ? " active" : ""}`;

      const leftPercent = Math.min(100, Math.max(0, ((annotation.time || 0) / duration) * 100));
      marker.style.left = `${leftPercent}%`;
      marker.title = `${formatTime(annotation.time || 0)} • ${annotation.note || "drawing"}`;

      marker.addEventListener("click", () => {
        video.currentTime = Number(annotation.time || 0);
        setActiveAnnotation(annotation.id);
      });

      rail.appendChild(marker);
    }

    timeline.appendChild(rail);
  }

  function renderAnnotationList() {
    annotationList.innerHTML = "";

    const annotations = sortedAnnotations();
    if (!annotations.length) {
      annotationList.innerHTML = "<p class=\"annotation-empty\">No annotations saved for this video.</p>";
      return;
    }

    const list = document.createElement("ul");
    list.className = "annotation-list-items";

    for (const annotation of annotations) {
      const entry = document.createElement("li");
      entry.className = `annotation-item${annotation.id === activeAnnotationId ? " active" : ""}`;

      const content = document.createElement("div");
      content.className = "annotation-item-content";

      const text = document.createElement("p");
      text.className = "annotation-item-text";
      text.textContent = `${formatTime(annotation.time || 0)} — ${annotation.note?.trim() || "drawing annotation"}`;
      content.appendChild(text);

      if (annotation.screenshotDataUrl) {
        const preview = document.createElement("img");
        preview.className = "annotation-screenshot-preview";
        preview.loading = "lazy";
        preview.src = annotation.screenshotDataUrl;
        preview.alt = annotation.screenshotFileName || "annotation screenshot";
        content.appendChild(preview);
      }

      const actions = document.createElement("div");
      actions.className = "annotation-item-actions";

      const jump = document.createElement("button");
      jump.type = "button";
      jump.textContent = "Jump";
      jump.addEventListener("click", () => {
        video.currentTime = Number(annotation.time || 0);
        setActiveAnnotation(annotation.id);
      });

      actions.appendChild(jump);

      if (annotation.screenshotDataUrl) {
        const download = document.createElement("a");
        download.className = "annotation-download-link";
        download.href = annotation.screenshotDataUrl;
        download.download = annotation.screenshotFileName || `annotation-${annotation.id}.png`;
        download.textContent = "Screenshot";
        actions.appendChild(download);
      }

      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Delete";
      remove.addEventListener("click", () => {
        videoState.annotations = (videoState.annotations || []).filter((item) => item.id !== annotation.id);
        if (activeAnnotationId === annotation.id) {
          activeAnnotationId = null;
        }
        saveNotesState();
        renderTimeline();
        renderAnnotationList();
        redrawCanvas();
      });

      actions.appendChild(remove);
      entry.append(content, actions);
      list.appendChild(entry);
    }

    annotationList.appendChild(list);
  }

  function handlePointerDown(event) {
    if (!drawMode) {
      return;
    }

    const point = normalizePoint(event);
    if (!point) {
      return;
    }

    drawing = true;
    currentStroke = {
      color: colorInput.value,
      width: Number(brushInput.value || 3),
      points: [point],
    };
    pendingStrokes.push(currentStroke);
    canvas.setPointerCapture?.(event.pointerId);
    redrawCanvas();
  }

  function handlePointerMove(event) {
    if (!drawMode || !drawing || !currentStroke) {
      return;
    }

    const point = normalizePoint(event);
    if (!point) {
      return;
    }

    currentStroke.points.push(point);
    redrawCanvas();
  }

  function handlePointerUp(event) {
    if (!drawing) {
      return;
    }

    drawing = false;
    currentStroke = null;
    canvas.releasePointerCapture?.(event.pointerId);
    redrawCanvas();
  }

  drawToggle.addEventListener("click", () => {
    setDrawMode(!drawMode);
  });

  clearDraftButton.addEventListener("click", () => {
    pendingStrokes = [];
    noteInput.value = "";
    redrawCanvas();
  });

  addAnnotationButton.addEventListener("click", () => {
    const note = noteInput.value.trim();
    if (!pendingStrokes.length && !note) {
      return;
    }

    const annotationId = generateId();
    const annotationTime = Number((video.currentTime || 0).toFixed(2));
    const strokes = pendingStrokes.map((stroke) => ({
      color: stroke.color,
      width: stroke.width,
      points: stroke.points.map((point) => ({ x: point.x, y: point.y })),
    }));

    const screenshotDataUrl = captureAnnotatedScreenshot(video, strokes);

    const annotation = {
      id: annotationId,
      time: annotationTime,
      note,
      strokes,
      screenshotDataUrl,
      screenshotFileName: screenshotDataUrl
        ? buildAnnotationScreenshotFileName(runId, annotationId, annotationTime)
        : null,
      createdAt: new Date().toISOString(),
    };

    videoState.annotations = [...(videoState.annotations || []), annotation];
    pendingStrokes = [];
    noteInput.value = "";

    saveNotesState();
    setActiveAnnotation(annotation.id);
  });

  canvas.addEventListener("pointerdown", handlePointerDown);
  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointerup", handlePointerUp);
  canvas.addEventListener("pointercancel", handlePointerUp);
  canvas.addEventListener("pointerleave", handlePointerUp);

  video.addEventListener("loadedmetadata", syncCanvasSize);
  video.addEventListener("durationchange", renderTimeline);
  window.addEventListener("resize", syncCanvasSize);

  setDrawMode(false);
  renderTimeline();
  renderAnnotationList();

  requestAnimationFrame(syncCanvasSize);
  return wrapper;
}

function loadNotesState() {
  try {
    const raw = localStorage.getItem(NOTES_STORAGE_KEY);
    if (!raw) {
      return { runs: {} };
    }

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || typeof parsed.runs !== "object") {
      return { runs: {} };
    }

    return parsed;
  } catch {
    return { runs: {} };
  }
}

function saveNotesState() {
  localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notesState));
}

function getRunState(runId) {
  const key = String(runId);
  if (!notesState.runs[key]) {
    notesState.runs[key] = {
      runNote: "",
      videos: {},
    };
  }
  return notesState.runs[key];
}

function getVideoState(runId, videoPath) {
  const runState = getRunState(runId);
  if (!runState.videos[videoPath]) {
    runState.videos[videoPath] = { annotations: [] };
  }
  if (!Array.isArray(runState.videos[videoPath].annotations)) {
    runState.videos[videoPath].annotations = [];
  }
  return runState.videos[videoPath];
}

function generateId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function drawStrokeOnContext(ctx, stroke, width, height, alpha = 1) {
  if (!ctx || !stroke?.points?.length) {
    return;
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = stroke.color || "#ff4d4d";
  ctx.lineWidth = Number(stroke.width || 2);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();

  const [first, ...rest] = stroke.points;
  ctx.moveTo(first.x * width, first.y * height);
  for (const point of rest) {
    ctx.lineTo(point.x * width, point.y * height);
  }

  ctx.stroke();
  ctx.restore();
}

function captureAnnotatedScreenshot(video, strokes) {
  const sourceWidth = video.videoWidth || Math.round(video.clientWidth || 0);
  const sourceHeight = video.videoHeight || Math.round(video.clientHeight || 0);
  if (!sourceWidth || !sourceHeight) {
    return null;
  }

  const offscreen = document.createElement("canvas");
  offscreen.width = sourceWidth;
  offscreen.height = sourceHeight;

  const context = offscreen.getContext("2d");
  if (!context) {
    return null;
  }

  try {
    context.drawImage(video, 0, 0, sourceWidth, sourceHeight);
  } catch {
    return null;
  }

  for (const stroke of strokes || []) {
    drawStrokeOnContext(context, stroke, sourceWidth, sourceHeight, 1);
  }

  try {
    return offscreen.toDataURL("image/png");
  } catch {
    return null;
  }
}

function buildAnnotationScreenshotFileName(runId, annotationId, timeSeconds) {
  const timePart = String(Math.round(Number(timeSeconds || 0) * 1000)).padStart(6, "0");
  const idPart = String(annotationId).slice(0, 8);
  return `run-${runId}-annotation-${timePart}ms-${idPart}.png`;
}

function formatCounts(counts) {
  if (!counts || Object.keys(counts).length === 0) {
    return "-";
  }

  return Object.entries(counts)
    .map(([key, value]) => `${key}: ${value}`)
    .join(" • ");
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) {
    return "";
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb.toFixed(1)} KB`;
  }
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

function formatTime(seconds) {
  const safeSeconds = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const mins = Math.floor(safeSeconds / 60);
  const secs = Math.floor(safeSeconds % 60)
    .toString()
    .padStart(2, "0");
  const tenths = Math.floor((safeSeconds % 1) * 10);
  return `${mins}:${secs}.${tenths}`;
}

function renderError(error) {
  summaryEl.innerHTML = `<p>Failed to load dashboard data: ${escapeHtml(error.message)}</p>`;
  scenariosEl.innerHTML = "";
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
