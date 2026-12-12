// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  function popupStartAutoLoginWatcher() {
    if (isWatchingForLogin && authWatcherTimer) return;
    isWatchingForLogin = true;
    if (authWatcherTimer) {
      clearInterval(authWatcherTimer);
      authWatcherTimer = null;
    }
    authWatcherTimer = setInterval(() => {
      popupCheckAndAutoSyncIfLoggedIn();
    }, 2500);
  }

  function popupStopAutoLoginWatcher() {
    isWatchingForLogin = false;
    if (authWatcherTimer) {
      clearInterval(authWatcherTimer);
      authWatcherTimer = null;
    }
  }

  function popupShowLoginPrompt({ reason = 'expired', detail = '', showModal = true } = {}) {
    const isNotOpen = reason === 'not_open';
    const isSSO = reason === 'sso' || (detail && detail.includes('microsoftonline.com'));
    const isLoginPage = reason === 'login_page' || (detail && detail.includes('/login/'));

    let title = 'SPeCTRUM Login Required';
    let desc = 'You are currently not logged in to Universiti Malaya SPeCTRUM. Please log in to your account; SPeCTRUM Pro will auto-sync once logged in.';

    if (currentLang === 'zh') {
      if (isSSO) {
        title = 'SPeCTRUM 登录状态已过期';
        desc = '您的 SPeCTRUM 登录已过期并跳转至统一身份认证。请登录您的马来亚大学学生/教职工账户，系统将在登录后自动完成同步。';
      } else if (isNotOpen) {
        title = '未检测到 SPeCTRUM';
        desc = '请在浏览器中打开并登录 spectrum.um.edu.my。SPeCTRUM Pro 会自动检测登录状态并为您同步课程与日程。';
      } else if (isLoginPage) {
        title = '需要登录 SPeCTRUM';
        desc = '请在 spectrum.um.edu.my 页面完成登录。登录成功后，SPeCTRUM Pro 会自动开始同步。';
      } else {
        title = '需要登录 SPeCTRUM';
        desc = '您当前尚未登录马来亚大学 SPeCTRUM。请先登录，系统将在检测到登录后自动同步课程与日程。';
      }
    } else if (currentLang === 'bm') {
      if (isSSO) {
        title = 'Sesi SPeCTRUM Tamat Tempoh';
        desc = 'Sesi SPeCTRUM anda telah tamat tempoh dan dialihkan ke log masuk SSO Microsoft. Sila log masuk dengan akaun pelajar/staf UM anda untuk meneruskan.';
      } else if (isNotOpen) {
        title = 'SPeCTRUM Belum Dibuka';
        desc = 'Sila buka dan log masuk ke spectrum.um.edu.my dalam pelayar anda. SPeCTRUM Pro akan mengesan log masuk anda secara automatik dan menyegerakkan kursus anda.';
      } else if (isLoginPage) {
        title = 'Log Masuk SPeCTRUM Diperlukan';
        desc = 'Sila lengkapkan log masuk di spectrum.um.edu.my. SPeCTRUM Pro akan menyegerakkan data secara automatik sebaik sahaja anda log masuk.';
      } else {
        title = 'Log Masuk SPeCTRUM Diperlukan';
        desc = 'Anda belum log masuk ke Universiti Malaya SPeCTRUM. Sila log masuk ke akaun anda dan SPeCTRUM Pro akan menyegerakkan aktiviti secara automatik.';
      }
    } else {
      if (isSSO) {
        title = 'SPeCTRUM Session Expired';
        desc = 'Your SPeCTRUM session has expired and redirected to Microsoft SSO login. Please log in with your UM student/staff account; SPeCTRUM Pro will auto-sync once logged in.';
      } else if (isNotOpen) {
        title = 'SPeCTRUM Not Open';
        desc = 'Please open and log in to spectrum.um.edu.my in your browser. SPeCTRUM Pro will automatically detect your login and synchronize your courses and activities.';
      } else if (isLoginPage) {
        title = 'SPeCTRUM Login Required';
        desc = 'Please complete your login on spectrum.um.edu.my. SPeCTRUM Pro will automatically detect your login and start synchronization.';
      } else {
        title = 'SPeCTRUM Login Required';
        desc = 'You are currently not logged in to Universiti Malaya SPeCTRUM. Please log in to your account, and SPeCTRUM Pro will automatically sync your activities.';
      }
    }

    // Direct Auth Prompt Modal (Banners removed for clean modern design)
    const authModal = document.getElementById('auth-prompt-modal');
    const authModalTitle = document.getElementById('auth-modal-title');
    const authModalDesc = document.getElementById('auth-modal-desc');
    if (authModal && showModal !== false) {
      if (authModalTitle) authModalTitle.textContent = title;
      if (authModalDesc) authModalDesc.textContent = desc;
      authModal.style.display = 'flex';
    }

    // Start auto-login watcher to auto-sync as soon as user logs in
    popupStartAutoLoginWatcher();

    // Status Indicator
    if (statusIndicator) {
      statusIndicator.className = 'status-indicator';
      statusIndicator.innerHTML = '<span class="dot" style="background:#ef4444;box-shadow:none;"></span> Log In Required';
      statusIndicator.title = 'Click to open SPeCTRUM login';
    }
  }

  function popupHideLoginPrompt() {
    const authModal = document.getElementById('auth-prompt-modal');
    if (authModal) authModal.style.display = 'none';
    popupStopAutoLoginWatcher();
  }

  function showNotLoggedInState() {
    if (statusIndicator) {
      statusIndicator.className = 'status-indicator';
      statusIndicator.innerHTML = '<span class="dot" style="background:#ef4444;box-shadow:none;"></span> Log In Required';
    }
    const hasAnyCachedData = (assignmentsData.length > 0 || announcementsData.length > 0 || attendancesData.length > 0 || coursesData.length > 0);
    if (!hasAnyCachedData) {
      const notLoggedInMsg = `
        <div style="text-align:center;padding:36px 16px;">
          <div style="font-size:32px;margin-bottom:10px;">🔐</div>
          <h4 style="font-size:14px;font-weight:600;margin-bottom:8px;color:var(--text-primary);">SPeCTRUM Session Expired</h4>
          <p style="font-size:12px;color:var(--text-secondary);max-width:340px;margin:0 auto 16px;line-height:1.5;">
            You are currently not logged in to Universiti Malaya SPeCTRUM. Please log in to your account, then click "Sync".
          </p>
          <div style="display:flex;justify-content:center;gap:10px;">
            <a href="https://spectrum.um.edu.my/login/index.php" target="_blank" class="btn-primary" style="display:inline-flex;align-items:center;gap:6px;padding:8px 16px;text-decoration:none;border-radius:6px;font-weight:600;font-size:12.5px;">
              Log In to SPeCTRUM ↗
            </a>
          </div>
        </div>
      `;
      if (announcementsListEl) announcementsListEl.innerHTML = notLoggedInMsg;
      if (assignmentsListEl) assignmentsListEl.innerHTML = notLoggedInMsg;
      if (attendanceListEl) attendanceListEl.innerHTML = notLoggedInMsg;
    }

    if (announcementsLoadingEl) announcementsLoadingEl.style.display = 'none';
    if (assignmentsLoadingEl) assignmentsLoadingEl.style.display = 'none';
    if (attendanceLoadingEl) attendanceLoadingEl.style.display = 'none';
    if (typeof hideActivitiesFetchProgress === 'function') {
      hideActivitiesFetchProgress(0);
    }
    updateSyncButtonSpinState(false, 'Sync');
  }

  function renderSyncProgressElements(percentVal, currentText, countText, titleText) {
    const clamped = Math.min(100, Math.max(0, Math.round(percentVal)));
    const preciseWidth = Math.min(100, Math.max(0, percentVal)).toFixed(1);

    // Update Sync button horizontal progress bar & percentage label
    updateSyncButtonProgress(clamped, true);

    // 1. Update Centered Cinematic Glassmorphism HUD Overlay (Option 3)
    const isDismissed = isSyncOverlayDismissed || (typeof window !== 'undefined' && window.isSyncOverlayDismissed);
    const overlay = document.getElementById('sync-cinematic-overlay');
    if (overlay && !isDismissed) {
      if (overlay.style.display !== 'flex') {
        overlay.style.display = 'flex';
        // Trigger reflow for smooth CSS opacity transition
        void overlay.offsetWidth;
      }
      overlay.classList.add('active');
      overlay.style.opacity = '1';

      const hudPercent = document.getElementById('sync-hud-percent');
      const hudBarFill = document.getElementById('sync-hud-bar-fill');
      const hudTitle = document.getElementById('sync-hud-title');
      const hudCurrent = document.getElementById('sync-hud-current');
      const hudSub = document.getElementById('sync-hud-sub');
      const hudSvg = document.getElementById('sync-hud-prism-svg');

      if (hudPercent) hudPercent.textContent = `${clamped}%`;
      if (hudBarFill) hudBarFill.style.width = `${preciseWidth}%`;
      if (hudTitle && titleText) hudTitle.textContent = titleText;
      if (hudCurrent && currentText) hudCurrent.textContent = currentText;
      if (hudSub && countText) hudSub.textContent = countText;

      if (hudSvg) {
        hudSvg.classList.remove('stage-settled');
        hudSvg.classList.add('stage-fetching');
      }
    }

    // 2. Keep inline card IDs updated synchronously
    const cardIds = ['activities-progress-card'];
    for (const cardId of cardIds) {
      const cardEl = document.getElementById(cardId);
      if (!cardEl) continue;

      cardEl.style.display = 'flex';
      cardEl.style.opacity = '1';

      const prefix = cardId.startsWith('fulltab') ? 'fulltab-activities' : 'activities';
      const percentEl = document.getElementById(`${prefix}-progress-percent`);
      const fillEl = document.getElementById(`${prefix}-progress-bar-fill`);
      const currentEl = document.getElementById(`${prefix}-loading-text`);
      const countEl = document.getElementById(`${prefix}-progress-count`);
      const titleEl = document.getElementById(`${prefix}-loading-title`);

      if (percentEl) percentEl.textContent = `${clamped}%`;
      if (fillEl) fillEl.style.width = `${preciseWidth}%`;
      if (currentEl && currentText) currentEl.textContent = currentText;
      if (countEl && countText) countEl.textContent = countText;
      if (titleEl && titleText) titleEl.textContent = titleText;
    }

    // Activate brand logo fetch laser animation
    document.querySelectorAll('.brand-logo-container').forEach(c => c.classList.add('anim-fetching'));
    document.querySelectorAll('.header-brand-logo-svg').forEach(svg => {
      svg.classList.remove('stage-settled');
      svg.classList.add('stage-fetching');
    });
  }

  function startSyncProgressTicker() {
    if (syncProgressTicker) return;
    syncProgressTicker = setInterval(() => {
      if (syncProgressTarget >= 100) {
        if (syncProgressCurrent < 100) {
          syncProgressCurrent = Math.min(100, syncProgressCurrent + Math.max(0.6, (100 - syncProgressCurrent) * 0.3));
          renderSyncProgressElements(
            syncProgressCurrent,
            syncProgressLatestText.current,
            syncProgressLatestText.count,
            syncProgressLatestText.title
          );
        }
        if (syncProgressCurrent >= 100) {
          stopSyncProgressTicker();
        }
        return;
      }

      if (syncProgressCurrent < syncProgressTarget) {
        // Fast, smooth catch-up to target in continuous small steps
        const diff = syncProgressTarget - syncProgressCurrent;
        const step = Math.max(0.18, diff * 0.12);
        syncProgressCurrent = Math.min(syncProgressTarget, syncProgressCurrent + step);
      } else if (syncProgressCurrent < 94) {
        // Active living micro-crawl so progress is NEVER static while waiting for network
        const softCeiling = Math.min(syncProgressTarget + 3.5, 94);
        if (syncProgressCurrent < softCeiling) {
          syncProgressCurrent += 0.06;
        }
      }

      renderSyncProgressElements(
        syncProgressCurrent,
        syncProgressLatestText.current,
        syncProgressLatestText.count,
        syncProgressLatestText.title
      );
    }, 50);
  }

  function stopSyncProgressTicker() {
    if (syncProgressTicker) {
      clearInterval(syncProgressTicker);
      syncProgressTicker = null;
    }
  }

  function updateActivitiesFetchProgress(percent, currentText, countText, titleText) {
    if (activitiesProgressHideTimer) {
      clearTimeout(activitiesProgressHideTimer);
      activitiesProgressHideTimer = null;
    }

    syncProgressTarget = Math.min(100, Math.max(0, percent));
    if (currentText) syncProgressLatestText.current = currentText;
    if (countText) syncProgressLatestText.count = countText;
    if (titleText) syncProgressLatestText.title = titleText;

    if (!syncProgressTicker) {
      startSyncProgressTicker();
    }

    renderSyncProgressElements(
      syncProgressCurrent,
      syncProgressLatestText.current,
      syncProgressLatestText.count,
      syncProgressLatestText.title
    );
  }

  function hideActivitiesFetchProgress(delay = 1200) {
    stopSyncProgressTicker();
    syncProgressCurrent = 100;
    syncProgressTarget = 100;
    if (activitiesProgressHideTimer) clearTimeout(activitiesProgressHideTimer);

    // Deactivate brand logo fetch animation (switch back to exact final settled state)
    document.querySelectorAll('.brand-logo-container').forEach(c => c.classList.remove('anim-fetching'));
    document.querySelectorAll('.header-brand-logo-svg').forEach(svg => {
      svg.classList.remove('stage-fetching');
      svg.classList.add('stage-settled');
    });

    const hudPercent = document.getElementById('sync-hud-percent');
    const hudBarFill = document.getElementById('sync-hud-bar-fill');
    const hudCurrent = document.getElementById('sync-hud-current');
    const hudSub = document.getElementById('sync-hud-sub');
    if (hudPercent) hudPercent.textContent = '100%';
    if (hudBarFill) hudBarFill.style.width = '100%';
    if (hudCurrent) hudCurrent.textContent = '✔ Sync complete! All activities updated.';
    if (hudSub) hudSub.textContent = 'Ready';

    // Finish sync progress on button at 100%
    updateSyncButtonProgress(100, true);

    const overlay = document.getElementById('sync-cinematic-overlay');

    if (delay <= 0) {
      if (overlay) {
        overlay.classList.remove('active');
        overlay.style.opacity = '0';
        overlay.style.display = 'none';
      }
      const cardIds = ['activities-progress-card'];
      for (const cardId of cardIds) {
        const cardEl = document.getElementById(cardId);
        if (cardEl) {
          cardEl.style.display = 'none';
          cardEl.style.opacity = '0';
        }
      }
      updateSyncButtonProgress(0, false);
      return;
    }

    activitiesProgressHideTimer = setTimeout(() => {
      if (overlay) {
        overlay.classList.remove('active');
        overlay.style.opacity = '0';
        setTimeout(() => {
          if (overlay.style.opacity === '0') overlay.style.display = 'none';
        }, 320);
      }
      const cardIds = ['activities-progress-card'];
      for (const cardId of cardIds) {
        const cardEl = document.getElementById(cardId);
        if (cardEl) {
          cardEl.style.opacity = '0';
          setTimeout(() => {
            if (cardEl.style.opacity === '0') cardEl.style.display = 'none';
          }, 300);
        }
      }
      updateSyncButtonProgress(0, false);
    }, delay);
  }
