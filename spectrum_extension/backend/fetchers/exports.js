
if (typeof window !== "undefined") {
  window.fetchEnrolledCoursesDirectly = fetchEnrolledCoursesDirectly;
  window.fetchCourseMaterialsDirectly = fetchCourseMaterialsDirectly;
  window.fetchCourseAnnouncements = fetchCourseAnnouncements;
  window.fetchCourseAssignments = fetchCourseAssignments;
  window.fetchCourseAttendance = fetchCourseAttendance;
  window.submitAttendanceDirect = submitAttendanceDirect;
  window.parseMoodleDate = parseMoodleDate;
  window.calculateAssignmentTiming = calculateAssignmentTiming;
  window.extractOccNumberFromGroupText = extractOccNumberFromGroupText;
  window.fetchUserCourseOccs = fetchUserCourseOccs;
  window.parseAttendanceSummaryStats = parseAttendanceSummaryStats;
  window.normalizeMidnightDeadline = normalizeMidnightDeadline;
  window.isPastSemesterStale = isPastSemesterStale;
  window.extractExamDetails = extractExamDetails;
  window.cleanDateText = cleanDateText;
}