// Preferences page behaviour for the pinned save bar, the occurrences row and the filter-label segment.

// Sets the unsaved flag and keeps the pinned status text and the Save button in step with it.
function prefSetUnsaved(isUnsaved) {
  const unsaved = Boolean(isUnsaved);
  hasUnsavedPreferences = unsaved;
  const status = document.getElementById('pref-save-status');
  if (status) status.dataset.state = unsaved ? 'unsaved' : 'saved';
  const text = document.getElementById('pref-save-status-text');
  if (text) text.textContent = unsaved ? t('settings', 'prefUnsaved') : t('settings', 'prefAllSaved');
  const btn = document.getElementById('btn-save-settings');
  if (btn) btn.disabled = !unsaved;
}

// Rewrites the "N courses · OCC a, b, c" line under the occurrences row from the stepper inputs.
function prefUpdateOccSummary() {
  const el = document.getElementById('pref-occ-summary');
  if (!el) return;
  const inputs = Array.from(document.querySelectorAll('#occ-courses-table .occ-table-input'));
  if (inputs.length === 0) {
    el.textContent = t('settings', 'occNoCourses');
    return;
  }
  const list = inputs.map(inp => (inp.value || '').trim() || inp.placeholder || '1').join(', ');
  el.textContent = t('settings', inputs.length === 1 ? 'occSummaryOne' : 'occSummaryMany', { n: inputs.length, list });
}

// Marks the active segment button from the hidden select and refreshes the "e.g." example text.
function prefSyncCapsuleSegment() {
  const sel = document.getElementById('sel-course-capsule-style');
  const style = (sel && sel.value === 'acronym') ? 'acronym' : 'code';
  document.querySelectorAll('#pref-capsule-seg .pref-seg-btn').forEach(btn => {
    const isOn = btn.dataset.value === style;
    btn.classList.toggle('is-on', isOn);
    btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
  });
  const desc = document.getElementById('pref-capsule-style-desc');
  if (!desc) return;
  let example = (style === 'acronym') ? 'DB' : 'WIA1002';
  const cards = document.querySelectorAll('#occ-courses-table .pref-course-card');
  const pick = cards[1] || cards[0];
  if (pick) {
    const codeEl = pick.querySelector('.pref-course-code');
    const titleEl = pick.querySelector('.pref-course-title');
    const code = codeEl ? codeEl.textContent.trim() : '';
    const title = titleEl ? (titleEl.getAttribute('title') || titleEl.textContent || '').trim() : '';
    if (style === 'acronym') {
      let acr = '';
      if (typeof popupGenerateCourseAcronym === 'function') acr = popupGenerateCourseAcronym(title, code);
      else acr = title.split(/\s+/).filter(w => /^[A-Za-z]/.test(w)).map(w => w[0].toUpperCase()).join('');
      example = acr || code || example;
    } else {
      example = code || example;
    }
  }
  desc.textContent = t('settings', 'capsuleStyleRowDesc', { example });
}

// Wires the occurrences row, the filter-label segment and the guide aria state once (safe to call again).
function prefInitLayout() {
  const occRow = document.getElementById('pref-occ-row');
  const occBody = document.getElementById('pref-occ-body');
  if (occRow && occBody && !occRow._prefLayoutWired) {
    occRow._prefLayoutWired = true;
    const toggleOcc = () => {
      const willOpen = occBody.hidden;
      occBody.hidden = !willOpen;
      occRow.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      occRow.classList.toggle('is-open', willOpen);
    };
    occRow.addEventListener('click', toggleOcc);
    occRow.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        toggleOcc();
      }
    });
  }

  const seg = document.getElementById('pref-capsule-seg');
  const sel = document.getElementById('sel-course-capsule-style');
  if (seg && sel && !seg._prefLayoutWired) {
    seg._prefLayoutWired = true;
    seg.querySelectorAll('.pref-seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (sel.value !== btn.dataset.value) {
          sel.value = btn.dataset.value;
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        }
        prefSyncCapsuleSegment();
      });
    });
  }

  const guideBtn = document.getElementById('btn-auto-att-info');
  const guideBox = document.getElementById('pref-auto-att-info-box');
  if (guideBtn && guideBox && !guideBtn._prefLayoutWired) {
    guideBtn._prefLayoutWired = true;
    const syncGuide = () => {
      const isOpen = window.getComputedStyle(guideBox).display !== 'none';
      guideBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    };
    new MutationObserver(syncGuide).observe(guideBox, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
    syncGuide();
  }
}
