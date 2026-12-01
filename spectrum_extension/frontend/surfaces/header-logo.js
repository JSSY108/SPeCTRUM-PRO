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
    }

    // Apply tuned geometry by default immediately
    applySyncedLogoGeometry(DEFAULT_LOGO_GEOMETRY);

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
