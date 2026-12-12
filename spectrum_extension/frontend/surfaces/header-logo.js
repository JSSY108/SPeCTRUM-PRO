// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.


  // ZIP Downloader Execution modularized to ./modules/materials.js

  // ========================================================================
  // Header Brand Logo: Sync & Realtime Geometry
  // ========================================================================
  function initHeaderBrandLogo() {
    const DEFAULT_LOGO_GEOMETRY = {
      apex: { x: 100, y: 36.4 },
      baseL: { x: 32.7, y: 149.5 },
      baseR: { x: 167.3, y: 149.5 },
      incStart: { x: 0, y: 140.8 },
      incEnd: { x: 50.1, y: 122.3 },
      incW1: 1.2,
      incW2: 4.8,
      sRkneeOut: { x: 100.7, y: 105.4 },
      sLkneeOut: { x: 75.6, y: 87.4 },
      sExitTop: { x: 122.4, y: 71.1 },
      sExitBot: { x: 123.7, y: 78.2 },
      sLkneeIn: { x: 98.6, y: 91.1 },
      sRkneeIn: { x: 129.9, y: 111.6 },
      sStroke: 2.3,
      triStroke: 2.0,
      ray1Tip: { x: 200, y: 39.5 },
      r1W1: 2.2, r1W2: 0.8,
      ray2Tip: { x: 200, y: 51.3 },
      r2W1: 2.6, r2W2: 0.9,
      ray3Tip: { x: 200, y: 64.0 },
      r3W1: 3.0, r3W2: 0.9
    };
    function applySyncedLogoGeometry(savedData) {
      if (!savedData) return;
      const svgList = document.querySelectorAll('.header-brand-logo-svg');
      if (!svgList.length) return;

      function calcBeam(x1, y1, x2, y2, w1, w2) {
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const dx = -Math.sin(angle);
        const dy = Math.cos(angle);
        const p1a = [x1 + dx * w1 / 2, y1 + dy * w1 / 2];
        const p1b = [x1 - dx * w1 / 2, y1 - dy * w1 / 2];
        const p2b = [x2 - dx * w2 / 2, y2 - dy * w2 / 2];
        const p2a = [x2 + dx * w2 / 2, y2 + dy * w2 / 2];
        return `${p1a[0].toFixed(1)},${p1a[1].toFixed(1)} ${p2a[0].toFixed(1)},${p2a[1].toFixed(1)} ${p2b[0].toFixed(1)},${p2b[1].toFixed(1)} ${p1b[0].toFixed(1)},${p1b[1].toFixed(1)}`;
      }

      svgList.forEach(svgEl => {
        // Triangle
        if (savedData.apex && savedData.baseL && savedData.baseR) {
          const tri = svgEl.querySelector('.art-tri');
          if (tri) {
            tri.setAttribute('points', `${savedData.apex.x},${savedData.apex.y} ${savedData.baseL.x},${savedData.baseL.y} ${savedData.baseR.x},${savedData.baseR.y}`);
            if (savedData.triStroke) tri.setAttribute('stroke-width', savedData.triStroke);
          }
          const subline = svgEl.querySelector('.art-subline');
          if (subline) {
            subline.setAttribute('x1', savedData.baseL.x + 3);
            subline.setAttribute('y1', savedData.baseL.y - 3.6);
            subline.setAttribute('x2', savedData.baseR.x - 3);
            subline.setAttribute('y2', savedData.baseR.y - 3.6);
          }
        }

        // 1. Incident beam & spark
        if (savedData.incStart && savedData.incEnd) {
          const inc = svgEl.querySelector('.art-beam-incident');
          if (inc) inc.setAttribute('points', calcBeam(savedData.incStart.x, savedData.incStart.y, savedData.incEnd.x, savedData.incEnd.y, savedData.incW1 || 1.0, savedData.incW2 || 4.8));
          const flash = svgEl.querySelector('.flash-spark');
          if (flash) {
            flash.setAttribute('cx', savedData.incEnd.x);
            flash.setAttribute('cy', savedData.incEnd.y);
          }
        }

        // 2. Twin synchronous S-Core tracks
        if (savedData.incEnd && savedData.sRkneeOut && savedData.sLkneeOut && savedData.sExitTop) {
          const incEndTopY = (savedData.incEnd.y - (savedData.incW2 || 4.8) / 3).toFixed(1);
          const incEndBotY = (savedData.incEnd.y + (savedData.incW2 || 4.8) / 3).toFixed(1);

          const topTrack = svgEl.querySelector('.laser-score-top');
          if (topTrack) {
            topTrack.setAttribute('d', `M ${savedData.incEnd.x} ${incEndTopY} L ${savedData.sRkneeOut.x} ${savedData.sRkneeOut.y} L ${savedData.sLkneeOut.x} ${savedData.sLkneeOut.y} L ${savedData.sExitTop.x} ${savedData.sExitTop.y}`);
            if (savedData.sStroke) topTrack.setAttribute('stroke-width', savedData.sStroke);
          }

          const botTrack = svgEl.querySelector('.laser-score-bot');
          if (botTrack && savedData.sRkneeIn && savedData.sLkneeIn && savedData.sExitBot) {
            botTrack.setAttribute('d', `M ${savedData.incEnd.x} ${incEndBotY} L ${savedData.sRkneeIn.x} ${savedData.sRkneeIn.y} L ${savedData.sLkneeIn.x} ${savedData.sLkneeIn.y} L ${savedData.sExitBot.x} ${savedData.sExitBot.y}`);
            if (savedData.sStroke) botTrack.setAttribute('stroke-width', savedData.sStroke);
          }

          const exitCap = svgEl.querySelector('.cap-score-exit');
          if (exitCap && savedData.sExitBot) {
            exitCap.setAttribute('x1', savedData.sExitTop.x);
            exitCap.setAttribute('y1', savedData.sExitTop.y);
            exitCap.setAttribute('x2', savedData.sExitBot.x);
            exitCap.setAttribute('y2', savedData.sExitBot.y);
            if (savedData.sStroke) exitCap.setAttribute('stroke-width', savedData.sStroke);
          }

          // Polygon for static / settled mode
          const poly = svgEl.querySelector('.art-score-poly');
          if (poly && savedData.sExitBot && savedData.sLkneeIn && savedData.sRkneeIn) {
            const pts = [
              `${savedData.incEnd.x},${incEndTopY}`,
              `${savedData.sRkneeOut.x},${savedData.sRkneeOut.y}`,
              `${savedData.sLkneeOut.x},${savedData.sLkneeOut.y}`,
              `${savedData.sExitTop.x},${savedData.sExitTop.y}`,
              `${savedData.sExitBot.x},${savedData.sExitBot.y}`,
              `${savedData.sLkneeIn.x},${savedData.sLkneeIn.y}`,
              `${savedData.sRkneeIn.x},${savedData.sRkneeIn.y}`,
              `${savedData.incEnd.x},${incEndBotY}`
            ].join(' ');
            poly.setAttribute('points', pts);
            if (savedData.sStroke) poly.setAttribute('stroke-width', savedData.sStroke);
          }
        }

        // 3. Outgoing rays
        if (savedData.sExitTop && savedData.ray1Tip && savedData.ray2Tip && savedData.ray3Tip) {
          const r1 = svgEl.querySelector('.art-beam-ray1');
          if (r1) r1.setAttribute('points', calcBeam(savedData.sExitTop.x, savedData.sExitTop.y, savedData.ray1Tip.x, savedData.ray1Tip.y, savedData.r1W1 || 2.2, savedData.r1W2 || 0.8));
          const r2 = svgEl.querySelector('.art-beam-ray2');
          if (r2) r2.setAttribute('points', calcBeam(savedData.sExitTop.x + 0.5, savedData.sExitTop.y + 4.0, savedData.ray2Tip.x, savedData.ray2Tip.y, savedData.r2W1 || 2.6, savedData.r2W2 || 0.9));
          const r3 = svgEl.querySelector('.art-beam-ray3');
          if (r3) r3.setAttribute('points', calcBeam(savedData.sExitTop.x + 1.5, savedData.sExitTop.y + 8.0, savedData.ray3Tip.x, savedData.ray3Tip.y, savedData.r3W1 || 3.0, savedData.r3W2 || 0.9));
        }
      });
      if (typeof updateHeaderLogoCutouts === 'function') {
        requestAnimationFrame(updateHeaderLogoCutouts);
      }
    }

    function updateHeaderLogoCutouts() {
      const isGlass =
        document.documentElement.getAttribute('data-theme') === 'glass' ||
        (document.body && document.body.classList.contains('has-custom-bg'));

      const pairs = [
        { headerSelector: 'header.popup-header', svgSelector: '#popup-header-brand-svg' },
        { headerSelector: 'header.fulltab-top-header', svgSelector: '#fulltab-header-brand-svg' },
        { headerSelector: '#sync-cinematic-overlay', svgSelector: '#sync-hud-prism-svg' },
        { headerSelector: '#sync-cinematic-overlay .sync-cinematic-card', svgSelector: '#sync-hud-prism-svg' }
      ];

      pairs.forEach(({ headerSelector, svgSelector }) => {
        const header = document.querySelector(headerSelector);
        if (!header) return;
        if (!isGlass) {
          header.style.removeProperty('--logo-tri-cutout');
          header.style.removeProperty('--logo-s-cutout');
          return;
        }

        const svg = document.querySelector(svgSelector);
        const tri = svg ? svg.querySelector('.art-tri') : null;
        if (!svg || !tri || typeof tri.getScreenCTM !== 'function') return;

        const headerRect = header.getBoundingClientRect();
        if (headerRect.width <= 0 || headerRect.height <= 0) return;

        const ctm = tri.getScreenCTM();
        if (!ctm) return;

        const offsetX = headerRect.left + (header.clientLeft || 0);
        const offsetY = headerRect.top + (header.clientTop || 0);

        const mapPts = (polyEl, fallbackPts) => {
          const ptsAttr = ((polyEl && polyEl.getAttribute('points')) || fallbackPts).trim();
          const coords = ptsAttr
            .split(/\s+/)
            .map(p => p.split(',').map(Number))
            .filter(pair => pair.length === 2 && !isNaN(pair[0]) && !isNaN(pair[1]));
          if (coords.length < 3) return [];
          return coords.map(([x, y]) => {
            const pt = new DOMPoint(x, y).matrixTransform(ctm);
            return [
              +(pt.x - offsetX).toFixed(2),
              +(pt.y - offsetY).toFixed(2)
            ];
          });
        };

        const triPts = mapPts(tri, '100,36.4 32.7,149.5 167.3,149.5');
        if (triPts.length < 3) return;
        const [T, L, R] = triPts;

        const sPoly = svg.querySelector('.art-score-poly');
        const sPts = mapPts(sPoly, '50.1,120.7 100.7,105.4 75.6,87.4 122.4,71.1 123.7,78.2 98.6,91.1 129.9,111.6 50.1,123.9');

        const w = +(headerRect.width + 2).toFixed(2);
        const h = +(headerRect.height + 2).toFixed(2);
        // Single simple polygon with zero-width vertical bridge at apex T[0] (avoids Chromium path(evenodd) + backdrop-filter seam artifacts)
        const triCutoutVal = 'polygon(-2px -2px, ' + T[0] + 'px -2px, ' + T[0] + 'px ' + T[1] + 'px, ' + L[0] + 'px ' + L[1] + 'px, ' + R[0] + 'px ' + R[1] + 'px, ' + T[0] + 'px ' + T[1] + 'px, ' + T[0] + 'px -2px, ' + w + 'px -2px, ' + w + 'px ' + h + 'px, -2px ' + h + 'px)';
        header.style.setProperty('--logo-tri-cutout', triCutoutVal);
        if (sPts.length >= 3) {
          const sCutoutVal = 'polygon(' + sPts.map(p => p[0] + 'px ' + p[1] + 'px').join(', ') + ')';
          header.style.setProperty('--logo-s-cutout', sCutoutVal);
        }
      });
    }

    if (typeof window !== 'undefined') {
      window.updateHeaderLogoCutouts = updateHeaderLogoCutouts;
    }

    // Recompute triangle cutout when headers or sync HUD resize/show or theme toggles
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => updateHeaderLogoCutouts());
      document.querySelectorAll('header.popup-header, header.fulltab-top-header, #sync-cinematic-overlay, #sync-cinematic-overlay .sync-cinematic-card').forEach(h => ro.observe(h));
    }
    if (typeof MutationObserver !== 'undefined') {
      const mo = new MutationObserver(() => requestAnimationFrame(updateHeaderLogoCutouts));
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
      if (document.body) {
        mo.observe(document.body, { attributes: true, attributeFilter: ['data-theme', 'class'] });
      }
      const syncHudOverlay = document.getElementById('sync-cinematic-overlay');
      if (syncHudOverlay) {
        mo.observe(syncHudOverlay, { attributes: true, attributeFilter: ['style', 'class'] });
      }
    }
    window.addEventListener('resize', updateHeaderLogoCutouts);

    // Travelling Gaussian Light Wave Driver for Glass Mode (.brand-logo-container.anim-fetching)
    (function initLogoLightPropagation() {
      const STOP_MAP = [
        { sel: '#incident-conduction-grad .inc-stop-0', pos: 0.00, base: () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--logo-inc-start')) || 0.12 },
        { sel: '#incident-conduction-grad .inc-stop-50', pos: 0.12, base: () => 0.42 },
        { sel: '#incident-conduction-grad .inc-stop-100', pos: 0.24, base: () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--logo-inc-end')) || 0.85 },
        { sel: '#s-backlight-conduction .s-stop-0', pos: 0.26, base: () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--logo-s-start')) || 0.90 },
        { sel: '#s-backlight-conduction .s-stop-25', pos: 0.35, base: () => 0.62 },
        { sel: '#s-backlight-conduction .s-stop-50', pos: 0.44, base: () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--logo-s-mid')) || 0.42 },
        { sel: '#s-backlight-conduction .s-stop-75', pos: 0.53, base: () => 0.24 },
        { sel: '#s-backlight-conduction .s-stop-100', pos: 0.62, base: () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--logo-s-end')) || 0.10 },
        { sel: '#rays-conduction-grad .ray-stop-0', pos: 0.64, base: () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--logo-rays-start')) || 0.78 },
        { sel: '#rays-conduction-grad .ray-stop-33', pos: 0.75, base: () => 0.52 },
        { sel: '#rays-conduction-grad .ray-stop-66', pos: 0.86, base: () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--logo-rays-mid')) || 0.38 },
        { sel: '#rays-conduction-grad .ray-stop-100', pos: 0.96, base: () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--logo-rays-end')) || 0.06 }
      ];

      let rafId = null;
      let startTime = 0;

      function clearInlineStops() {
        STOP_MAP.forEach(item => {
          const el = document.querySelector(item.sel);
          if (el) el.style.removeProperty('stop-opacity');
        });
      }

      function isHudVisible() {
        const overlay = document.getElementById('sync-cinematic-overlay');
        return Boolean(overlay && overlay.style.display !== 'none' && overlay.classList.contains('active'));
      }

      function step(now) {
        const isFetching = Boolean(document.querySelector('.brand-logo-container.anim-fetching')) || isHudVisible();
        const isGlass =
          document.documentElement.getAttribute('data-theme') === 'glass' ||
          (document.body && document.body.classList.contains('has-custom-bg'));

        if (!isFetching || !isGlass) {
          rafId = null;
          clearInlineStops();
          return;
        }

        if (!startTime) startTime = now;
        const durSec = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--logo-anim-duration')) || 1.8;
        const durMs = Math.max(400, durSec * 1000);
        const t = ((now - startTime) % durMs) / durMs;
        // Sweep center smoothly from -0.18 to 1.18 so at t=0s S & rays start with 0 backlight for max contrast
        const waveCenter = -0.18 + t * 1.36;
        const sigma = 0.11;

        STOP_MAP.forEach(item => {
          const el = document.querySelector(item.sel);
          if (!el) return;
          const d = (item.pos - waveCenter) / sigma;
          const pulse = Math.exp(-d * d);
          // Zero baseline during propagation wave so light arrives from 0 -> 1.00 cleanly
          const val = Math.min(1, pulse);
          el.style.stopOpacity = val.toFixed(3);
        });

        rafId = requestAnimationFrame(step);
      }

      function checkFetchingState() {
        const isFetching = Boolean(document.querySelector('.brand-logo-container.anim-fetching')) || isHudVisible();
        const isGlass =
          document.documentElement.getAttribute('data-theme') === 'glass' ||
          (document.body && document.body.classList.contains('has-custom-bg'));
        if (isFetching && isGlass) {
          if (!rafId) {
            startTime = 0;
            rafId = requestAnimationFrame(step);
          }
        } else if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
          clearInlineStops();
        }
      }

      if (typeof MutationObserver !== 'undefined') {
        const logoObs = new MutationObserver(checkFetchingState);
        document.querySelectorAll('.brand-logo-container').forEach(c => {
          logoObs.observe(c, { attributes: true, attributeFilter: ['class'] });
        });
        logoObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
        if (document.body) {
          logoObs.observe(document.body, { attributes: true, attributeFilter: ['data-theme', 'class'] });
        }
        const syncHudOverlay = document.getElementById('sync-cinematic-overlay');
        if (syncHudOverlay) {
          logoObs.observe(syncHudOverlay, { attributes: true, attributeFilter: ['style', 'class'] });
        }
      }
      checkFetchingState();
    })();

    // Apply tuned geometry by default immediately
    applySyncedLogoGeometry(DEFAULT_LOGO_GEOMETRY);
    requestAnimationFrame(updateHeaderLogoCutouts);

    function isLegacyOldGeometry(obj) {
      if (!obj) return false;
      return obj.sRkneeOut && Math.abs(obj.sRkneeOut.x - 126.2) < 0.5;
    }

    // Try loading saved logo geometry from storage
    if (chrome?.storage?.local) {
      chrome.storage.local.get(['spectrum_nonlinear_logo'], (res) => {
        if (res && res.spectrum_nonlinear_logo) {
          if (!isLegacyOldGeometry(res.spectrum_nonlinear_logo)) {
            applySyncedLogoGeometry({ ...DEFAULT_LOGO_GEOMETRY, ...res.spectrum_nonlinear_logo });
          } else {
            chrome.storage.local.set({ spectrum_nonlinear_logo: DEFAULT_LOGO_GEOMETRY });
          }
        }
      });
      // Live sync if user tunes in logo_comparison tab
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes.spectrum_nonlinear_logo) {
          applySyncedLogoGeometry({ ...DEFAULT_LOGO_GEOMETRY, ...changes.spectrum_nonlinear_logo.newValue });
        }
      });
    }
    try {
      const savedLogo = localStorage.getItem('spectrum_nonlinear_logo');
      if (savedLogo) {
        const parsed = JSON.parse(savedLogo);
        if (!isLegacyOldGeometry(parsed)) {
          applySyncedLogoGeometry({ ...DEFAULT_LOGO_GEOMETRY, ...parsed });
        } else {
          localStorage.setItem('spectrum_nonlinear_logo', JSON.stringify(DEFAULT_LOGO_GEOMETRY));
        }
      }
    } catch(e) {}
  }
