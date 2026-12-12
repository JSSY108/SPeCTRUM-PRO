// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.

  function showPrivacyConsent(isReview = false) {
    if (!privacyConsentModal) return;
    if (btnClosePrivacyConsentModal) {
      btnClosePrivacyConsentModal.style.display = isReview ? 'block' : 'none';
    }
    if (btnPrivacyConsentAgree) {
      btnPrivacyConsentAgree.innerHTML = isReview ? '<span>Understood</span>' : '<span>Agree &amp; Continue</span>';
    }
    privacyConsentModal.style.display = 'flex';
  }

  function hidePrivacyConsent() {
    if (privacyConsentModal) privacyConsentModal.style.display = 'none';
  }

  async function handlePostConsentStartup() {
    const activeTab = await popupFindSpectrumTab();
    activeTabSession = activeTab;

    const isOpen = Boolean(
      activeTab &&
      activeTab.url &&
      !activeTab.url.includes('/login/') &&
      !activeTab.url.includes('login.microsoftonline.com')
    );

    const hasCached = cached.cachedCoursesData && cached.cachedCoursesData.length > 0;
    if (!activeTab) {
      popupShowLoginPrompt({ reason: 'not_open', showModal: true });
    } else if (activeTab.url && activeTab.url.includes('login.microsoftonline.com')) {
      popupShowLoginPrompt({ reason: 'sso', detail: activeTab.url, showModal: true });
    } else if (activeTab.url && activeTab.url.includes('/login/')) {
      popupShowLoginPrompt({ reason: 'login_page', detail: activeTab.url, showModal: true });
    }

    if (isOpen && !hasCached) {
      logDiag('Init', '⚡ SPeCTRUM detected post-consent with no cache. Auto-triggering initial sync...');
      popupHideLoginPrompt();
      refreshActivities(true);
    }
  }

  function renderFromCache(cachedCourses, timestamp) {
    coursesData.forEach(course => {
      course.expanded = false;
      if (Array.isArray(course.sections)) {
        course.sections.forEach(s => { s.expanded = false; });
      }
    });
    popupRenderCourseTreeShells();
    coursesData.forEach(course => {
      if (course.loaded) {
        popupPopulateCourseChildren(course);
      }
    });

    if (courseLoadingEl) courseLoadingEl.style.display = 'none';
    if (notOnSpectrumEl) notOnSpectrumEl.style.display = 'none';
    if (cacheTimeBadge) {
      cacheTimeBadge.textContent = `⚡ Cached (${formatTimeAgo(timestamp)})`;
      cacheTimeBadge.style.display = 'inline-flex';
    }
    popupUpdateAllCounts();
  }
