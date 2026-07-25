// ─── DOM refs ────────────────────────────────────────────────────────────────

const summaryEl   = document.getElementById('summary');
const scenariosEl = document.getElementById('scenarios');
const metaEl      = document.getElementById('meta');

// ─── Utilities ────────────────────────────────────────────────────────────────

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatTimestamp(seconds) {
  if (seconds === null || seconds === undefined || Number.isNaN(Number(seconds))) return '-';
  const v = Number(seconds);
  return `${v.toFixed(3).replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1')}s`;
}

function formatHHMMSS(seconds) {
  if (seconds === null || seconds === undefined || Number.isNaN(Number(seconds))) return '00:00:00';
  const v = Math.floor(Number(seconds));
  const h = Math.floor(v / 3600);
  const m = Math.floor((v % 3600) / 60);
  const s = v % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatDate(value) {
  if (!value) return '';
  const str = String(value);
  let date;
  if (/^\d{10}$/.test(str)) {
    date = new Date(Number(str) * 1000);
  } else {
    date = new Date(str);
  }
  if (isNaN(date.getTime())) return escapeHtml(str);
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const now = new Date();
  const y = date.getFullYear() !== now.getFullYear() ? ` ${date.getFullYear()}` : '';
  return `${months[date.getMonth()]} ${date.getDate()}${y} ${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;
}

// Extract readable spec name from Playwright evidence folder name:
// "codified-1-run-2-attempt-1-2df95-e-should-be-clickable-links"
//                               ^^^^^ 5-char hex hash
function extractSpecName(filePath) {
  const folder = (filePath || '').split('/').at(-2) || '';
  const segs = folder.split('-');
  const hashIdx = segs.findIndex(s => /^[0-9a-f]{5}$/i.test(s));
  if (hashIdx < 0) return folder.replace(/-/g, ' ').trim() || 'spec';
  return segs.slice(hashIdx + 1).join(' ').trim() || folder;
}

// Group evidence items by test spec (folder)
function groupBySpec(evidence) {
  const map = {};
  for (const item of [...evidence.screenshots, ...evidence.videos]) {
    const fp = item.file_path || String(item);
    const folder = fp.split('/').at(-2) || 'unknown';
    if (!map[folder]) map[folder] = { name: extractSpecName(fp), screenshots: [], videos: [] };
    if (/\.(png|jpg|jpeg|gif|webp)$/i.test(fp)) {
      map[folder].screenshots.push(fp);
    } else {
      map[folder].videos.push(fp);
    }
  }
  return Object.values(map);
}

function badge(value) {
  return `<span class="badge badge-${escapeHtml(value)}">${escapeHtml(value)}</span>`;
}

// ─── Render: Summary ──────────────────────────────────────────────────────────

function renderSummary(summary) {
  const failing   = summary.failedRuns ?? 0;
  const openNotes = summary.openNotes  ?? 0;

  // Hero cards: Total Scenarios, Failing, Open Notes
  const heroHtml = `
    <article class="card-hero">
      <div class="label">Total Scenarios</div>
      <div class="value">${escapeHtml(summary.scenarios)}</div>
    </article>
    <article class="card-hero${failing > 0 ? ' accent-red' : ''}">
      <div class="label">Failing</div>
      <div class="value">${escapeHtml(failing)}</div>
    </article>
    <article class="card-hero${openNotes > 0 ? ' accent-amber' : ''}">
      <div class="label">Open Notes</div>
      <div class="value">${escapeHtml(openNotes)}</div>
    </article>
  `;

  // Secondary mini-cards
  const secondaryCards = [
    ['Explorations', summary.explorations,          ''],
    ['Codified',     summary.codifiedTests,         ''],
    ['Runs',         summary.runs,                  ''],
    ['Evidence',     summary.evidenceFiles,         ''],
    ['Passed',       summary.passedRuns,            'val-green'],
    ['Annotations',  summary.annotations ?? 0,      ''],
    ['Bug Reports',  summary.bugReports,            ''],
  ];

  const storedOpen = sessionStorage.getItem('summary-secondary-open');
  const secondaryOpen = storedOpen === 'true';

  const secondaryHtml = secondaryCards.map(([label, value, cls]) =>
    `<article class="card-mini">
      <div class="label">${escapeHtml(label)}</div>
      <div class="value ${escapeHtml(cls)}">${escapeHtml(value)}</div>
    </article>`
  ).join('');

  summaryEl.innerHTML = `
    <div class="summary-hero">${heroHtml}</div>
    <button type="button" class="summary-toggle-btn" id="summary-toggle">
      <span style="font-size:12px">${secondaryOpen ? '▲' : '▼'}</span>
      ${secondaryOpen ? 'Hide secondary metrics' : 'View all metrics'}
    </button>
    <div class="summary-secondary${secondaryOpen ? ' open' : ''}" id="summary-secondary">
      ${secondaryHtml}
    </div>
  `;
}

// ─── Render: Notes list ───────────────────────────────────────────────────────

function renderNoteItems(notes) {
  return notes.map(note => {
    const parts = [];
    if (note.author) parts.push(escapeHtml(note.author));
    const d = formatDate(note.createdAt);
    if (d) parts.push(escapeHtml(d));
    if (note.status === 'resolved' && note.resolvedAt) {
      parts.push(`resolved ${escapeHtml(formatDate(note.resolvedAt))}`);
    }
    const resolveBtn = note.status === 'open'
      ? `<button type="button" class="resolve-btn" data-action="resolve-note" data-note-id="${escapeHtml(note.id)}">resolve</button>`
      : '';
    return `<div class="note-item">
      <div class="note-text">${escapeHtml(note.noteText)} ${badge(note.status)}</div>
      ${parts.length ? `<div class="note-meta">${parts.join(' · ')}</div>` : ''}
      ${resolveBtn ? `<div class="note-actions">${resolveBtn}</div>` : ''}
    </div>`;
  }).join('');
}

// ─── Render: Run notes panel ──────────────────────────────────────────────────

function renderNotes(run) {
  const notes = Array.isArray(run.notes) ? run.notes : [];
  const count = notes.length;
  const open = count > 0;
  return `<div class="panel">
    <button type="button" class="panel-toggle-btn">
      <span class="arrow">${open ? '▼' : '▶'}</span>Notes${count ? ` (${count})` : ''}
    </button>
    <div class="panel-body${open ? ' open' : ''}">
      <button type="button" class="add-form-btn">+ Add note</button>
      <div class="add-form">
        <form class="inline-form note-form" data-run-id="${escapeHtml(run.id)}">
          <input name="noteText" placeholder="Note text" required />
          <input name="author" placeholder="Author" />
          <input name="timestampSeconds" placeholder="Timestamp (s)" style="width:110px" />
          <button type="submit" class="action-btn">Add</button>
        </form>
      </div>
      ${renderNoteItems(notes)}
    </div>
  </div>`;
}

// ─── Render: Annotations panel ────────────────────────────────────────────────

function renderAnnotations(run) {
  const annotations = Array.isArray(run.annotations) ? run.annotations : [];
  const count = annotations.length;
  const open = count > 0;
  const items = annotations.map(a => {
    const parts = [];
    if (a.author) parts.push(escapeHtml(a.author));
    const d = formatDate(a.createdAt);
    if (d) parts.push(escapeHtml(d));
    if (a.timestampSeconds != null) parts.push(escapeHtml(formatTimestamp(a.timestampSeconds)));
    const ssLink = a.screenshotPath
      ? ` · <a href="/${escapeHtml(a.screenshotPath)}" target="_blank" rel="noreferrer">screenshot</a>`
      : '';
    return `<div class="annotation-item">
      <div class="note-text">${escapeHtml(a.noteText || '(no note)')}</div>
      ${parts.length ? `<div class="note-meta">${parts.join(' · ')}${ssLink}</div>` : ''}
      <div class="note-actions">
        <button type="button" class="delete-btn" data-action="delete-annotation" data-annotation-id="${escapeHtml(a.id)}">delete</button>
      </div>
    </div>`;
  }).join('');

  return `<div class="panel">
    <button type="button" class="panel-toggle-btn">
      <span class="arrow">${open ? '▼' : '▶'}</span>Annotations${count ? ` (${count})` : ''}
    </button>
    <div class="panel-body${open ? ' open' : ''}">
      <button type="button" class="add-form-btn">+ Add annotation</button>
      <div class="add-form">
        <form class="annotation-form" data-run-id="${escapeHtml(run.id)}">
          <div class="inline-form">
            <input name="timestampSeconds" placeholder="Timestamp (s)" required style="width:120px" />
            <input name="author" placeholder="Author" style="width:120px" />
          </div>
          <textarea name="noteText" rows="2" placeholder="Annotation note"></textarea>
          <!-- advanced: drawingPayload hidden, still submitted if set programmatically -->
          <textarea name="drawingPayload" style="display:none" placeholder="Drawing JSON"></textarea>
          <div class="inline-form">
            <input type="file" accept="image/png" name="screenshot" />
            <button type="submit" class="action-btn">Save</button>
          </div>
        </form>
      </div>
      ${items}
    </div>
  </div>`;
}

// ─── Render: Single run item ──────────────────────────────────────────────────

function renderRunItem(run) {
  const specs     = groupBySpec(run.evidence);
  const ssCount   = run.evidence.screenshots.length;
  const vCount    = run.evidence.videos.length;
  const hasEvidence = ssCount > 0 || vCount > 0;

  const evParts = [];
  if (vCount  > 0) evParts.push(`${vCount} video${vCount !== 1 ? 's' : ''}`);
  if (ssCount > 0) evParts.push(`${ssCount} screenshot${ssCount !== 1 ? 's' : ''}`);

  const specRows = specs.map(spec => {
    const imgs = spec.screenshots.map(fp =>
      `<img src="/${escapeHtml(fp)}" loading="lazy" title="${escapeHtml(fp.split('/').pop())}" />`
    ).join('');
    const vids = spec.videos.map(fp =>
      `<div class="video-wrap">
        <video controls preload="none" title="${escapeHtml(fp.split('/').pop())}">
          <source src="/${escapeHtml(fp)}" type="video/webm" />
        </video>
        <button type="button" class="annotate-btn" data-run-id="${escapeHtml(run.id)}">✎ Annotate</button>
      </div>`
    ).join('');
    return `<div class="spec-group">
      <div class="spec-name">${escapeHtml(spec.name)}</div>
      <div class="spec-media">${imgs}${vids}</div>
    </div>`;
  }).join('');

  const dateStr = formatDate(run.createdAt);

  return `<div class="run-item status-${escapeHtml(run.status)}">
    <div class="run-row">
      <span class="run-status-dot"></span>
      <span class="run-id">Run #${escapeHtml(run.id)}</span>
      ${badge(run.status)}
      ${dateStr ? `<span class="run-date">${escapeHtml(dateStr)}</span>` : ''}
      ${hasEvidence ? `<button type="button" class="evidence-toggle-btn">▶ ${escapeHtml(evParts.join(' · '))}</button>` : ''}
    </div>
    ${hasEvidence ? `<div class="evidence-section">${specRows}</div>` : ''}
    <div class="run-panels">
      ${renderNotes(run)}
      ${renderAnnotations(run)}
    </div>
  </div>`;
}

// ─── Render: Runs section (latest + collapsed previous) ───────────────────────

function renderRunsSection(allRuns) {
  if (!allRuns.length) {
    return '<div class="runs-list"><div class="no-runs">No runs yet</div></div>';
  }

  const sorted = [...allRuns].sort((a, b) => Number(b.id) - Number(a.id));
  const latest = sorted[0];
  const prev   = sorted.slice(1);

  const latestHtml = renderRunItem(latest);

  if (prev.length === 0) {
    return `<div class="runs-list">${latestHtml}</div>`;
  }

  const prevHtml = prev.map(r => renderRunItem(r)).join('');
  return `<div class="runs-list">
    ${latestHtml}
    <div class="prev-runs-section">
      <button type="button" class="prev-runs-toggle-btn">
        <span class="arrow">▶</span>${prev.length} previous run${prev.length !== 1 ? 's' : ''}
      </button>
      <div class="prev-runs-body collapsed">${prevHtml}</div>
    </div>
  </div>`;
}

// ─── Render: Scenario notes panel ────────────────────────────────────────────

function renderScenarioNotes(scenario) {
  const notes = Array.isArray(scenario.scenarioNotes) ? scenario.scenarioNotes : [];
  const count = notes.length;
  const open = count > 0;
  return `<div class="scenario-notes-panel">
    <button type="button" class="panel-toggle-btn">
      <span class="arrow">${open ? '▼' : '▶'}</span>Scenario Notes${count ? ` (${count})` : ''}
    </button>
    <div class="panel-body${open ? ' open' : ''}">
      <button type="button" class="add-form-btn">+ Add note</button>
      <div class="add-form">
        <form class="inline-form scenario-note-form" data-scenario-id="${escapeHtml(scenario.id)}">
          <input name="noteText" placeholder="Note text" required />
          <input name="author" placeholder="Author" />
          <input name="timestampSeconds" placeholder="Timestamp (s)" style="width:110px" />
          <button type="submit" class="action-btn">Add</button>
        </form>
      </div>
      ${renderNoteItems(notes)}
    </div>
  </div>`;
}

// ─── Render: Scenarios ────────────────────────────────────────────────────────

function renderScenarios(scenarios) {
  if (!scenarios.length) {
    scenariosEl.innerHTML = '<p style="padding:16px;color:var(--text-dim)">No scenarios yet.</p>';
    return;
  }

  scenariosEl.innerHTML = scenarios.map(scenario => {
    const allRuns = scenario.codifiedTests.flatMap(c => c.runs);

    const evCount  = allRuns.reduce((n, r) => n + r.evidence.screenshots.length + r.evidence.videos.length, 0);
    const openNotes = allRuns.reduce((n, r) => n + (r.notes || []).filter(x => x.status === 'open').length, 0);
    const annotCount = allRuns.reduce((n, r) => n + (r.annotations || []).length, 0);

    const key = `s-open-${scenario.id}`;
    const autoExpand = scenario.status === 'failing' || openNotes > 0 || annotCount > 0;
    const stored = sessionStorage.getItem(key);
    const isOpen = stored !== null ? stored === 'true' : autoExpand;

    const chips = [
      evCount   > 0 ? `<span class="chip">${evCount} evidence</span>` : '',
      openNotes > 0 ? `<span class="chip chip-alert">${openNotes} open note${openNotes !== 1 ? 's' : ''}</span>` : '',
    ].filter(Boolean).join('');

    const runsHtml = renderRunsSection(allRuns);

    // Inactive = no runs yet and not failing/active (treat draft/codifying with no runs as inactive)
    const hasRuns = allRuns.length > 0;
    const isActive = scenario.status === 'failing' || scenario.status === 'passing' || hasRuns;
    const inactiveClass = (!isActive && !isOpen) ? ' is-inactive' : '';

    return `<div class="scenario status-${escapeHtml(scenario.status)}${inactiveClass}" data-scenario-id="${escapeHtml(scenario.id)}">
      <div class="scenario-head">
        <span class="arrow">${isOpen ? '▼' : '▶'}</span>
        <span class="title">#${scenario.id} ${escapeHtml(scenario.title)}</span>
        <div class="head-right">
          ${badge(scenario.status)}
          ${scenario.priority ? badge(scenario.priority) : ''}
          ${chips}
        </div>
      </div>
      <div class="scenario-body${isOpen ? '' : ' collapsed'}">
        ${runsHtml}
        ${renderScenarioNotes(scenario)}
      </div>
    </div>`;
  }).join('');
}

// ─── API helpers ──────────────────────────────────────────────────────────────

async function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

async function apiRequest(path, init) {
  const response = await fetch(path, {
    headers: { 'content-type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `HTTP ${response.status}`);
  }
  if (response.status === 204) return null;
  return response.json();
}

// ─── Form handlers ────────────────────────────────────────────────────────────

async function handleNoteFormSubmit(form) {
  const runId = form.dataset.runId;
  const noteText = form.elements.noteText.value.trim();
  if (!noteText) throw new Error('noteText is required.');
  const timestampRaw = form.elements.timestampSeconds.value.trim();
  const author = form.elements.author.value.trim();
  const body = { noteText };
  if (timestampRaw) body.timestampSeconds = Number(timestampRaw);
  if (author) body.author = author;
  await apiRequest(`/api/runs/${runId}/notes`, { method: 'POST', body: JSON.stringify(body) });
  form.reset();
}

async function handleScenarioNoteFormSubmit(form) {
  const scenarioId = form.dataset.scenarioId;
  const noteText = form.elements.noteText.value.trim();
  if (!noteText) throw new Error('noteText is required.');
  const timestampRaw = form.elements.timestampSeconds.value.trim();
  const author = form.elements.author.value.trim();
  const body = { noteText };
  if (timestampRaw) body.timestampSeconds = Number(timestampRaw);
  if (author) body.author = author;
  await apiRequest(`/api/scenarios/${scenarioId}/notes`, { method: 'POST', body: JSON.stringify(body) });
  form.reset();
}

async function handleAnnotationFormSubmit(form) {
  const runId = form.dataset.runId;
  const timestampRaw = form.elements.timestampSeconds.value.trim();
  if (!timestampRaw) throw new Error('timestampSeconds is required.');
  const noteText = form.elements.noteText.value.trim();
  const author = form.elements.author.value.trim();
  const drawingPayloadRaw = form.elements.drawingPayload.value.trim();
  const file = form.elements.screenshot.files?.[0];
  const body = { timestampSeconds: Number(timestampRaw), noteText };
  if (author) body.author = author;
  if (drawingPayloadRaw) {
    try { body.drawingPayload = JSON.parse(drawingPayloadRaw); }
    catch { throw new Error('drawingPayload must be valid JSON.'); }
  }
  if (file) body.screenshotDataUrl = await fileToDataUrl(file);
  await apiRequest(`/api/runs/${runId}/annotations`, { method: 'POST', body: JSON.stringify(body) });
  form.reset();
}

// ─── Video Annotation Modal ────────────────────────────────────────────────────

function openAnnotationModal(video, runId) {
  // Capture current timestamp and video frame
  const ts = video.currentTime;
  const videoW = video.videoWidth  || 1280;
  const videoH = video.videoHeight || 720;

  // Offscreen canvas for the static video frame
  const frameCanvas = document.createElement('canvas');
  frameCanvas.width  = videoW;
  frameCanvas.height = videoH;
  const fctx = frameCanvas.getContext('2d');
  fctx.drawImage(video, 0, 0, videoW, videoH);

  // Drawing layer canvas (transparent by default)
  const drawCanvas = document.createElement('canvas');
  drawCanvas.width  = videoW;
  drawCanvas.height = videoH;
  const dctx = drawCanvas.getContext('2d');

  // Build modal
  const modal = document.createElement('div');
  modal.id = 'annot-modal';
  modal.className = 'annot-modal-overlay';
  modal.innerHTML = `
    <div class="annot-modal">
      <div class="annot-header">
        <span class="material-icons-outlined annot-header-icon">videocam</span>
        <span class="annot-header-title">Frame Annotation</span>
        <button type="button" class="annot-close-btn annot-cancel">
          <span class="material-icons-outlined">close</span>
        </button>
      </div>
      <div class="annot-canvas-wrap">
        <div class="annot-frame-label">FRAME ${formatHHMMSS(ts)}</div>
        <canvas id="annot-canvas" width="${videoW}" height="${videoH}"></canvas>
      </div>
      <div class="annot-toolbar">
        <button class="tool-btn active" data-tool="brush">
          <span class="material-icons-outlined">edit</span> Draw
        </button>
        <button class="tool-btn" data-tool="eraser">
          <span class="material-icons-outlined">ink_eraser</span> Erase
        </button>
        <span class="annot-ts">
          <span class="material-icons-outlined" style="font-size:14px;vertical-align:middle">schedule</span>
          at ${formatTimestamp(ts)}
        </span>
      </div>
      <div class="annot-footer">
        <textarea class="annot-note" placeholder="Add a comment..."></textarea>
        <div class="annot-actions">
          <button class="annot-cancel">Cancel</button>
          <button class="annot-save">Save Annotation</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(modal);

  const canvas = modal.querySelector('#annot-canvas');
  const ctx    = canvas.getContext('2d');

  // Drawing state
  let strokes      = [];
  let currentStroke = null;
  let activeTool   = 'brush';
  let isDrawing    = false;

  function replayStrokes() {
    dctx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
    for (const stroke of strokes) applyStroke(dctx, stroke);
  }

  function applyStroke(c, stroke) {
    if (!stroke.points || stroke.points.length < 2) return;
    c.save();
    c.lineCap  = 'round';
    c.lineJoin = 'round';
    if (stroke.tool === 'eraser') {
      c.globalCompositeOperation = 'destination-out';
      c.strokeStyle = 'rgba(0,0,0,1)';
      c.lineWidth   = 20;
    } else {
      c.globalCompositeOperation = 'source-over';
      c.strokeStyle = '#ff3333';
      c.lineWidth   = 3;
    }
    c.beginPath();
    c.moveTo(stroke.points[0].x, stroke.points[0].y);
    for (let i = 1; i < stroke.points.length; i++) {
      c.lineTo(stroke.points[i].x, stroke.points[i].y);
    }
    c.stroke();
    c.restore();
  }

  function redraw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(frameCanvas, 0, 0);
    ctx.drawImage(drawCanvas, 0, 0);
    if (currentStroke) {
      applyStroke(ctx, currentStroke);
    }
  }

  // Initial render
  redraw();

  function getPoint(e) {
    const rect   = canvas.getBoundingClientRect();
    const scaleX = canvas.width  / rect.width;
    const scaleY = canvas.height / rect.height;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top)  * scaleY,
    };
  }

  canvas.addEventListener('mousedown', e => {
    isDrawing     = true;
    currentStroke = { tool: activeTool, points: [getPoint(e)] };
    e.preventDefault();
  });

  canvas.addEventListener('mousemove', e => {
    if (!isDrawing || !currentStroke) return;
    currentStroke.points.push(getPoint(e));
    redraw();
    e.preventDefault();
  });

  canvas.addEventListener('mouseup', e => {
    if (!isDrawing || !currentStroke) return;
    if (currentStroke.points.length >= 2) {
      strokes.push(currentStroke);
      replayStrokes();
    }
    currentStroke = null;
    isDrawing     = false;
    redraw();
    e.preventDefault();
  });

  canvas.addEventListener('mouseleave', () => {
    if (isDrawing && currentStroke) {
      if (currentStroke.points.length >= 2) {
        strokes.push(currentStroke);
        replayStrokes();
      }
      currentStroke = null;
      isDrawing     = false;
      redraw();
    }
  });

  // Touch support
  canvas.addEventListener('touchstart', e => {
    isDrawing     = true;
    currentStroke = { tool: activeTool, points: [getPoint(e)] };
    e.preventDefault();
  }, { passive: false });

  canvas.addEventListener('touchmove', e => {
    if (!isDrawing || !currentStroke) return;
    currentStroke.points.push(getPoint(e));
    redraw();
    e.preventDefault();
  }, { passive: false });

  canvas.addEventListener('touchend', e => {
    if (!isDrawing || !currentStroke) return;
    if (currentStroke.points.length >= 2) {
      strokes.push(currentStroke);
      replayStrokes();
    }
    currentStroke = null;
    isDrawing     = false;
    redraw();
    e.preventDefault();
  }, { passive: false });

  // Tool buttons
  modal.querySelectorAll('.tool-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      modal.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeTool = btn.dataset.tool;
    });
  });

  // Cancel
  modal.querySelector('.annot-cancel').addEventListener('click', () => {
    modal.remove();
  });

  // Close on overlay click (outside modal box)
  modal.addEventListener('click', e => {
    if (e.target === modal) modal.remove();
  });

  // Save
  modal.querySelector('.annot-save').addEventListener('click', async () => {
    const saveBtn = modal.querySelector('.annot-save');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving…';

    try {
      // Composite frame + drawings into final image
      const finalCanvas = document.createElement('canvas');
      finalCanvas.width  = videoW;
      finalCanvas.height = videoH;
      const fFinalCtx = finalCanvas.getContext('2d');
      fFinalCtx.drawImage(frameCanvas, 0, 0);
      fFinalCtx.drawImage(drawCanvas, 0, 0);

      const screenshotDataUrl = finalCanvas.toDataURL('image/png');
      const noteText = modal.querySelector('.annot-note').value.trim();

      const body = {
        timestampSeconds: ts,
        noteText,
        drawingPayload: strokes,
        screenshotDataUrl,
      };

      await apiRequest(`/api/runs/${runId}/annotations`, {
        method: 'POST',
        body: JSON.stringify(body),
      });

      modal.remove();
      await refresh();
    } catch (err) {
      saveBtn.disabled    = false;
      saveBtn.textContent = 'Save Annotation';
      alert(err instanceof Error ? err.message : String(err));
    }
  });
}

// ─── Event delegation ─────────────────────────────────────────────────────────

document.addEventListener('submit', async event => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  if (!form.matches('.note-form, .annotation-form, .scenario-note-form')) return;
  event.preventDefault();
  try {
    if (form.matches('.note-form'))               await handleNoteFormSubmit(form);
    else if (form.matches('.scenario-note-form')) await handleScenarioNoteFormSubmit(form);
    else                                          await handleAnnotationFormSubmit(form);
    await refresh();
  } catch (err) {
    alert(err instanceof Error ? err.message : String(err));
  }
});

document.addEventListener('click', async event => {
  const el = event.target;
  if (!(el instanceof Element)) return;

  // ── Summary secondary toggle ──────────────────────────────
  const summaryToggle = el.closest('#summary-toggle');
  if (summaryToggle) {
    const secondary = document.getElementById('summary-secondary');
    if (secondary) {
      secondary.classList.toggle('open');
      const open = secondary.classList.contains('open');
      summaryToggle.textContent = open ? '▲ Hide details' : '▼ Show details';
      sessionStorage.setItem('summary-secondary-open', String(open));
    }
    return;
  }

  // ── Scenario collapse toggle ──────────────────────────────
  const scenHead = el.closest('.scenario-head');
  if (scenHead) {
    const scen  = scenHead.closest('.scenario');
    const body  = scen?.querySelector('.scenario-body');
    const arrow = scenHead.querySelector('.arrow');
    const id    = scen?.dataset.scenarioId;
    if (body) {
      body.classList.toggle('collapsed');
      const open = !body.classList.contains('collapsed');
      if (arrow) arrow.textContent = open ? '▼' : '▶';
      if (id) sessionStorage.setItem(`s-open-${id}`, String(open));
    }
    return;
  }

  // ── Panel toggle ──────────────────────────────────────────
  const panelBtn = el.closest('.panel-toggle-btn');
  if (panelBtn) {
    const panel = panelBtn.closest('.panel, .scenario-notes-panel');
    const body  = panel?.querySelector('.panel-body');
    const arrow = panelBtn.querySelector('.arrow');
    if (body) {
      body.classList.toggle('open');
      const open = body.classList.contains('open');
      if (arrow) arrow.textContent = open ? '▼' : '▶';
    }
    return;
  }

  // ── Previous runs toggle ──────────────────────────────────
  const prevRunsBtn = el.closest('.prev-runs-toggle-btn');
  if (prevRunsBtn) {
    const section = prevRunsBtn.closest('.prev-runs-section');
    const body    = section?.querySelector('.prev-runs-body');
    const arrow   = prevRunsBtn.querySelector('.arrow');
    if (body) {
      body.classList.toggle('collapsed');
      const collapsed = body.classList.contains('collapsed');
      if (arrow) arrow.textContent = collapsed ? '▶' : '▼';
    }
    return;
  }

  // ── Add-form toggle ───────────────────────────────────────
  const addBtn = el.closest('.add-form-btn');
  if (addBtn) {
    const container = addBtn.parentElement;
    const form = container?.querySelector('.add-form');
    if (form) {
      form.classList.toggle('open');
      const open = form.classList.contains('open');
      addBtn.textContent = open ? '− Close' : addBtn.textContent.replace(/^−\s*/, '+ ');
      if (!open) {
        if (container.querySelector('.annotation-form'))   addBtn.textContent = '+ Add annotation';
        else if (container.querySelector('.scenario-note-form')) addBtn.textContent = '+ Add note';
        else addBtn.textContent = '+ Add note';
      }
    }
    return;
  }

  // ── Evidence toggle ───────────────────────────────────────
  const evBtn = el.closest('.evidence-toggle-btn');
  if (evBtn) {
    const runItem = evBtn.closest('.run-item');
    const section = runItem?.querySelector('.evidence-section');
    if (section) {
      section.classList.toggle('open');
      const open = section.classList.contains('open');
      evBtn.textContent = evBtn.textContent.replace(/^[▶▼] /, open ? '▼ ' : '▶ ');
    }
    return;
  }

  // ── Annotate button ───────────────────────────────────────
  const annotBtn = el.closest('.annotate-btn');
  if (annotBtn) {
    const wrap  = annotBtn.closest('.video-wrap');
    const vid   = wrap?.querySelector('video');
    const runId = annotBtn.dataset.runId;
    if (vid && runId) openAnnotationModal(vid, runId);
    return;
  }

  // ── Resolve note ──────────────────────────────────────────
  const resolveBtn = el.closest('[data-action="resolve-note"]');
  if (resolveBtn) {
    const noteId = resolveBtn.getAttribute('data-note-id');
    if (!noteId) return;
    try {
      await apiRequest(`/api/notes/${noteId}/resolve`, { method: 'POST', body: '{}' });
      await refresh();
    } catch (err) { alert(err instanceof Error ? err.message : String(err)); }
    return;
  }

  // ── Delete annotation ─────────────────────────────────────
  const deleteBtn = el.closest('[data-action="delete-annotation"]');
  if (deleteBtn) {
    const annotationId = deleteBtn.getAttribute('data-annotation-id');
    if (!annotationId) return;
    try {
      await apiRequest(`/api/annotations/${annotationId}`, { method: 'DELETE' });
      await refresh();
    } catch (err) { alert(err instanceof Error ? err.message : String(err)); }
  }
});

// ─── Refresh ──────────────────────────────────────────────────────────────────

let refreshCount = 0;
const DEBUG_LOGS = [];
window.DEBUG_LOGS = DEBUG_LOGS;

async function refresh() {
  refreshCount++;
  const n = refreshCount;
  try {
    const res = await fetch(`/data.json?_=${Date.now()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    metaEl.textContent = `Last updated ${formatDate(Math.floor(Date.now() / 1000))}`;
    renderSummary(data.summary);
    renderScenarios(data.scenarios || []);
    DEBUG_LOGS.push(`[#${n}] ok`);
  } catch (err) {
    metaEl.textContent = `Error loading data: ${err.message || err}`;
    DEBUG_LOGS.push(`[#${n}] error: ${err.message}`);
  }
}

// ─── Smart refresh ────────────────────────────────────────────────────────────

let lastDataHash  = null;
let refreshInterval = null;

function startSmartRefresh() {
  if (refreshInterval) clearInterval(refreshInterval);
  refreshInterval = setInterval(async () => {
    if (document.hidden) return;
    try {
      const res = await fetch(`/data.json?_=${Date.now()}`);
      if (!res.ok) return;
      const data = await res.json();
      const hash = `${data.summary.runs}-${data.summary.scenarios}-${data.generatedAt}`;
      if (hash !== lastDataHash) {
        lastDataHash = hash;
        await refresh();
      }
    } catch { /* silent */ }
  }, 10000);
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh();
});

refresh();
setTimeout(startSmartRefresh, 1000);
