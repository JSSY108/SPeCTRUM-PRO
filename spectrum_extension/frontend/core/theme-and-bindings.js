
// ── Theme Management Engine (Light / Dark Mode) ──
let currentTheme = 'light';

try {
  Object.defineProperty(window, 'currentTheme', {
    get: () => currentTheme,
    set: (v) => { currentTheme = v; },
    configurable: true
  });
} catch (e) {
  window.currentTheme = currentTheme;
}

function setAppTheme(theme, broadcast = true) {
  if (!['light', 'dark', 'glass'].includes(theme)) theme = 'light';
  currentTheme = theme;

  const isDark = theme === 'dark';
  const isGlass = theme === 'glass';

  // Apply to both documentElement and body for complete CSS compatibility
  if (document.documentElement) {
    document.documentElement.setAttribute('data-theme', theme);
  }
  if (document.body) {
    document.body.setAttribute('data-theme', theme);
  }

  const bgLayer = document.getElementById('custom-bg-layer');

  if (isGlass) {
    document.documentElement.classList.add('has-custom-bg');
    if (document.body) document.body.classList.add('has-custom-bg');
    if (bgLayer) {
      bgLayer.style.display = '';
    }

    let savedBg = null;
    try {
      savedBg = localStorage.getItem('spectrum_custom_bg');
    } catch (e) {}

    const applyBgPreview = (bgVal) => {
      if (!bgVal) return;
      const thumbVal = bgVal.startsWith('linear-gradient') || bgVal.startsWith('radial-gradient') ? bgVal : `url("${bgVal}")`;
      document.documentElement.style.setProperty('--glass-thumb-bg', thumbVal);
      document.documentElement.style.setProperty('--custom-bg-image', thumbVal);
      if (bgLayer) {
        bgLayer.style.display = '';
      }
      try {
        localStorage.setItem('spectrum_custom_bg', bgVal);
        localStorage.setItem('spectrum_glass_enabled', 'true');
      } catch (e) {}
    };

    if (savedBg) {
      applyBgPreview(savedBg);
    }

    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(['customBgImage', 'customBgFit', 'customBgRotate'], (res) => {
        if (currentTheme !== 'glass') return;
        const storageBg = res && res.customBgImage;
        if (storageBg) {
          if (storageBg !== savedBg) {
            applyBgPreview(storageBg);
          }
          if (window.LiquidGlass && typeof window.LiquidGlass.applyWallpaperFit === 'function' && res.customBgFit) {
            window.LiquidGlass.applyWallpaperFit(res.customBgFit, false);
          }
          if (window.LiquidGlass && typeof window.LiquidGlass.applyWallpaperRotation === 'function' && res.customBgRotate !== undefined) {
            window.LiquidGlass.applyWallpaperRotation(res.customBgRotate, false);
          }
        } else if (!savedBg && window.LiquidGlass && typeof window.LiquidGlass.applyCustomWallpaper === 'function') {
          window.LiquidGlass.applyCustomWallpaper('linear-gradient(135deg, #090d16 0%, #1e1b4b 35%, #064e3b 70%, #090d16 100%)', { save: true, activateTheme: false });
        }
      });
    } else if (!savedBg && window.LiquidGlass && typeof window.LiquidGlass.applyCustomWallpaper === 'function') {
      window.LiquidGlass.applyCustomWallpaper('linear-gradient(135deg, #090d16 0%, #1e1b4b 35%, #064e3b 70%, #090d16 100%)', { save: true, activateTheme: false });
    }
  } else {
    document.documentElement.classList.remove('has-custom-bg');
    if (document.body) {
      document.body.classList.remove('has-custom-bg');
    }
    if (bgLayer) {
      bgLayer.style.display = 'none';
    }
  }

  // Update 3-mode segmented controls
  document.querySelectorAll('.theme-mode-btn').forEach(btn => {
    const mode = btn.dataset.themeMode;
    const isActive = mode === theme;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
  });

  // Legacy switch button support
  document.querySelectorAll('.theme-switch-btn').forEach(btn => {
    btn.setAttribute('aria-checked', isDark ? 'true' : 'false');
    btn.classList.toggle('is-dark', isDark);
  });

  // Persist to storage
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.set({ appTheme: theme });
    if (broadcast && chrome.runtime && chrome.runtime.sendMessage) {
      try {
        chrome.runtime.sendMessage({ type: 'THEME_CHANGED', theme });
      } catch (e) {}
    }
  }

  try {
    localStorage.setItem('spectrum_theme', theme);
  } catch (e) {}

  if (typeof window.onThemeChange === 'function') {
    try {
      window.onThemeChange(theme);
    } catch (e) {}
  }
  if (typeof updateTimetableTranslations === 'function') {
    try {
      updateTimetableTranslations();
    } catch (e) {}
  }
}

if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'THEME_CHANGED' && msg.theme && msg.theme !== currentTheme) {
      setAppTheme(msg.theme, false);
    }
  });
}

window.addEventListener('storage', (e) => {
  if (e.key === 'spectrum_theme' && e.newValue && e.newValue !== currentTheme) {
    setAppTheme(e.newValue, false);
  }
});



// Expose state references on window for cross-module access
try {
  Object.defineProperty(window, 'coursesData', {
    get: () => coursesData,
    set: (val) => { coursesData = val; },
    configurable: true
  });
  Object.defineProperty(window, 'allCoursesDiscovered', {
    get: () => allCoursesDiscovered,
    set: (val) => { allCoursesDiscovered = val; },
    configurable: true
  });
} catch (e) {
  window.coursesData = coursesData;
  window.allCoursesDiscovered = allCoursesDiscovered;
}
window.announcementsData = announcementsData;
window.assignmentsData = assignmentsData;
window.attendancesData = attendancesData;
window.courseOccs = courseOccs;
