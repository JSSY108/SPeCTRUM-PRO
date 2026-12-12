// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.
function popupBoot4() {

  if (cached.cachedSortOrder) {
    currentSortOrder = cached.cachedSortOrder;
    const sNewest = document.getElementById('btn-sort-newest');
    const sOldest = document.getElementById('btn-sort-oldest');
    if (sNewest) sNewest.classList.toggle('active', currentSortOrder === 'newest');
    if (sOldest) sOldest.classList.toggle('active', currentSortOrder === 'oldest');
    const fsNewest = document.getElementById('btn-fulllist-sort-newest');
    const fsOldest = document.getElementById('btn-fulllist-sort-oldest');
    if (fsNewest) fsNewest.classList.toggle('active', currentSortOrder === 'newest');
    if (fsOldest) fsOldest.classList.toggle('active', currentSortOrder === 'oldest');
  }

  if (cached.cachedFullListGroupingMode) {
    fullListGroupingMode = cached.cachedFullListGroupingMode;
    const fDate = document.getElementById('btn-fulllist-group-date');
    const fCourse = document.getElementById('btn-fulllist-group-course');
    if (fDate) fDate.classList.toggle('active', fullListGroupingMode === 'date');
    if (fCourse) fCourse.classList.toggle('active', fullListGroupingMode === 'course');
  }

  if (cached.cachedActivitiesMode) {
    currentActivitiesMode = cached.cachedActivitiesMode;
    if (btnModeTimeline) btnModeTimeline.classList.toggle('active', currentActivitiesMode === 'timeline');
    if (btnModeCalendar) btnModeCalendar.classList.toggle('active', currentActivitiesMode === 'calendar');
    if (btnModeByCourse) btnModeByCourse.classList.toggle('active', currentActivitiesMode === 'bycourse');
    const bDate = document.getElementById('btn-group-date');
    const bCourse = document.getElementById('btn-group-course');
    if (bDate) bDate.classList.toggle('active', currentActivitiesMode === 'timeline');
    if (bCourse) bCourse.classList.toggle('active', currentActivitiesMode === 'bycourse');
  }
}
