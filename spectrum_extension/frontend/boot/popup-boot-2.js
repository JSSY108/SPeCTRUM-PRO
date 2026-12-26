// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.
function popupBoot2() {
  if (storedDatePrefs && storedDatePrefs.dateFilterPrefs && storedDatePrefs.dateFilterPrefs.start) {
    const dp = storedDatePrefs.dateFilterPrefs;
    currentDatePreset = dp.preset || 'custom';
    dateRangeStart = dp.start;
    dateRangeEnd = dp.end;
    courseScope = dp.courseScope || 'active';
    if (courseScopeSelect) courseScopeSelect.value = courseScope;
    if (dateRangeStartInput) dateRangeStartInput.value = dateRangeStart;
    if (dateRangeEndInput) dateRangeEndInput.value = dateRangeEnd;
    document.querySelectorAll('.preset-pill').forEach(pill => {
      pill.classList.toggle('active', pill.dataset.preset === currentDatePreset);
    });
  } else {
    // Default preset: Past 30 Days (Max 1 Month)
    applyDatePreset('past-30');
  }

  if (dateAnchorInput && !dateAnchorInput.value) {
    dateAnchorInput.value = formatDateKey(new Date());
  }

  // Assignment Filter Pills
  assignFilterPills = document.querySelectorAll('#sub-assignments .filter-pill');
  assignFilterPills.forEach(pill => {
    pill.addEventListener('click', () => {
      assignFilterPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      currentAssignFilter = pill.dataset.filter;
      popupRenderAssignmentsList();
    });
  });

  // 3. Load Preferences from storage
  defaultSettings = {
    materialsOnly: true,
    excludeSystem: true,
    extensions: ['.pdf', '.pptx', '.ppt', '.docx', '.xlsx', '.zip'],
    defaultOcc: '',
    courseOccs: {},
    autoAttendanceEnabled: false,
    sessionKeepAliveEnabled: true,
    autoAttendanceInterval: 240,
    backgroundWorkCheckEnabled: true,
    backgroundWorkCheckInterval: 180,
    hiddenAttendanceIds: [],
    hiddenAttendanceDetails: {},
    hiddenAssignmentIds: [],
    hiddenAssignmentDetails: {},
    spineFocalRatio: 0.50,
    customSem1StartDate: '',
    courseFilterLabelStyle: 'code'
  };
}
