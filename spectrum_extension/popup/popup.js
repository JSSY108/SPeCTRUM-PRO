
// Boot driver. The handler's code lives in frontend/boot/popup-boot-1..6.js, its functions in the
// feature files and its variables in frontend/core/popup-globals.js. The awaits stay here, in order.
document.addEventListener('DOMContentLoaded', async () => {
  popupBoot1();

    // Load and apply initial date filter preferences
    storedDatePrefs = await chrome.storage.local.get('dateFilterPrefs');
  popupBoot2();

    stored = await chrome.storage.local.get(defaultSettings);
  popupBoot3();

    // 5. Initial Cache Load (Instant display)
    cached = await chrome.storage.local.get([
      'cachedCoursesData',
      'cachedCoursesTime',
      'cachedAnnouncements',
      'cachedAssignments',
      'cachedAttendances',
      'cachedActivitiesTime',
      'cachedActivitiesMode',
      'cachedSortOrder',
      'cachedFullListGroupingMode'
    ]);
  popupBoot4();

    // Chrome Web Store User Data Policy (Purple Nickel) Compliance: Prominent Disclosure Check
    privacyConsentStore = await chrome.storage.local.get({ privacyConsentAccepted: false });
  popupBoot5();

    activeSpectrumTab = await popupFindSpectrumTab();
  popupBoot6();
});
