/**
 * SPeCTRUM Pro - Liquid Glass & Custom Wallpaper Engine (Windows 11 Personalization Architecture)
 * Based on physics refraction algorithms by Archis Vaze (MIT License)
 * Enhanced with Windows 11 Personalization > Background styling (Picture & Slideshow modes)
 * Optimized for Chromium extension environments.
 */

(function (window, document) {
  'use strict';

  // Surface height functions for physics-based lens refraction
  const SURFACE_FNS = {
    convex_squircle: (x) => Math.pow(1 - Math.pow(1 - x, 4), 0.25),
    convex_circle: (x) => Math.sqrt(1 - (1 - x) * (1 - x)),
    concave: (x) => 1 - Math.sqrt(1 - (1 - x) * (1 - x)),
    lip: (x) => {
      const convex = Math.pow(1 - Math.pow(1 - Math.min(x * 2, 1), 4), 0.25);
      const concave = 1 - Math.sqrt(1 - (1 - x) * (1 - x)) + 0.1;
      const t = 6 * Math.pow(x, 5) - 15 * Math.pow(x, 4) + 10 * Math.pow(x, 3);
      return convex * (1 - t) + concave * t;
    }
  };

  // 5 Signature Windows 11 Fluent Background Presets (Vibrant, high-definition photo-gradients)
  const DEFAULT_WALLPAPERS = [
    {
      id: 'bloom',
      title: 'Windows Bloom Dark',
      value: 'radial-gradient(ellipse at 70% 30%, #581c87 0%, #1e1b4b 35%, #090d16 80%)'
    },
    {
      id: 'aurora',
      title: 'Aurora Borealis',
      value: 'linear-gradient(135deg, #064e3b 0%, #065f46 25%, #1e1b4b 60%, #090d16 100%)'
    },
    {
      id: 'ribbon',
      title: 'Azure Ribbon Flow',
      value: 'linear-gradient(135deg, #0284c7 0%, #1e40af 40%, #0f172a 80%)'
    },
    {
      id: 'sunset',
      title: 'Alpine Sunset Glow',
      value: 'linear-gradient(135deg, #451a03 0%, #701a75 35%, #831843 65%, #090d16 100%)'
    },
    {
      id: 'obsidian',
      title: 'Obsidian Starry Mist',
      value: 'linear-gradient(135deg, #1e293b 0%, #334155 45%, #0f172a 85%)'
    }
  ];

  // Runtime State
  let currentWallpaper = '';
  let currentFit = 'cover';
  let currentRotate = 0;
  let visualRotate = 0;
  let currentPersonalizeMode = 'picture'; // 'picture' | 'slideshow'
  let recentWallpapers = [...DEFAULT_WALLPAPERS];
  let slideshowImages = [];
  let slideshowAlbumName = 'No album selected';
  let slideshowInterval = 30; // in minutes
  let slideshowShuffle = true;
  let slideshowIndex = 0;
  let slideshowTimer = null;

  const INSTANCE_ID = 'lg-' + Math.random().toString(36).slice(2) + '-' + Date.now();
  const wallpaperChannel = (typeof BroadcastChannel !== 'undefined')
    ? new BroadcastChannel('spectrum_wallpaper_sync')
    : null;

  function broadcastWallpaperEvent(payload) {
    const msg = Object.assign({ sourceId: INSTANCE_ID }, payload);
    if (wallpaperChannel) {
      try { wallpaperChannel.postMessage(msg); } catch (e) {}
    }
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      try {
        const res = chrome.runtime.sendMessage(msg);
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch (e) {}
    }
  }

  function formatBgCssValue(bgValue) {
    if (!bgValue) return '';
    return bgValue.startsWith('linear-gradient') || bgValue.startsWith('radial-gradient')
      ? bgValue
      : `url("${bgValue}")`;
  }

  function syncLocalBgStorage(bgValue) {
    try {
      if (bgValue) {
        localStorage.setItem('spectrum_custom_bg', bgValue);
        localStorage.setItem('spectrum_glass_enabled', 'true');
      } else {
        localStorage.removeItem('spectrum_custom_bg');
        localStorage.removeItem('spectrum_glass_enabled');
      }
    } catch (e) {}
  }

  /**
   * Calculate 1D refraction displacement profile along bevel
   */
  function calculateRefractionProfile(glassThickness, bezelWidth, heightFn, ior, samples = 128) {
    const eta = 1 / Math.max(1.01, ior);
    function refract(nx, ny) {
      const dot = ny;
      const k = 1 - eta * eta * (1 - dot * dot);
      if (k < 0) return null;
      const sq = Math.sqrt(k);
      return [-(eta * dot + sq) * nx, eta - (eta * dot + sq) * ny];
    }
    const profile = new Float64Array(samples);
    for (let i = 0; i < samples; i++) {
      const x = i / samples;
      const y = heightFn(x);
      const dx = x < 1 ? 0.0001 : -0.0001;
      const y2 = heightFn(x + dx);
      const deriv = (y2 - y) / dx;
      const mag = Math.sqrt(deriv * deriv + 1);
      const ref = refract(-deriv / mag, -1 / mag);
      if (!ref) {
        profile[i] = 0;
        continue;
      }
      profile[i] = ref[0] * ((y * bezelWidth + glassThickness) / (ref[1] || 1));
    }
    return profile;
  }

  /**
   * Generate 2D displacement map and specular reflection layer canvases
   * for SVG feDisplacementMap + feComposite (Dual-Map Architecture based on Archis Vaze)
   */
  function generateDisplacementAndSpecMaps(w, h, radius, bezelWidth, profile, maxDisp) {
    const cDisp = document.createElement('canvas');
    cDisp.width = w;
    cDisp.height = h;
    const ctxDisp = cDisp.getContext('2d');

    const cSpec = document.createElement('canvas');
    cSpec.width = w;
    cSpec.height = h;
    const ctxSpec = cSpec.getContext('2d');

    if (!ctxDisp || !ctxSpec) return { dispUrl: '', specUrl: '' };

    const imgDisp = ctxDisp.createImageData(w, h);
    const dDisp = imgDisp.data;

    const imgSpec = ctxSpec.createImageData(w, h);
    const dSpec = imgSpec.data;

    // Fill displacement map neutral state: R=128 (no X shift), G=128 (no Y shift), A=255
    for (let i = 0; i < dDisp.length; i += 4) {
      dDisp[i] = 128;
      dDisp[i + 1] = 128;
      dDisp[i + 2] = 0;
      dDisp[i + 3] = 255;
    }

    const r = radius;
    const rSq = r * r;
    const r1Sq = Math.pow(r + 1, 2);
    const rBSq = Math.pow(Math.max(r - bezelWidth, 0), 2);
    const wB = w - r * 2;
    const hB = h - r * 2;
    const S = profile.length;

    for (let y1 = 0; y1 < h; y1++) {
      for (let x1 = 0; x1 < w; x1++) {
        const x = x1 < r ? x1 - r : x1 >= w - r ? x1 - r - wB : 0;
        const y = y1 < r ? y1 - r : y1 >= h - r ? y1 - r - hB : 0;
        const dSq = x * x + y * y;
        const dist = Math.sqrt(dSq);
        const fromEdge = r - dist; // 0 at perimeter, positive inwards

        // 1. Specular Highlight Rim (Thin 1.8px perimeter with smooth sine falloff)
        if (fromEdge >= 0 && fromEdge <= 2.2) {
          const norm = fromEdge / 2.2;
          const alpha = Math.min(255, Math.max(0, Math.round(Math.sin(norm * Math.PI) * 210)));
          if (alpha > 0) {
            const idx = (y1 * w + x1) * 4;
            dSpec[idx] = 220;
            dSpec[idx + 1] = 220;
            dSpec[idx + 2] = 220;
            dSpec[idx + 3] = alpha;
          }
        }

        // 2. Refraction Bevel (Within bezelWidth from outer boundary)
        if (dSq > r1Sq || dSq < rBSq) continue;
        const op = dSq < rSq ? 1 : 1 - (dist - Math.sqrt(rSq)) / (Math.sqrt(r1Sq) - Math.sqrt(rSq));
        if (op <= 0 || dist === 0) continue;
        const cos = x / dist;
        const sin = y / dist;
        const bi = Math.min(((fromEdge / bezelWidth) * S) | 0, S - 1);
        const disp = profile[bi] || 0;
        const dX = (-cos * disp) / maxDisp;
        const dY = (-sin * disp) / maxDisp;
        const idx = (y1 * w + x1) * 4;
        dDisp[idx] = (128 + dX * 127 * op + 0.5) | 0;
        dDisp[idx + 1] = (128 + dY * 127 * op + 0.5) | 0;
      }
    }

    ctxDisp.putImageData(imgDisp, 0, 0);
    ctxSpec.putImageData(imgSpec, 0, 0);
    return {
      dispUrl: cDisp.toDataURL(),
      specUrl: cSpec.toDataURL()
    };
  }

  /**
   * Rebuild or update the global SVG liquid-glass-filter definition
   * Uses Archis Vaze's authentic 8-step optical refraction pipeline:
   * - stdDeviation="0.3" preserves 100% background crispness and texture without milky fog
   * - scale is driven by Snell's Law refraction profile
   * - spec_layer clips 4x saturated chromatic caustics and overlays 50% specular glint along bevel rim
   */
  function updateSvgLiquidGlassFilter(options = {}) {
    const defsEl = document.getElementById('liquid-glass-defs');
    if (!defsEl) return;

    const w = options.width || 420;
    const h = options.height || 180;
    const radius = options.radius || 18;
    const glassThickness = options.thickness || 8;
    const bezelW = options.bezel !== undefined ? options.bezel : 18;
    const ior = options.ior !== undefined ? options.ior : 1.50;
    const specSat = options.specSat !== undefined ? options.specSat : 4.0;

    const heightFn = SURFACE_FNS.convex_squircle;
    const clampedBezel = Math.max(1, Math.min(bezelW, radius - 1, Math.min(w, h) / 2 - 1));
    const profile = calculateRefractionProfile(glassThickness, clampedBezel, heightFn, ior, 128);
    const maxDisp = Math.max(...Array.from(profile).map(Math.abs)) || 1;
    const { dispUrl, specUrl } = generateDisplacementAndSpecMaps(w, h, radius, clampedBezel, profile, maxDisp);

    const filterMarkup = `
      <filter id="liquid-glass-filter" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB">
        <feGaussianBlur in="SourceGraphic" stdDeviation="0.3" result="blurred_source" />
        <feImage href="${dispUrl}" x="0" y="0" width="${w}" height="${h}" result="disp_map" />
        <feDisplacementMap in="blurred_source" in2="disp_map" scale="${maxDisp * 2}" xChannelSelector="R" yChannelSelector="G" result="displaced" />
        <feColorMatrix in="displaced" type="saturate" values="${specSat}" result="displaced_sat" />
        <feImage href="${specUrl}" x="0" y="0" width="${w}" height="${h}" result="spec_layer" />
        <feComposite in="displaced_sat" in2="spec_layer" operator="in" result="spec_masked" />
        <feComponentTransfer in="spec_layer" result="spec_faded">
          <feFuncA type="linear" slope="0.5" />
        </feComponentTransfer>
        <feBlend in="spec_masked" in2="displaced" mode="normal" result="with_sat" />
        <feBlend in="spec_faded" in2="with_sat" mode="normal" />
      </filter>
    `;

    defsEl.innerHTML = filterMarkup;
  }

  /**
   * Compress high-resolution uploaded images into a fast web-optimized Data URL
   */
  function compressUploadedImage(file, maxWidth = 1920, maxHeight = 1080) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        return reject(new Error('Please select an image file (PNG, JPG, WEBP).'));
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let w = img.width;
          let h = img.height;
          if (w > maxWidth || h > maxHeight) {
            const ratio = Math.min(maxWidth / w, maxHeight / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) return reject(new Error('Could not initialize image canvas.'));
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.onerror = () => reject(new Error('Failed to load image file.'));
        img.src = e.target.result;
      };
      reader.onerror = () => reject(new Error('Failed to read file.'));
      reader.readAsDataURL(file);
    });
  }

  /**
   * Apply background fit styling (Fill, Fit, Stretch, Tile, Center)
   */
  function applyWallpaperFit(fit, persist = true) {
    currentFit = fit || 'cover';
    const bgLayer = document.getElementById('custom-bg-layer');
    const previewScreen = document.getElementById('win11-preview-screen');

    let size = 'cover';
    let repeat = 'no-repeat';
    let pos = 'center';

    switch (currentFit) {
      case 'contain':
        size = 'contain';
        repeat = 'no-repeat';
        pos = 'center';
        break;
      case '100% 100%':
        size = '100% 100%';
        repeat = 'no-repeat';
        pos = 'center';
        break;
      case 'repeat':
        size = 'auto';
        repeat = 'repeat';
        pos = 'top left';
        break;
      case 'center no-repeat':
        size = 'auto';
        repeat = 'no-repeat';
        pos = 'center';
        break;
      case 'cover':
      default:
        size = 'cover';
        repeat = 'no-repeat';
        pos = 'center';
        break;
    }

    document.documentElement.style.setProperty('--custom-bg-size', size);
    document.documentElement.style.setProperty('--custom-bg-repeat', repeat);
    document.documentElement.style.setProperty('--custom-bg-pos', pos);

    if (bgLayer) {
      bgLayer.style.setProperty('--custom-bg-size', size);
      bgLayer.style.setProperty('--custom-bg-repeat', repeat);
      bgLayer.style.setProperty('--custom-bg-pos', pos);
    }
    if (previewScreen) {
      previewScreen.style.setProperty('--custom-bg-size', size);
      previewScreen.style.setProperty('--custom-bg-repeat', repeat);
      previewScreen.style.setProperty('--custom-bg-pos', pos);
    }

    const selFit = document.getElementById('sel-wallpaper-fit');
    if (selFit && selFit.value !== currentFit) selFit.value = currentFit;
    const selFitSlide = document.getElementById('sel-wallpaper-fit-slideshow');
    if (selFitSlide && selFitSlide.value !== currentFit) selFitSlide.value = currentFit;

    if (persist) {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ customBgFit: currentFit });
      }
      broadcastWallpaperEvent({ type: 'WALLPAPER_FIT_CHANGED', fit: currentFit });
    }
  }

  function normalizeRotateDeg(deg) {
    const num = Number(deg);
    if (!Number.isFinite(num)) return 0;
    return ((Math.round(num) % 360) + 360) % 360;
  }

  /**
   * Size rotated inner wallpaper layers so every rotated angle covers 100% of container without edge gaps
   */
  function updateRotatedBgDimensions(deg = currentRotate) {
    const angle = normalizeRotateDeg(deg);
    const rad = (angle * Math.PI) / 180;
    const c = Math.abs(Math.cos(rad));
    const s = Math.abs(Math.sin(rad));

    const bgLayer = document.getElementById('custom-bg-layer');
    if (bgLayer) {
      const bw = bgLayer.clientWidth || window.innerWidth || 0;
      const bh = bgLayer.clientHeight || window.innerHeight || 0;
      if (angle === 0 || angle === 180) {
        bgLayer.style.setProperty('--bg-rot-w', '100%');
        bgLayer.style.setProperty('--bg-rot-h', '100%');
      } else if (bw > 0 && bh > 0) {
        bgLayer.style.setProperty('--bg-rot-w', Math.ceil(bw * c + bh * s) + 'px');
        bgLayer.style.setProperty('--bg-rot-h', Math.ceil(bw * s + bh * c) + 'px');
      } else if (angle === 90 || angle === 270) {
        bgLayer.style.setProperty('--bg-rot-w', '100vh');
        bgLayer.style.setProperty('--bg-rot-h', '100vw');
      }
    }

    const previewScreen = document.getElementById('win11-preview-screen');
    if (previewScreen) {
      const pw = previewScreen.clientWidth || 0;
      const ph = previewScreen.clientHeight || 0;
      if (angle === 0 || angle === 180) {
        previewScreen.style.setProperty('--bg-preview-rot-w', '100%');
        previewScreen.style.setProperty('--bg-preview-rot-h', '100%');
      } else if (pw > 0 && ph > 0) {
        previewScreen.style.setProperty('--bg-preview-rot-w', Math.ceil(pw * c + ph * s) + 'px');
        previewScreen.style.setProperty('--bg-preview-rot-h', Math.ceil(pw * s + ph * c) + 'px');
      }
    }
  }

  /**
   * Apply wallpaper rotation angle (in degrees) across live background & preview monitor
   */
  function applyWallpaperRotation(deg, persist = true) {
    const normalized = normalizeRotateDeg(deg);
    let delta = normalized - currentRotate;
    if (delta > 180) delta -= 360;
    else if (delta < -180) delta += 360;

    currentRotate = normalized;
    visualRotate += delta;

    document.documentElement.style.setProperty('--custom-bg-rotate', `${visualRotate}deg`);
    updateRotatedBgDimensions(normalized);

    const badge = document.getElementById('bg-rotate-angle-badge');
    if (badge) badge.textContent = `${normalized}°`;
    const btnReset = document.getElementById('btn-bg-rotate-reset');
    if (btnReset) btnReset.style.display = normalized !== 0 ? 'inline-flex' : 'none';

    if (persist) {
      try {
        localStorage.setItem('spectrum_custom_bg_rotate', String(normalized));
      } catch (e) {}
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ customBgRotate: normalized });
      }
      broadcastWallpaperEvent({ type: 'WALLPAPER_ROTATE_CHANGED', rotate: normalized });
    }
  }

  function stepWallpaperRotation(deltaDeg) {
    const next = normalizeRotateDeg(currentRotate + deltaDeg);
    let diff = Number(deltaDeg) || 0;
    currentRotate = next;
    visualRotate += diff;

    document.documentElement.style.setProperty('--custom-bg-rotate', `${visualRotate}deg`);
    updateRotatedBgDimensions(next);

    const badge = document.getElementById('bg-rotate-angle-badge');
    if (badge) badge.textContent = `${next}°`;
    const btnReset = document.getElementById('btn-bg-rotate-reset');
    if (btnReset) btnReset.style.display = next !== 0 ? 'inline-flex' : 'none';

    try {
      localStorage.setItem('spectrum_custom_bg_rotate', String(next));
    } catch (e) {}
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ customBgRotate: next });
    }
    broadcastWallpaperEvent({ type: 'WALLPAPER_ROTATE_CHANGED', rotate: next });
  }

  /**
   * Push a wallpaper to Recent Images history (Max 5, Windows 11 style)
   */
  function pushToRecentWallpapers(val, title = 'Custom Photo', persist = true) {
    if (!val) return;
    recentWallpapers = recentWallpapers.filter(item => item.value !== val);
    recentWallpapers.unshift({
      id: 'rec-' + Date.now(),
      title: title,
      value: val
    });
    if (recentWallpapers.length > 5) {
      recentWallpapers = recentWallpapers.slice(0, 5);
    }
    if (persist && typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ recentWallpapers });
    }
    renderRecentWallpapersGrid();
  }

  /**
   * Render Recent Images thumbnails row (direct visual photos with active ring)
   */
  function renderRecentWallpapersGrid() {
    const grid = document.getElementById('recent-wallpapers-grid');
    if (!grid) return;
    grid.innerHTML = '';

    recentWallpapers.forEach((wp) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'win11-thumb-tile';
      btn.title = wp.title || 'Wallpaper';
      btn.dataset.val = wp.value;

      const bgStyle = wp.value.startsWith('linear-gradient') || wp.value.startsWith('radial-gradient')
        ? wp.value
        : `url("${wp.value}")`;
      btn.style.backgroundImage = bgStyle;

      if (currentWallpaper === wp.value) {
        btn.classList.add('active');
      }

      btn.addEventListener('click', () => {
        applyCustomWallpaper(wp.value, { save: true });
        grid.querySelectorAll('.win11-thumb-tile').forEach(t => t.classList.remove('active'));
        btn.classList.add('active');
      });

      grid.appendChild(btn);
    });
  }

  /**
   * Start / Resume Slideshow
   */
  function startSlideshow(persist = true) {
    stopSlideshowTimer(false);
    if (!slideshowImages || slideshowImages.length === 0) return;

    if (slideshowIndex >= slideshowImages.length) slideshowIndex = 0;
    const currentImg = slideshowImages[slideshowIndex];

    if (persist && typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({
        slideshowActive: true,
        slideshowIndex,
        slideshowInterval,
        slideshowShuffle,
        slideshowAlbumName,
        slideshowImages
      });
    }

    if (currentImg) {
      applyCustomWallpaper(currentImg, {
        save: persist,
        isSlideshowStep: true,
        addToRecent: false,
        activateTheme: persist
      });
      highlightActiveSlideshowThumb(slideshowIndex);
    }

    const intervalMs = Math.max(1, slideshowInterval) * 60 * 1000;
    slideshowTimer = setInterval(() => {
      stepSlideshow(1);
    }, intervalMs);
  }

  /**
   * Stop Slideshow timer
   */
  function stopSlideshowTimer(persist = true) {
    if (slideshowTimer) {
      clearInterval(slideshowTimer);
      slideshowTimer = null;
    }
    if (persist && typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ slideshowActive: false });
    }
  }

  /**
   * Step Slideshow forward / backward
   */
  function stepSlideshow(direction = 1) {
    if (!slideshowImages || slideshowImages.length === 0) return;
    if (slideshowImages.length === 1) {
      slideshowIndex = 0;
    } else if (slideshowShuffle) {
      let nextIdx = Math.floor(Math.random() * slideshowImages.length);
      if (nextIdx === slideshowIndex) {
        nextIdx = (slideshowIndex + 1) % slideshowImages.length;
      }
      slideshowIndex = nextIdx;
    } else {
      slideshowIndex = (slideshowIndex + direction + slideshowImages.length) % slideshowImages.length;
    }

    const nextImg = slideshowImages[slideshowIndex];
    if (nextImg) {
      applyCustomWallpaper(nextImg, {
        save: true,
        isSlideshowStep: true,
        addToRecent: false
      });
      highlightActiveSlideshowThumb(slideshowIndex);
    }
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ slideshowIndex });
    }
  }

  function highlightActiveSlideshowThumb(index) {
    const strip = document.getElementById('slideshow-thumbs-strip');
    if (!strip) return;
    strip.querySelectorAll('.win11-strip-thumb').forEach((t, i) => {
      t.classList.toggle('active', i === index);
    });
  }

  /**
   * Render Slideshow thumbnails strip
   */
  function renderSlideshowThumbsStrip() {
    const strip = document.getElementById('slideshow-thumbs-strip');
    if (!strip) return;
    strip.innerHTML = '';
    if (!slideshowImages || slideshowImages.length === 0) {
      strip.style.display = 'none';
      return;
    }
    strip.style.display = 'flex';

    slideshowImages.forEach((imgUrl, idx) => {
      const thumb = document.createElement('div');
      thumb.className = 'win11-strip-thumb' + (idx === slideshowIndex ? ' active' : '');
      thumb.title = `Photo ${idx + 1}`;
      thumb.style.backgroundImage = `url("${imgUrl}")`;
      thumb.addEventListener('click', () => {
        slideshowIndex = idx;
        applyCustomWallpaper(imgUrl, { save: true, isSlideshowStep: true, addToRecent: false });
        highlightActiveSlideshowThumb(idx);
      });
      strip.appendChild(thumb);
    });
  }

  /**
   * Apply custom background image/gradient to the extension
   */
  function applyCustomWallpaper(bgValue, options = {}) {
    if (!bgValue) {
      removeCustomWallpaper(options.save !== false, { keepTheme: options.activateTheme === false });
      return;
    }

    const shouldSave = options.save !== false;
    currentWallpaper = bgValue;

    const thumbVal = formatBgCssValue(bgValue);
    document.documentElement.style.setProperty('--glass-thumb-bg', thumbVal);
    document.documentElement.style.setProperty('--custom-bg-image', thumbVal);

    const bgLayer = document.getElementById('custom-bg-layer');
    if (bgLayer) {
      bgLayer.style.setProperty('--custom-bg-image', thumbVal);
      bgLayer.style.display = '';
    }

    applyWallpaperFit(options.fit || currentFit, false);
    if (options.rotate !== undefined) {
      applyWallpaperRotation(options.rotate, false);
    } else {
      updateRotatedBgDimensions(currentRotate);
    }

    document.documentElement.classList.add('has-custom-bg');
    if (document.body) {
      document.body.classList.add('has-custom-bg');
    }

    const rootStyle = getComputedStyle(document.documentElement);
    const currBlur = parseInt(rootStyle.getPropertyValue('--glass-blur'), 10) || 9;
    const currTint = Math.round(parseFloat(rootStyle.getPropertyValue('--glass-tint-op')) * 100) || 40;
    const style = options.style || 'frosted';

    const blur = options.blur !== undefined ? options.blur : currBlur;
    const tint = options.tint !== undefined ? options.tint : currTint;
    if (options.blur !== undefined) {
      document.documentElement.style.setProperty('--glass-blur', `${blur}px`);
    }
    if (options.tint !== undefined) {
      document.documentElement.style.setProperty('--glass-tint-op', `${tint / 100}`);
    }

    // Add to recent wallpapers if not a temporary step or preset
    if (!options.isSlideshowStep && options.addToRecent !== false) {
      pushToRecentWallpapers(bgValue, options.title || 'Custom Photo', shouldSave);
    }

    // Update Preferences UI state if open
    updateWallpaperPrefUi(bgValue, { blur, tint, style, fit: currentFit });

    // Mirror localStorage immediately when explicitly saving or syncing from storage
    if (shouldSave || options.syncLocal) {
      syncLocalBgStorage(bgValue);
    }

    // Persist BEFORE calling setAppTheme / broadcasting so other windows always see the new bgValue
    if (shouldSave) {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({
          customBgImage: bgValue,
          customBgBlur: blur,
          customBgTint: tint,
          customBgStyle: style,
          customBgFit: currentFit,
          customBgRotate: currentRotate
        });
      }
      broadcastWallpaperEvent({
        type: 'WALLPAPER_CHANGED',
        bgValue,
        blur,
        tint,
        style,
        fit: currentFit,
        rotate: currentRotate,
        recentWallpapers,
        bgPersonalizeMode: currentPersonalizeMode,
        slideshowIndex,
        activateTheme: options.activateTheme !== false
      });
    }

    // Auto-switch to glass theme if activated interactively
    if (options.activateTheme !== false && typeof window.setAppTheme === 'function') {
      const currentMode = document.documentElement.getAttribute('data-theme');
      if (currentMode !== 'glass') {
        window.setAppTheme('glass', shouldSave);
      }
    }
  }

  /**
   * Remove custom background and restore solid theme
   */
  function removeCustomWallpaper(save = true, options = {}) {
    currentWallpaper = '';
    stopSlideshowTimer(save);

    const bgLayer = document.getElementById('custom-bg-layer');
    if (bgLayer) {
      bgLayer.style.removeProperty('--custom-bg-image');
      bgLayer.style.display = 'none';
    }

    document.documentElement.style.removeProperty('--glass-thumb-bg');
    document.documentElement.style.removeProperty('--custom-bg-image');
    document.documentElement.classList.remove('has-custom-bg');
    if (document.body) {
      document.body.classList.remove('has-custom-bg');
    }

    updateWallpaperPrefUi('', {});

    syncLocalBgStorage('');

    if (save) {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({
          customBgImage: '',
          customBgStyle: 'off',
          slideshowActive: false
        });
      }
      broadcastWallpaperEvent({ type: 'WALLPAPER_REMOVED' });
    }

    if (!options.keepTheme && typeof window.setAppTheme === 'function' && document.documentElement.getAttribute('data-theme') === 'glass') {
      window.setAppTheme('dark', save);
    }
  }

  /**
   * Sync visual state in Preferences UI
   */
  function updateWallpaperPrefUi(bgValue, settings = {}) {
    const badge = document.getElementById('pref-wallpaper-badge');
    const previewWrap = document.getElementById('wallpaper-preview-wrap');
    const previewScreen = document.getElementById('win11-preview-screen');
    const btnRemove = document.getElementById('btn-remove-custom-bg');
    const urlInput = document.getElementById('input-custom-bg-url');
    const selFit = document.getElementById('sel-wallpaper-fit');
    const selFitSlide = document.getElementById('sel-wallpaper-fit-slideshow');
    const selMode = document.getElementById('sel-bg-personalize-mode');
    const albumNameEl = document.getElementById('slideshow-album-name');

    const hasBg = Boolean(bgValue);

    if (badge) {
      badge.textContent = hasBg ? (currentPersonalizeMode === 'slideshow' ? 'SLIDESHOW' : 'PICTURE') : 'SOLID (OFF)';
      badge.className = hasBg ? 'pref-badge pref-badge-active' : 'pref-badge pref-badge-subtle';
    }
    if (btnRemove) {
      btnRemove.style.display = hasBg ? 'inline-block' : 'none';
    }
    if (previewWrap) {
      previewWrap.style.display = hasBg ? 'block' : 'none';
    }
    if (previewScreen && hasBg) {
      const thumbVal = formatBgCssValue(bgValue);
      previewScreen.style.setProperty('--custom-bg-image', thumbVal);
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => updateRotatedBgDimensions(currentRotate));
      }
    } else if (previewScreen) {
      previewScreen.style.removeProperty('--custom-bg-image');
    }
    if (urlInput && !hasBg) {
      urlInput.value = '';
    }
    if (selFit && settings.fit) {
      selFit.value = settings.fit;
    }
    if (selFitSlide && settings.fit) {
      selFitSlide.value = settings.fit;
    }
    if (selMode) {
      selMode.value = currentPersonalizeMode;
    }
    if (albumNameEl && slideshowAlbumName) {
      albumNameEl.textContent = `${slideshowAlbumName} (${slideshowImages.length} photos)`;
    }

    renderRecentWallpapersGrid();
    renderSlideshowThumbsStrip();
  }

  /**
   * Initialize event handlers in Preferences tab
   */
  function initWallpaperControls() {
    // 1. Mode Select (Picture vs Slideshow)
    const selMode = document.getElementById('sel-bg-personalize-mode');
    if (selMode && !selMode._hasListener) {
      selMode._hasListener = true;
      selMode.addEventListener('change', () => {
        currentPersonalizeMode = selMode.value;
        const picPanel = document.getElementById('win11-picture-panel');
        const slidePanel = document.getElementById('win11-slideshow-panel');
        if (picPanel) picPanel.style.display = currentPersonalizeMode === 'picture' ? '' : 'none';
        if (slidePanel) slidePanel.style.display = currentPersonalizeMode === 'slideshow' ? '' : 'none';

        if (currentPersonalizeMode === 'slideshow') {
          startSlideshow();
        } else {
          stopSlideshowTimer();
          if (recentWallpapers.length > 0) {
            applyCustomWallpaper(recentWallpapers[0].value, { save: true });
          }
        }
        const badge = document.getElementById('pref-wallpaper-badge');
        if (badge && currentWallpaper) {
          badge.textContent = currentPersonalizeMode === 'slideshow' ? 'SLIDESHOW' : 'PICTURE';
        }
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          chrome.storage.local.set({ bgPersonalizeMode: currentPersonalizeMode });
        }
        broadcastWallpaperEvent({ type: 'WALLPAPER_MODE_CHANGED', bgPersonalizeMode: currentPersonalizeMode });
      });
    }

    // 2. File Upload (Single Photo)
    const fileInput = document.getElementById('input-custom-bg-file');
    if (fileInput && !fileInput._hasListener) {
      fileInput._hasListener = true;
      fileInput.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const dataUrl = await compressUploadedImage(file);
          applyCustomWallpaper(dataUrl, { title: file.name || 'Photo' });
        } catch (err) {
          alert(err.message || 'Error processing image.');
        } finally {
          fileInput.value = '';
        }
      });
    }

    // 3. Slideshow Folder Upload
    const folderInput = document.getElementById('input-slideshow-folder');
    if (folderInput && !folderInput._hasListener) {
      folderInput._hasListener = true;
      folderInput.addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []);
        const imgFiles = files.filter(f => f.type.startsWith('image/') || /\\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(f.name));
        if (imgFiles.length === 0) {
          alert('No image files found in the selected folder.');
          return;
        }
        const folderName = imgFiles[0].webkitRelativePath ? imgFiles[0].webkitRelativePath.split('/')[0] : 'Wallpaper Folder';
        slideshowAlbumName = folderName;

        const albumNameEl = document.getElementById('slideshow-album-name');
        if (albumNameEl) albumNameEl.textContent = `Loading ${imgFiles.length} photos...`;

        const selectedFiles = imgFiles.slice(0, 25);
        const dataUrls = [];
        for (const file of selectedFiles) {
          try {
            const url = await compressUploadedImage(file, 1600, 900);
            dataUrls.push(url);
          } catch (err) {}
        }

        if (dataUrls.length > 0) {
          slideshowImages = dataUrls;
          slideshowIndex = 0;
          if (albumNameEl) albumNameEl.textContent = `${folderName} (${dataUrls.length} photos)`;
          renderSlideshowThumbsStrip();
          startSlideshow();
        }
        folderInput.value = '';
      });
    }

    // 4. Slideshow Multi-Files Upload
    const filesInput = document.getElementById('input-slideshow-files');
    if (filesInput && !filesInput._hasListener) {
      filesInput._hasListener = true;
      filesInput.addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []);
        const imgFiles = files.filter(f => f.type.startsWith('image/') || /\\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(f.name));
        if (imgFiles.length === 0) return;
        slideshowAlbumName = 'Selected Photos';
        const albumNameEl = document.getElementById('slideshow-album-name');
        if (albumNameEl) albumNameEl.textContent = `Loading ${imgFiles.length} photos...`;

        const selectedFiles = imgFiles.slice(0, 25);
        const dataUrls = [];
        for (const file of selectedFiles) {
          try {
            const url = await compressUploadedImage(file, 1600, 900);
            dataUrls.push(url);
          } catch (err) {}
        }
        if (dataUrls.length > 0) {
          slideshowImages = dataUrls;
          slideshowIndex = 0;
          if (albumNameEl) albumNameEl.textContent = `Selected Photos (${dataUrls.length} photos)`;
          renderSlideshowThumbsStrip();
          startSlideshow();
        }
        filesInput.value = '';
      });
    }

    // 5. Slideshow Interval Select
    const selInterval = document.getElementById('sel-slideshow-interval');
    if (selInterval && !selInterval._hasListener) {
      selInterval._hasListener = true;
      selInterval.addEventListener('change', () => {
        slideshowInterval = parseInt(selInterval.value, 10) || 30;
        if (currentPersonalizeMode === 'slideshow') startSlideshow();
      });
    }

    // 6. Slideshow Shuffle Toggle
    const chkShuffle = document.getElementById('chk-slideshow-shuffle');
    if (chkShuffle && !chkShuffle._hasListener) {
      chkShuffle._hasListener = true;
      chkShuffle.addEventListener('change', () => {
        slideshowShuffle = chkShuffle.checked;
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          chrome.storage.local.set({ slideshowShuffle });
        }
      });
    }

    // 7. Slideshow Manual Step (Prev / Next)
    const btnPrev = document.getElementById('btn-slideshow-prev');
    if (btnPrev && !btnPrev._hasListener) {
      btnPrev._hasListener = true;
      btnPrev.addEventListener('click', () => stepSlideshow(-1));
    }
    const btnNext = document.getElementById('btn-slideshow-next');
    if (btnNext && !btnNext._hasListener) {
      btnNext._hasListener = true;
      btnNext.addEventListener('click', () => stepSlideshow(1));
    }

    // 8. Fit Selects (Picture & Slideshow)
    [document.getElementById('sel-wallpaper-fit'), document.getElementById('sel-wallpaper-fit-slideshow')].forEach(sel => {
      if (sel && !sel._hasListener) {
        sel._hasListener = true;
        sel.addEventListener('change', () => {
          applyWallpaperFit(sel.value);
        });
      }
    });

    // 9. URL Input
    const btnApplyUrl = document.getElementById('btn-apply-bg-url');
    const inputUrl = document.getElementById('input-custom-bg-url');
    if (btnApplyUrl && inputUrl && !btnApplyUrl._hasListener) {
      btnApplyUrl._hasListener = true;
      btnApplyUrl.addEventListener('click', () => {
        const url = inputUrl.value.trim();
        if (!url) return;
        applyCustomWallpaper(url, { title: 'Web Image' });
      });
    }

    // 10. Remove Button
    const btnRemove = document.getElementById('btn-remove-custom-bg');
    if (btnRemove && !btnRemove._hasListener) {
      btnRemove._hasListener = true;
      btnRemove.addEventListener('click', () => {
        if (!document.documentElement.classList.contains('has-custom-bg')) return;
        removeCustomWallpaper(true);
      });
    }

    // 11. Wallpaper Rotation Controls (-90°, +90°, Reset)
    const btnRotateLeft = document.getElementById('btn-bg-rotate-left');
    if (btnRotateLeft && !btnRotateLeft._hasListener) {
      btnRotateLeft._hasListener = true;
      btnRotateLeft.addEventListener('click', () => stepWallpaperRotation(-90));
    }
    const btnRotateRight = document.getElementById('btn-bg-rotate-right');
    if (btnRotateRight && !btnRotateRight._hasListener) {
      btnRotateRight._hasListener = true;
      btnRotateRight.addEventListener('click', () => stepWallpaperRotation(90));
    }
    const btnRotateReset = document.getElementById('btn-bg-rotate-reset');
    if (btnRotateReset && !btnRotateReset._hasListener) {
      btnRotateReset._hasListener = true;
      btnRotateReset.addEventListener('click', () => applyWallpaperRotation(0, true));
    }

    if (!window._lgRotateResizeBound) {
      window._lgRotateResizeBound = true;
      window.addEventListener('resize', () => updateRotatedBgDimensions(currentRotate));
      if (typeof ResizeObserver !== 'undefined') {
        const rotRo = new ResizeObserver(() => updateRotatedBgDimensions(currentRotate));
        const bgEl = document.getElementById('custom-bg-layer');
        const prevEl = document.getElementById('win11-preview-screen');
        if (bgEl) rotRo.observe(bgEl);
        if (prevEl) rotRo.observe(prevEl);
      }
    }

    // Render Recent Wallpapers on init
    renderRecentWallpapersGrid();
  }

  /**
   * Load and apply saved wallpaper configuration on startup
   */
  function loadSavedCustomWallpaper() {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(
        [
          'customBgImage',
          'customBgBlur',
          'customBgTint',
          'customBgStyle',
          'customBgFit',
          'customBgRotate',
          'bgPersonalizeMode',
          'recentWallpapers',
          'slideshowActive',
          'slideshowImages',
          'slideshowAlbumName',
          'slideshowInterval',
          'slideshowShuffle',
          'slideshowIndex',
          'appTheme'
        ],
        (res) => {
          if (!res) return;

          if (res.recentWallpapers && Array.isArray(res.recentWallpapers) && res.recentWallpapers.length > 0) {
            recentWallpapers = res.recentWallpapers;
          }
          if (res.customBgFit) {
            currentFit = res.customBgFit;
          }
          if (res.customBgRotate !== undefined) {
            applyWallpaperRotation(res.customBgRotate, false);
          } else {
            try {
              const localRot = localStorage.getItem('spectrum_custom_bg_rotate');
              if (localRot !== null) applyWallpaperRotation(localRot, false);
            } catch (e) {}
          }
          if (res.bgPersonalizeMode) {
            currentPersonalizeMode = res.bgPersonalizeMode;
          }
          if (res.slideshowInterval) {
            slideshowInterval = res.slideshowInterval;
          }
          if (res.slideshowShuffle !== undefined) {
            slideshowShuffle = res.slideshowShuffle;
          }
          if (res.slideshowAlbumName) {
            slideshowAlbumName = res.slideshowAlbumName;
          }
          if (res.slideshowImages && Array.isArray(res.slideshowImages)) {
            slideshowImages = res.slideshowImages;
          }
          if (res.slideshowIndex !== undefined) {
            slideshowIndex = res.slideshowIndex;
          }

          const picPanel = document.getElementById('win11-picture-panel');
          const slidePanel = document.getElementById('win11-slideshow-panel');
          if (picPanel) picPanel.style.display = currentPersonalizeMode === 'picture' ? '' : 'none';
          if (slidePanel) slidePanel.style.display = currentPersonalizeMode === 'slideshow' ? '' : 'none';

          const chkShuffle = document.getElementById('chk-slideshow-shuffle');
          if (chkShuffle) chkShuffle.checked = slideshowShuffle;
          const selInterval = document.getElementById('sel-slideshow-interval');
          if (selInterval) selInterval.value = String(slideshowInterval);

          let savedBg = res.customBgImage;
          if (!savedBg && recentWallpapers.length > 0) {
            savedBg = recentWallpapers[0].value;
          }

          if (savedBg) {
            // Check if savedBg is in recentWallpapers
            if (!recentWallpapers.some(w => w.value === savedBg)) {
              recentWallpapers.unshift({
                id: 'saved-' + Date.now(),
                title: 'Current Wallpaper',
                value: savedBg
              });
              if (recentWallpapers.length > 5) recentWallpapers = recentWallpapers.slice(0, 5);
            }

            let savedTint = res.customBgTint !== undefined ? res.customBgTint : 28;
            if (savedTint >= 70) savedTint = 28;

            const activeMode = document.documentElement.getAttribute('data-theme') || res.appTheme;
            if (activeMode === 'glass') {
              applyCustomWallpaper(savedBg, {
                fit: currentFit,
                activateTheme: false,
                save: false,
                addToRecent: false
              });
            } else {
              updateWallpaperPrefUi(savedBg, {
                blur: res.customBgBlur || 18,
                tint: savedTint,
                style: res.customBgStyle || 'liquid',
                fit: currentFit,
                mode: currentPersonalizeMode
              });
            }

            if (currentPersonalizeMode === 'slideshow' && res.slideshowActive !== false && slideshowImages.length > 0) {
              startSlideshow(false);
            }
          } else {
            renderRecentWallpapersGrid();
          }
        }
      );
    } else {
      try {
        const saved = localStorage.getItem('spectrum_custom_bg');
        if (saved) {
          applyCustomWallpaper(saved, { activateTheme: false, save: false });
        } else {
          renderRecentWallpapersGrid();
        }
      } catch (e) {
        renderRecentWallpapersGrid();
      }
    }
  }

  function applyExternalWallpaperState(state = {}) {
    if (!state || typeof state !== 'object') return;

    if (Array.isArray(state.recentWallpapers) && state.recentWallpapers.length > 0) {
      recentWallpapers = state.recentWallpapers;
      renderRecentWallpapersGrid();
    }
    if (state.bgPersonalizeMode) {
      currentPersonalizeMode = state.bgPersonalizeMode;
      const picPanel = document.getElementById('win11-picture-panel');
      const slidePanel = document.getElementById('win11-slideshow-panel');
      if (picPanel) picPanel.style.display = currentPersonalizeMode === 'picture' ? '' : 'none';
      if (slidePanel) slidePanel.style.display = currentPersonalizeMode === 'slideshow' ? '' : 'none';
      const selMode = document.getElementById('sel-bg-personalize-mode');
      if (selMode && selMode.value !== currentPersonalizeMode) selMode.value = currentPersonalizeMode;
    }
    if (state.slideshowInterval !== undefined) {
      slideshowInterval = parseInt(state.slideshowInterval, 10) || 30;
      const selInterval = document.getElementById('sel-slideshow-interval');
      if (selInterval) selInterval.value = String(slideshowInterval);
    }
    if (state.slideshowShuffle !== undefined) {
      slideshowShuffle = Boolean(state.slideshowShuffle);
      const chkShuffle = document.getElementById('chk-slideshow-shuffle');
      if (chkShuffle) chkShuffle.checked = slideshowShuffle;
    }
    if (state.slideshowAlbumName !== undefined) {
      slideshowAlbumName = state.slideshowAlbumName || 'No album selected';
    }
    if (Array.isArray(state.slideshowImages)) {
      slideshowImages = state.slideshowImages;
      renderSlideshowThumbsStrip();
    }
    if (state.slideshowIndex !== undefined) {
      slideshowIndex = Number(state.slideshowIndex) || 0;
      highlightActiveSlideshowThumb(slideshowIndex);
    }

    const fitVal = state.fit !== undefined ? state.fit : state.customBgFit;
    if (fitVal) {
      applyWallpaperFit(fitVal, false);
    }

    const rotVal = state.rotate !== undefined ? state.rotate : state.customBgRotate;
    if (rotVal !== undefined) {
      applyWallpaperRotation(rotVal, false);
    }

    const hasBgKey = ('bgValue' in state) || ('customBgImage' in state);
    if (!hasBgKey) return;

    const bgVal = ('bgValue' in state) ? (state.bgValue || '') : (state.customBgImage || '');
    if (!bgVal) {
      removeCustomWallpaper(false, { keepTheme: true });
      const currTheme = document.documentElement.getAttribute('data-theme');
      if (state.appTheme && state.appTheme !== currTheme && typeof window.setAppTheme === 'function') {
        window.setAppTheme(state.appTheme, false);
      } else if (!state.appTheme && currTheme === 'glass' && typeof window.setAppTheme === 'function') {
        window.setAppTheme('dark', false);
      }
      return;
    }

    syncLocalBgStorage(bgVal);
    const currDomTheme = document.documentElement.getAttribute('data-theme');
    const wantsGlass = state.activateTheme === true || state.appTheme === 'glass' || currDomTheme === 'glass';

    if (wantsGlass) {
      if (currDomTheme !== 'glass' && typeof window.setAppTheme === 'function') {
        window.setAppTheme('glass', false);
      }
      applyCustomWallpaper(bgVal, {
        save: false,
        syncLocal: true,
        activateTheme: false,
        addToRecent: false,
        fit: fitVal || currentFit,
        blur: state.blur !== undefined ? state.blur : state.customBgBlur,
        tint: state.tint !== undefined ? state.tint : state.customBgTint,
        style: state.style || state.customBgStyle
      });
    } else {
      currentWallpaper = bgVal;
      document.documentElement.style.setProperty('--glass-thumb-bg', formatBgCssValue(bgVal));
      updateWallpaperPrefUi(bgVal, {
        fit: fitVal || currentFit,
        blur: state.blur !== undefined ? state.blur : state.customBgBlur,
        tint: state.tint !== undefined ? state.tint : state.customBgTint,
        style: state.style || state.customBgStyle
      });
    }
  }

  function syncWallpaperFromStorage() {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(
        [
          'customBgImage',
          'customBgFit',
          'customBgRotate',
          'customBgBlur',
          'customBgTint',
          'customBgStyle',
          'bgPersonalizeMode',
          'recentWallpapers',
          'slideshowImages',
          'slideshowAlbumName',
          'slideshowInterval',
          'slideshowShuffle',
          'slideshowIndex',
          'appTheme'
        ],
        (res) => {
          if (!res) return;
          applyExternalWallpaperState(res);
        }
      );
    } else {
      try {
        const bgVal = localStorage.getItem('spectrum_custom_bg') || '';
        const rotVal = localStorage.getItem('spectrum_custom_bg_rotate');
        const appTheme = localStorage.getItem('spectrum_theme') || undefined;
        applyExternalWallpaperState({
          customBgImage: bgVal,
          customBgRotate: rotVal !== null ? Number(rotVal) : undefined,
          appTheme
        });
      } catch (e) {}
    }
  }

  function initCrossWindowWallpaperSync() {
    if (window._lgCrossSyncBound) return;
    window._lgCrossSyncBound = true;

    const handleMsg = (msg) => {
      if (!msg || msg.sourceId === INSTANCE_ID) return;
      if (msg.type === 'WALLPAPER_CHANGED') {
        applyExternalWallpaperState(msg);
      } else if (msg.type === 'WALLPAPER_REMOVED') {
        applyExternalWallpaperState({ bgValue: '', appTheme: 'dark' });
      } else if (msg.type === 'WALLPAPER_FIT_CHANGED') {
        applyExternalWallpaperState({ fit: msg.fit });
      } else if (msg.type === 'WALLPAPER_ROTATE_CHANGED') {
        applyExternalWallpaperState({ rotate: msg.rotate });
      } else if (msg.type === 'WALLPAPER_MODE_CHANGED') {
        applyExternalWallpaperState({ bgPersonalizeMode: msg.bgPersonalizeMode });
      }
    };

    if (wallpaperChannel) {
      wallpaperChannel.addEventListener('message', (ev) => handleMsg(ev.data));
    }

    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((msg) => handleMsg(msg));
    }

    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      const WATCH_KEYS = [
        'customBgImage',
        'customBgFit',
        'customBgRotate',
        'customBgBlur',
        'customBgTint',
        'customBgStyle',
        'recentWallpapers',
        'bgPersonalizeMode',
        'slideshowImages',
        'slideshowAlbumName',
        'slideshowIndex',
        'slideshowInterval',
        'slideshowShuffle',
        'appTheme'
      ];
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local') return;
        const patch = {};
        let touched = false;
        for (const key of WATCH_KEYS) {
          if (Object.prototype.hasOwnProperty.call(changes, key)) {
            patch[key] = changes[key].newValue;
            touched = true;
          }
        }
        if (touched) {
          applyExternalWallpaperState(patch);
        }
      });
    }

    window.addEventListener('storage', (e) => {
      if (e.key === 'spectrum_custom_bg') {
        const nextBg = e.newValue || '';
        let nextTheme;
        try { nextTheme = localStorage.getItem('spectrum_theme') || undefined; } catch (err) {}
        applyExternalWallpaperState({ customBgImage: nextBg, appTheme: nextTheme });
      } else if (e.key === 'spectrum_custom_bg_rotate') {
        applyExternalWallpaperState({ customBgRotate: e.newValue !== null ? Number(e.newValue) : 0 });
      }
    });

    let lastFocusSync = 0;
    const onFocusOrVisible = () => {
      const now = Date.now();
      if (now - lastFocusSync < 250) return;
      lastFocusSync = now;
      syncWallpaperFromStorage();
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') onFocusOrVisible();
    });
    window.addEventListener('focus', onFocusOrVisible);
  }

  // Export module on window
  window.LiquidGlass = {
    applyCustomWallpaper,
    removeCustomWallpaper,
    initWallpaperControls,
    loadSavedCustomWallpaper,
    syncWallpaperFromStorage,
    compressUploadedImage,
    updateSvgLiquidGlassFilter,
    applyWallpaperFit,
    applyWallpaperRotation,
    stepWallpaperRotation,
    startSlideshow,
    stopSlideshowTimer,
    stepSlideshow
  };

  // Auto-init on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      loadSavedCustomWallpaper();
      initWallpaperControls();
      initCrossWindowWallpaperSync();
    });
  } else {
    loadSavedCustomWallpaper();
    initWallpaperControls();
    initCrossWindowWallpaperSync();
  }

})(window, document)
