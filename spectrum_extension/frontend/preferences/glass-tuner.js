
// Direct Extension Fetchers (Manifest V3 with Host Permissions)
// Modularized into ./modules/fetchers.js (loaded via popup.html)


// ==========================================================================
// GLASS STUDIO LIVE TUNER (拟态调参系统)
// ==========================================================================
const GLASS_TUNER_I18N = {
  en: {
    title: 'Glass Tuner',
    groupActivities: 'Activity Cards',
    sec1Title: '1. Side Accent Rim',
    showRim: 'Show Rim',
    edgeWidth: 'Rim Width',
    edgeOp: 'Rim Opacity',
    sec2Title: '2. Icon Capsule',
    iconOp: 'Tint Opacity',
    iconBorderOp: 'Border Glint',
    iconGlow: 'Halo Glow',
    sec3Title: '3. Card Backlight',
    backlightOp: 'Backlight Glow',
    backlightSize: 'Spread Size',
    groupGlobal: 'Glass Surface',
    sec4Title: '4. Base Tint & Blur',
    tintOp: 'Surface Darkness',
    blur: 'Frosted Blur',
    btnReset: 'Reset to Default'
  },
  zh: {
    title: '拟态调参台',
    groupActivities: '活动卡片视觉效果',
    sec1Title: '1. 侧边线条',
    showRim: '显示线条',
    edgeWidth: '线条宽度',
    edgeOp: '线条不透明度',
    sec2Title: '2. 图标胶囊',
    iconOp: '底色浓度',
    iconBorderOp: '高光边缘',
    iconGlow: '彩色光晕',
    sec3Title: '3. 背面透射光源',
    backlightOp: '光源亮度',
    backlightSize: '扩散范围',
    groupGlobal: '全局毛玻璃基底',
    sec4Title: '4. 基底暗度与模糊',
    tintOp: '底色暗度',
    blur: '磨砂模糊度',
    btnReset: '恢复默认'
  },
  bm: {
    title: 'Pelaras Kaca',
    groupActivities: 'Kad Aktiviti',
    sec1Title: '1. Garis Tepi Aksen',
    showRim: 'Papar Garis',
    edgeWidth: 'Lebar Garis',
    edgeOp: 'Kelegapan Garis',
    sec2Title: '2. Kapsul Ikon',
    iconOp: 'Warna Kapsul',
    iconBorderOp: 'Kilauan Sisi',
    iconGlow: 'Cahaya Halo',
    sec3Title: '3. Lampu Latar Kad',
    backlightOp: 'Kecerahan Latar',
    backlightSize: 'Saiz Sebaran',
    groupGlobal: 'Permukaan Kaca Global',
    sec4Title: '4. Asas Kaca & Kabur',
    tintOp: 'Kegelapan Kaca',
    blur: 'Kabur Kaca',
    btnReset: 'Pulihkan Lalai'
  }
};

function updateGlassTunerTranslations() {
  const lang = (['en', 'zh', 'bm'].includes(currentLang)) ? currentLang : 'en';
  const dict = GLASS_TUNER_I18N[lang] || GLASS_TUNER_I18N.en;

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setTxt('txt-glass-studio-title', dict.title);
  setTxt('txt-glass-group-activities', dict.groupActivities);
  setTxt('txt-glass-sec1-title', dict.sec1Title);
  setTxt('txt-glass-chk-edge', dict.showRim);
  setTxt('txt-glass-edge-width', dict.edgeWidth);
  setTxt('txt-glass-edge-op', dict.edgeOp);
  setTxt('txt-glass-sec2-title', dict.sec2Title);
  setTxt('txt-glass-icon-op', dict.iconOp);
  setTxt('txt-glass-icon-border-op', dict.iconBorderOp);
  setTxt('txt-glass-icon-glow', dict.iconGlow);
  setTxt('txt-glass-sec3-title', dict.sec3Title);
  setTxt('txt-glass-backlight-op', dict.backlightOp);
  setTxt('txt-glass-backlight-size', dict.backlightSize);
  setTxt('txt-glass-group-global', dict.groupGlobal);
  setTxt('txt-glass-sec4-title', dict.sec4Title);
  setTxt('txt-glass-tint-op', dict.tintOp);
  setTxt('txt-glass-blur', dict.blur);
  setTxt('txt-glass-btn-reset', dict.btnReset);

  // Update tune trigger buttons
  const tuneLabel = lang === 'zh' ? '调参' : (lang === 'bm' ? 'Laras' : 'Tune');
  const tuneTitle = lang === 'zh' ? '实时拟态调参' : (lang === 'bm' ? 'Pelaras Kaca' : 'Tune Glassmorphism');
  ['btn-glass-tuner-popup', 'btn-glass-tuner-fulltab'].forEach(id => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.title = tuneTitle;
      const s = btn.querySelector('span');
      if (s) s.textContent = tuneLabel;
    }
  });
}

function initGlassTuner() {
  const root = document.documentElement;
  const panel = document.getElementById('glass-studio-panel');
  if (!panel) return;

  const DEFAULT_GLASS_VALS = {
    edgeWidth: 0.5,
    edgeOp: 0.2,
    iconOp: 0.24,
    iconBorderOp: 0.3,
    iconGlow: 0.22,
    backlightOp: 0.24,
    backlightSize: 330,
    tintOp: 0.40,
    blur: 9
  };

  let currentVals = { ...DEFAULT_GLASS_VALS };

  // Load saved values if present
  try {
    const local = localStorage.getItem('spectrum_glass_tune_v2');
    if (local) {
      currentVals = Object.assign({}, DEFAULT_GLASS_VALS, JSON.parse(local));
    } else {
      const oldLocal = localStorage.getItem('spectrum_glass_tune');
      if (oldLocal) {
        const parsed = JSON.parse(oldLocal);
        if (parsed.blur === 18 && parsed.edgeWidth === 0) {
          currentVals = { ...DEFAULT_GLASS_VALS };
        } else {
          currentVals = Object.assign({}, DEFAULT_GLASS_VALS, parsed);
        }
      }
    }
  } catch(e) {}

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(['glassTuneSettings_v2', 'glassTuneSettings'], (res) => {
      if (res && res.glassTuneSettings_v2) {
        currentVals = Object.assign({}, DEFAULT_GLASS_VALS, res.glassTuneSettings_v2);
        applyGlassValues(currentVals, false);
      } else if (res && res.glassTuneSettings) {
        if (res.glassTuneSettings.blur !== 18 || res.glassTuneSettings.edgeWidth !== 0) {
          currentVals = Object.assign({}, DEFAULT_GLASS_VALS, res.glassTuneSettings);
          applyGlassValues(currentVals, false);
        }
      }
    });
  }

  function applyGlassValues(vals, save = true) {
    currentVals = { ...vals };
    root.style.setProperty('--glass-edge-width', vals.edgeWidth + 'px');
    root.style.setProperty('--glass-edge-op', vals.edgeOp);
    root.style.setProperty('--glass-icon-op', vals.iconOp);
    root.style.setProperty('--glass-icon-border-op', vals.iconBorderOp);
    root.style.setProperty('--glass-icon-glow', vals.iconGlow);
    root.style.setProperty('--glass-backlight-op', vals.backlightOp);
    root.style.setProperty('--glass-backlight-size', vals.backlightSize + 'px');
    root.style.setProperty('--glass-tint-op', vals.tintOp);
    root.style.setProperty('--glass-blur', vals.blur + 'px');

    if (document.body) {
      document.body.style.setProperty('--glass-edge-width', vals.edgeWidth + 'px');
      document.body.style.setProperty('--glass-edge-op', vals.edgeOp);
      document.body.style.setProperty('--glass-icon-op', vals.iconOp);
      document.body.style.setProperty('--glass-icon-border-op', vals.iconBorderOp);
      document.body.style.setProperty('--glass-icon-glow', vals.iconGlow);
      document.body.style.setProperty('--glass-backlight-op', vals.backlightOp);
      document.body.style.setProperty('--glass-backlight-size', vals.backlightSize + 'px');
      document.body.style.setProperty('--glass-tint-op', vals.tintOp);
      document.body.style.setProperty('--glass-blur', vals.blur + 'px');
    }

    // Sync UI elements in tuner panel

    const chkEdge = document.getElementById('chk-glass-show-edge');
    const slEdgeWidth = document.getElementById('slider-glass-edge-width');
    const valEdgeWidth = document.getElementById('val-glass-edge-width');
    const slEdgeOp = document.getElementById('slider-glass-edge-op');
    const valEdgeOp = document.getElementById('val-glass-edge-op');

    const slIconOp = document.getElementById('slider-glass-icon-op');
    const valIconOp = document.getElementById('val-glass-icon-op');
    const slIconBorder = document.getElementById('slider-glass-icon-border-op');
    const valIconBorder = document.getElementById('val-glass-icon-border-op');
    const slIconGlow = document.getElementById('slider-glass-icon-glow');
    const valIconGlow = document.getElementById('val-glass-icon-glow');

    const slBacklightOp = document.getElementById('slider-glass-backlight-op');
    const valBacklightOp = document.getElementById('val-glass-backlight-op');
    const slBacklightSize = document.getElementById('slider-glass-backlight-size');
    const valBacklightSize = document.getElementById('val-glass-backlight-size');

    const slTintOp = document.getElementById('slider-glass-tint-op');
    const valTintOp = document.getElementById('val-glass-tint-op');
    const slBlur = document.getElementById('slider-glass-blur-panel');
    const valBlur = document.getElementById('val-glass-blur');

    if (chkEdge) chkEdge.checked = vals.edgeWidth > 0;
    if (slEdgeWidth) slEdgeWidth.value = vals.edgeWidth;
    if (valEdgeWidth) valEdgeWidth.textContent = vals.edgeWidth + 'px';
    if (slEdgeOp) slEdgeOp.value = Math.round(vals.edgeOp * 100);
    if (valEdgeOp) valEdgeOp.textContent = Math.round(vals.edgeOp * 100) + '%';

    if (slIconOp) slIconOp.value = Math.round(vals.iconOp * 100);
    if (valIconOp) valIconOp.textContent = Math.round(vals.iconOp * 100) + '%';
    if (slIconBorder) slIconBorder.value = Math.round(vals.iconBorderOp * 100);
    if (valIconBorder) valIconBorder.textContent = Math.round(vals.iconBorderOp * 100) + '%';
    if (slIconGlow) slIconGlow.value = Math.round(vals.iconGlow * 100);
    if (valIconGlow) valIconGlow.textContent = Math.round(vals.iconGlow * 100) + '%';

    if (slBacklightOp) slBacklightOp.value = Math.round(vals.backlightOp * 100);
    if (valBacklightOp) valBacklightOp.textContent = Math.round(vals.backlightOp * 100) + '%';
    if (slBacklightSize) slBacklightSize.value = vals.backlightSize;
    if (valBacklightSize) valBacklightSize.textContent = vals.backlightSize + 'px';

    if (slTintOp) slTintOp.value = Math.round(vals.tintOp * 100);
    if (valTintOp) valTintOp.textContent = Math.round(vals.tintOp * 100) + '%';
    if (slBlur) slBlur.value = vals.blur;
    if (valBlur) valBlur.textContent = vals.blur + 'px';

    if (save) {
      try {
        localStorage.setItem('spectrum_glass_tune', JSON.stringify(vals));
        localStorage.setItem('spectrum_glass_tune_v2', JSON.stringify(vals));
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          chrome.storage.local.set({ glassTuneSettings: vals, glassTuneSettings_v2: vals });
        }
      } catch(e) {}
    }
  }

  // Initial apply and translations
  applyGlassValues(currentVals, false);
  updateGlassTunerTranslations();

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return;
      const incoming = (changes.glassTuneSettings_v2 && changes.glassTuneSettings_v2.newValue)
        || (changes.glassTuneSettings && changes.glassTuneSettings.newValue);
      if (incoming && typeof incoming === 'object') {
        applyGlassValues(Object.assign({}, DEFAULT_GLASS_VALS, incoming), false);
      }
    });
  }
  window.addEventListener('storage', (e) => {
    if (e.key === 'spectrum_glass_tune_v2' && e.newValue) {
      try {
        applyGlassValues(Object.assign({}, DEFAULT_GLASS_VALS, JSON.parse(e.newValue)), false);
      } catch (err) {}
    }
  });

  // Toggle button handlers
  function toggleStudio() {
    const isOpen = panel.classList.toggle('is-open');
    document.querySelectorAll('.btn-glass-tune-trigger').forEach(b => b.classList.toggle('is-active', isOpen));
  }

  const btnPopup = document.getElementById('btn-glass-tuner-popup');
  const btnFull = document.getElementById('btn-glass-tuner-fulltab');
  const btnClose = document.getElementById('btn-close-glass-studio');

  if (btnPopup) btnPopup.addEventListener('click', toggleStudio);
  if (btnFull) btnFull.addEventListener('click', toggleStudio);
  if (btnClose) btnClose.addEventListener('click', () => {
    panel.classList.remove('is-open');
    document.querySelectorAll('.btn-glass-tune-trigger').forEach(b => b.classList.remove('is-active'));
  });

  // Slider change listeners
  const chkEdge = document.getElementById('chk-glass-show-edge');
  if (chkEdge) {
    chkEdge.addEventListener('change', () => {
      currentVals.edgeWidth = chkEdge.checked ? (currentVals.edgeWidth > 0 ? currentVals.edgeWidth : 0.5) : 0;
      applyGlassValues(currentVals);
    });
  }

  const slEdgeWidth = document.getElementById('slider-glass-edge-width');
  if (slEdgeWidth) {
    slEdgeWidth.addEventListener('input', () => {
      currentVals.edgeWidth = parseFloat(slEdgeWidth.value);
      if (chkEdge) chkEdge.checked = currentVals.edgeWidth > 0;
      applyGlassValues(currentVals);
    });
  }

  const slEdgeOp = document.getElementById('slider-glass-edge-op');
  if (slEdgeOp) {
    slEdgeOp.addEventListener('input', () => {
      currentVals.edgeOp = parseFloat(slEdgeOp.value) / 100;
      applyGlassValues(currentVals);
    });
  }

  const slIconOp = document.getElementById('slider-glass-icon-op');
  if (slIconOp) {
    slIconOp.addEventListener('input', () => {
      currentVals.iconOp = parseFloat(slIconOp.value) / 100;
      applyGlassValues(currentVals);
    });
  }

  const slIconBorder = document.getElementById('slider-glass-icon-border-op');
  if (slIconBorder) {
    slIconBorder.addEventListener('input', () => {
      currentVals.iconBorderOp = parseFloat(slIconBorder.value) / 100;
      applyGlassValues(currentVals);
    });
  }

  const slIconGlow = document.getElementById('slider-glass-icon-glow');
  if (slIconGlow) {
    slIconGlow.addEventListener('input', () => {
      currentVals.iconGlow = parseFloat(slIconGlow.value) / 100;
      applyGlassValues(currentVals);
    });
  }

  const slBacklightOp = document.getElementById('slider-glass-backlight-op');
  if (slBacklightOp) {
    slBacklightOp.addEventListener('input', () => {
      currentVals.backlightOp = parseFloat(slBacklightOp.value) / 100;
      applyGlassValues(currentVals);
    });
  }

  const slBacklightSize = document.getElementById('slider-glass-backlight-size');
  if (slBacklightSize) {
    slBacklightSize.addEventListener('input', () => {
      currentVals.backlightSize = parseInt(slBacklightSize.value, 10);
      applyGlassValues(currentVals);
    });
  }

  const slTintOp = document.getElementById('slider-glass-tint-op');
  if (slTintOp) {
    slTintOp.addEventListener('input', () => {
      currentVals.tintOp = parseFloat(slTintOp.value) / 100;
      applyGlassValues(currentVals);
    });
  }

  const slBlur = document.getElementById('slider-glass-blur-panel');
  if (slBlur) {
    slBlur.addEventListener('input', () => {
      currentVals.blur = parseInt(slBlur.value, 10);
      applyGlassValues(currentVals);
    });
  }

  // Reset to default
  const btnReset = document.getElementById('btn-glass-studio-reset');
  if (btnReset) {
    btnReset.addEventListener('click', () => {
      applyGlassValues(DEFAULT_GLASS_VALS);
    });
  }
}
