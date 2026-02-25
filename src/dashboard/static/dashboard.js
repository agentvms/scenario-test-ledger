const summaryEl = document.getElementById('summary');
const scenariosEl = document.getElementById('scenarios');
const metaEl = document.getElementById('meta');

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatTimestamp(seconds) {
  if (seconds === null || seconds === undefined || Number.isNaN(Number(seconds))) {
    return '-';
  }

  const value = Number(seconds);
  return `${value.toFixed(3).replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1')}s`;
}

function renderSummary(summary) {
  const cards = [
    ['Scenarios', summary.scenarios],
    ['Explorations', summary.explorations],
    ['Codified Tests', summary.codifiedTests],
    ['Runs', summary.runs],
    ['Passed Runs', summary.passedRuns],
    ['Failed Runs', summary.failedRuns],
    ['Evidence Files', summary.evidenceFiles],
    ['Open Notes', summary.openNotes ?? 0],
    ['Annotations', summary.annotations ?? 0],
    ['Bug Reports', summary.bugReports],
  ];

  summaryEl.innerHTML = cards
    .map(
      ([label, value]) =>
        `<article class="card"><div class="label">${escapeHtml(label)}</div><div class="value">${escapeHtml(value)}</div></article>`,
    )
    .join('');
}

function renderNotes(run) {
  const notes = Array.isArray(run.notes) ? run.notes : [];
  const rows = notes
    .map((note) => {
      const resolvedMeta = note.status === 'resolved' ? ` · resolved=${escapeHtml(note.resolvedAt ?? '-')}` : '';
      const resolveButton =
        note.status === 'open'
          ? `<button type="button" data-action="resolve-note" data-note-id="${escapeHtml(note.id)}">Resolve</button>`
          : '';

      return `<li>
        <div><strong>#${escapeHtml(note.id)}</strong> ${escapeHtml(note.noteText)}</div>
        <div class="muted small">status=${escapeHtml(note.status)} · time=${escapeHtml(
          formatTimestamp(note.timestampSeconds),
        )} · author=${escapeHtml(note.author ?? '-')} · created=${escapeHtml(note.createdAt)}${resolvedMeta}</div>
        ${resolveButton}
      </li>`;
    })
    .join('');

  return `
    <div class="panel">
      <h5>Run Notes</h5>
      <form class="inline-form note-form" data-run-id="${escapeHtml(run.id)}">
        <input name="noteText" placeholder="Add note" required />
        <input name="timestampSeconds" placeholder="time(s)" />
        <input name="author" placeholder="author" />
        <button type="submit">Add note</button>
      </form>
      <ul class="list compact">${rows || '<li class="muted">No notes.</li>'}</ul>
    </div>
  `;
}

function renderAnnotations(run) {
  const annotations = Array.isArray(run.annotations) ? run.annotations : [];
  const rows = annotations
    .map((annotation) => {
      const screenshotLink = annotation.screenshotPath
        ? `<a href="/${escapeHtml(annotation.screenshotPath)}" target="_blank" rel="noreferrer">screenshot</a>`
        : '<span class="muted">no screenshot</span>';

      return `<li>
        <div><strong>#${escapeHtml(annotation.id)}</strong> ${escapeHtml(annotation.noteText || '(no note)')}</div>
        <div class="muted small">time=${escapeHtml(formatTimestamp(annotation.timestampSeconds))} · author=${escapeHtml(
          annotation.author ?? '-',
        )} · created=${escapeHtml(annotation.createdAt)} · ${screenshotLink}</div>
        <button type="button" data-action="delete-annotation" data-annotation-id="${escapeHtml(annotation.id)}">Delete</button>
      </li>`;
    })
    .join('');

  return `
    <div class="panel">
      <h5>Annotations</h5>
      <form class="annotation-form" data-run-id="${escapeHtml(run.id)}">
        <div class="inline-form">
          <input name="timestampSeconds" placeholder="time(s)" required />
          <input name="author" placeholder="author" />
        </div>
        <textarea name="noteText" rows="2" placeholder="Annotation note"></textarea>
        <textarea name="drawingPayload" rows="2" placeholder='Optional drawing JSON payload'></textarea>
        <div class="inline-form">
          <input type="file" accept="image/png" name="screenshot" />
          <button type="submit">Save annotation</button>
        </div>
      </form>
      <ul class="list compact">${rows || '<li class="muted">No annotations.</li>'}</ul>
    </div>
  `;
}

function renderRuns(codified) {
  if (!codified.runs.length) {
    return '<li class="muted">No runs</li>';
  }

  return codified.runs
    .map((run) => {
      const screenshotCount = run.evidence.screenshots.length;
      const videoCount = run.evidence.videos.length;
      return `
        <li>
          <div><strong>Run #${escapeHtml(run.id)}</strong> status=${escapeHtml(run.status)} attempt=${escapeHtml(
            run.attempt,
          )} screenshots=${escapeHtml(screenshotCount)} videos=${escapeHtml(videoCount)}</div>
          <div class="muted small">created=${escapeHtml(run.createdAt)} stepDelayMs=${escapeHtml(run.stepDelayMs)}</div>
          ${renderNotes(run)}
          ${renderAnnotations(run)}
        </li>
      `;
    })
    .join('');
}

function renderScenarios(scenarios) {
  if (!scenarios.length) {
    scenariosEl.innerHTML = '<p class="muted">No scenarios yet.</p>';
    return;
  }

  scenariosEl.innerHTML = scenarios
    .map((scenario) => {
      const runCount = scenario.codifiedTests.reduce((count, c) => count + c.runs.length, 0);
      const evidenceCount = scenario.codifiedTests.reduce(
        (count, c) =>
          count +
          c.runs.reduce((inner, run) => inner + run.evidence.screenshots.length + run.evidence.videos.length, 0),
        0,
      );
      const openNoteCount = scenario.codifiedTests.reduce(
        (count, c) =>
          count + c.runs.reduce((inner, run) => inner + (run.notes || []).filter((note) => note.status === 'open').length, 0),
        0,
      );
      const annotationCount = scenario.codifiedTests.reduce(
        (count, c) => count + c.runs.reduce((inner, run) => inner + (run.annotations || []).length, 0),
        0,
      );

      const codifiedHtml = scenario.codifiedTests
        .map((codified) => {
          return `<li>Codified #${codified.id} (${escapeHtml(codified.status)})<ul class="list">${
            renderRuns(codified)
          }</ul></li>`;
        })
        .join('');

      return `
        <article class="scenario">
          <div class="head">
            <h3>#${scenario.id} ${escapeHtml(scenario.title)}</h3>
            <div class="meta">slug=${escapeHtml(scenario.slug)} status=${escapeHtml(
              scenario.status,
            )} priority=${escapeHtml(scenario.priority)} runs=${escapeHtml(runCount)} evidence=${escapeHtml(
              evidenceCount,
            )} openNotes=${escapeHtml(openNoteCount)} annotations=${escapeHtml(annotationCount)}</div>
          </div>
          <div class="body">
            <strong>Codified tests</strong>
            <ul class="list">${codifiedHtml}</ul>
          </div>
        </article>
      `;
    })
    .join('');
}

async function fileToDataUrl(file) {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read screenshot file.'));
    reader.readAsDataURL(file);
  });
}

async function apiRequest(path, init) {
  const response = await fetch(path, {
    headers: {
      'content-type': 'application/json',
      ...(init?.headers || {}),
    },
    ...init,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `HTTP ${response.status}`);
  }

  if (response.status === 204) {
    return null;
  }

  return await response.json();
}

async function handleNoteFormSubmit(form) {
  const runId = form.dataset.runId;
  const noteText = form.elements.noteText.value.trim();
  if (!noteText) {
    throw new Error('noteText is required.');
  }

  const timestampRaw = form.elements.timestampSeconds.value.trim();
  const author = form.elements.author.value.trim();
  const body = {
    noteText,
  };

  if (timestampRaw.length > 0) {
    body.timestampSeconds = Number(timestampRaw);
  }

  if (author.length > 0) {
    body.author = author;
  }

  await apiRequest(`/api/runs/${runId}/notes`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

  form.reset();
}

async function handleAnnotationFormSubmit(form) {
  const runId = form.dataset.runId;
  const timestampRaw = form.elements.timestampSeconds.value.trim();
  if (!timestampRaw) {
    throw new Error('timestampSeconds is required.');
  }

  const noteText = form.elements.noteText.value.trim();
  const author = form.elements.author.value.trim();
  const drawingPayloadRaw = form.elements.drawingPayload.value.trim();
  const file = form.elements.screenshot.files?.[0];

  const body = {
    timestampSeconds: Number(timestampRaw),
    noteText,
  };

  if (author.length > 0) {
    body.author = author;
  }

  if (drawingPayloadRaw.length > 0) {
    try {
      body.drawingPayload = JSON.parse(drawingPayloadRaw);
    } catch {
      throw new Error('drawingPayload must be valid JSON.');
    }
  }

  if (file) {
    body.screenshotDataUrl = await fileToDataUrl(file);
  }

  await apiRequest(`/api/runs/${runId}/annotations`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

  form.reset();
}

document.addEventListener('submit', async (event) => {
  const target = event.target;
  if (!(target instanceof HTMLFormElement)) {
    return;
  }

  if (!target.matches('.note-form') && !target.matches('.annotation-form')) {
    return;
  }

  event.preventDefault();

  try {
    if (target.matches('.note-form')) {
      await handleNoteFormSubmit(target);
    } else {
      await handleAnnotationFormSubmit(target);
    }

    await refresh();
  } catch (error) {
    alert(error instanceof Error ? error.message : String(error));
  }
});

document.addEventListener('click', async (event) => {
  const element = event.target;
  if (!(element instanceof Element)) {
    return;
  }

  const resolveButton = element.closest('button[data-action="resolve-note"]');
  if (resolveButton) {
    const noteId = resolveButton.getAttribute('data-note-id');
    if (!noteId) {
      return;
    }

    try {
      await apiRequest(`/api/notes/${noteId}/resolve`, { method: 'POST', body: '{}' });
      await refresh();
    } catch (error) {
      alert(error instanceof Error ? error.message : String(error));
    }

    return;
  }

  const deleteButton = element.closest('button[data-action="delete-annotation"]');
  if (deleteButton) {
    const annotationId = deleteButton.getAttribute('data-annotation-id');
    if (!annotationId) {
      return;
    }

    try {
      await apiRequest(`/api/annotations/${annotationId}`, { method: 'DELETE' });
      await refresh();
    } catch (error) {
      alert(error instanceof Error ? error.message : String(error));
    }
  }
});

async function refresh() {
  try {
    const res = await fetch(`/data.json?_=${Date.now()}`);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = await res.json();
    metaEl.textContent = `Generated at ${data.generatedAt}`;
    renderSummary(data.summary);
    renderScenarios(data.scenarios || []);
  } catch (error) {
    metaEl.textContent = `Failed to load dashboard data: ${error instanceof Error ? error.message : String(error)}`;
  }
}

refresh();
setInterval(refresh, 3000);
