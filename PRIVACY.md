# Privacy Policy — SPeCTRUM Pro

**Last Updated:** December 26, 2026  
**Applies to:** version 1.0.19 and later  
**Extension Name:** SPeCTRUM Pro - UM Academic Companion  
**Target Platform:** Universiti Malaya (UM) SPeCTRUM (`https://spectrum.um.edu.my`)

SPeCTRUM Pro ("the extension", "we", "our") is an open-source academic productivity companion developed for students and faculty of **Universiti Malaya (UM)**. 

SPeCTRUM Pro operates on a **strict local-only, zero-external-server architecture**. This Privacy Policy, together with our in-product prominent disclosures, comprehensively details our practices regarding user data **collection, handling, storage, security, retention, deletion, and sharing** in strict adherence with the [Google Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/privacy/) and **Limited Use** requirements.

---

## 1. User Data Collection

SPeCTRUM Pro accesses and collects only the minimum data strictly required to deliver student productivity tools:

1. **Authentication Session Information (`cookies` permission):**
   - The extension reads the browser's `MoodleSession` session cookie for `https://spectrum.um.edu.my` solely to check whether you are actively authenticated into your university portal.
   - It also reads SPeCTRUM's session key (`sesskey`), which SPeCTRUM requires for listing your courses, detecting your OCC, submitting attendance, and keeping your session active. The key is sent only to SPeCTRUM. For keeping the session active it is held in `chrome.storage.session`, which Chrome keeps in memory and clears when it closes. If a sync finds an open check-in, the saved attendance record can also hold the key until a later sync replaces that record, you check in through the extension, or you use Clear Cache.
   - **No Credentials Access:** SPeCTRUM Pro **never collects, reads, prompts for, logs, or transmits your university username or password**. Authentication occurs entirely on Universiti Malaya's official login portal and Microsoft SSO.
2. **Academic & LMS Website Content (`https://spectrum.um.edu.my/*`):**
   - While signed in to SPeCTRUM, the extension reads your enrolled course titles, course codes, timetable slots, assignment deadlines, announcements, attendance records, and lecture file download links directly from `https://spectrum.um.edu.my`.
   - It also reads your name, SPeCTRUM user ID, and course group membership to work out your OCC. If your groups and course profile do not show it, the extension searches the course participants page for your name, and that page can list other students. These are sent only to SPeCTRUM; the extension saves the OCC it finds, not the names.
3. **User Preferences & Inputs:**
   - The extension stores preferences you explicitly set within the UI, such as tutorial/lab occurrence (OCC) selections, manual timetable entries/overrides, UI language (English, Bahasa Melayu, Chinese), UI theme (Light, Dark, Liquid Glass), and optional custom wallpaper settings and locally chosen images/slideshows (or optional user-supplied external image URLs loaded purely locally in the UI).
   - An attendance PIN you type in is sent to SPeCTRUM for that check-in and is not saved.
4. **On SPeCTRUM Pages (content script):**
   - On every `https://spectrum.um.edu.my` page, the extension adds its floating button. On attendance pages it also checks whether attendance was recorded and, while Auto-attendance is on, selects Present and submits the form if no PIN is needed. This does not depend on opening the extension first.
5. **Active Tab Floating Companion (`activeTab` & `scripting`):**
   - On other websites, only when you explicitly press `Alt+S` or click "Pin Floating Window", temporary access is granted to mount the floating workstation overlay (`content.js` / `content.css`) on the active tab. No web history or browsing content from other websites is collected or logged.
6. **Optional TimeEdit Timetable Integration (`optional_host_permissions`):**
   - Only if you explicitly click **Connect TimeEdit** or **Sign in to TimeEdit** on the Timetable tab and approve Chrome's host-permission prompt for `https://cloud.timeedit.net/*` and `https://www.timeedit.net/*`, the extension fetches weekly class times and venues for your enrolled course codes from UM's TimeEdit portal using your existing browser session. If your TimeEdit session expires later, the service worker may try at most one inactive background reconnect tab every 6 hours, clicking only TimeEdit's own Log in / SSO buttons (never interacting with Microsoft sign-in pages). You can disconnect at any time by revoking TimeEdit site access in Chrome's extension settings.

---

## 2. User Data Handling & Use

All accessed and collected data is handled **strictly locally on the user's device** solely to fulfill the extension's declared single purpose as an academic companion:

- **Deadlines & Timetable Visualizer:** Aggregating assignment due dates, forum announcements, and weekly class schedules into unified, accessible calendar views.
- **Course Material Downloads:** Previewing local course documents (PDF, PPTX, DOCX) and saving selected lecture materials directly into your local Downloads folder via `chrome.downloads`.
- **Attendance Monitoring:** Detecting open check-in windows, sending optional local desktop notifications (`notifications`), and submitting attendance check-ins when you ask for one or while Auto-attendance is on.
- **Assignment Submission:** When you choose to submit an assignment, the files you pick and any online text you type go straight from your browser to SPeCTRUM. The extension does not store them or send them anywhere else.
- **Auto-attendance:** Off by default when you first install version 1.0.19 or later. In earlier versions it was on by default, and updating does not change your setting, so it may still be on. You can check it or turn it off under Preferences > Attendance. While it is on, the extension marks you Present in open sessions that need no PIN and notifies you about sessions that do. You are responsible for using it only for classes you attend.
- **Background Activity:** While your browser is running, the extension contacts SPeCTRUM without you opening it for the jobs below. On a new install they start only after you accept the in-product disclosure. Each has its own switch in Preferences:

  | Job | Default | How often |
  | :--- | :--- | :--- |
  | Stay signed in to SPeCTRUM (keeps your session from timing out) | On | Every 20 to 30 minutes; every 2 hours while you are signed out |
  | Check for new work (assignments and quizzes) | On | Every 3 hours unless you change it, paused from 11 PM to 7:45 AM |
  | Auto-attendance | Off on new installs, unchanged on earlier ones | Around class times, plus a re-scan every 4 hours unless you change it |

- **No Commercial Exploitation or Telemetry:** User data is **never** used for advertising, marketing, profiling, monetization, credit scoring, or training artificial intelligence models. No analytics, tracking pixels, or third-party telemetry libraries are embedded in the extension.
- **Limited Use Policy Compliance:** Our use and handling of information received from Chrome APIs adheres strictly to the Chrome Web Store User Data Policy, including the Limited Use requirements.

---

## 3. User Data Storage, Retention & Security

- **Strictly Local On-Device Storage:** All cached courses, deadlines, timetables, preferences, and local operational logs are stored **exclusively within your local browser storage**, mainly via `chrome.storage.local`. Display choices such as theme, wallpaper, and layout also use the browser's `localStorage`.
- **Zero Remote Developer Servers:** We do **not** operate, own, or use any remote web servers, external cloud databases, or centralized logging services. No copy of your academic data, cookies, or settings is ever transmitted to the developer.
- **Data Security in Transit & at Rest:**
  - **In Transit:** All network requests are encrypted using industry-standard modern cryptography over **HTTPS (TLS 1.2/1.3)** directly between your browser and Universiti Malaya's official endpoints (`https://spectrum.um.edu.my`).
  - **At Rest:** Data is isolated within Chrome's sandboxed local extension storage directory on your personal device, protected by your operating system and browser security barriers.
- **Data Retention & User Deletion:**
  - Data remains in local browser storage only for as long as you keep the extension installed or until you choose to clear it.
  - **Clear Cache** in the Preferences tab deletes the saved courses, announcements, assignments, and attendance records. An extension window that is still open can save its copy again, so close it afterwards. Your settings, OCC selections, timetable edits, activity logs, check-in dates, and background-check records (including their list of your courses) are kept.
  - Uninstalling the extension deletes its own storage. The position and pin state of the floating button and window are kept in the storage of each site where you used them (SPeCTRUM, and any other site where you pressed `Alt+S` or pinned the window) until you clear that site's data. Files you downloaded stay in your Downloads folder.

---

## 4. User Data Sharing and List of All Third Parties

- **Zero Third-Party Sharing:** SPeCTRUM Pro **does not share, sell, rent, license, or disclose user data to any third party**.
- **Files and Text You Submit:** Assignment files and online text that you choose to submit are sent directly from your browser to SPeCTRUM. They are not stored by the extension or sent anywhere else.
- **Comprehensive List of All Communicated Parties:**
  - **Universiti Malaya SPeCTRUM Portal (`https://spectrum.um.edu.my`):** The primary site the extension sends requests to on its own, directly over HTTPS, to synchronize course content and attendance, to keep your session active, and to submit the assignments you choose to submit. No intermediary, proxy, or third-party API is involved. If your session has expired, SPeCTRUM may redirect a request to Universiti Malaya's Microsoft sign-in page.
  - **Universiti Malaya TimeEdit Portal (`https://cloud.timeedit.net` & `https://www.timeedit.net`, optional):** Contacted only if you explicitly connect TimeEdit from the Timetable tab and grant the optional host permissions, to fetch exact class times and venues for your course codes (and at most once every 6 hours to reconnect an expired TimeEdit session).
  - **Wallpaper links you add:** If you paste an image link as your wallpaper, your browser loads that image from the website you chose, and that website can see the request as it would for any image. No academic data is included. Built-in and uploaded wallpapers do not contact any website.
  - **Third Parties / Vendors / Advertisers / Cloud Hosts:** **None.** No user data is transmitted to any third party.

---

## 5. In-Product Prominent Disclosure and User Consent

In compliance with the Chrome Web Store User Data Policy regarding Prominent Disclosures:
- When SPeCTRUM Pro is first launched, it presents an **in-product Prominent Privacy & Data Disclosure modal** within the extension interface.
- This disclosure clearly outlines what data is accessed (MoodleSession cookie, course content), how it is processed (100% locally), what the extension does in the background, and that no third parties receive data.
- **On a new install, no courses, deadlines, or attendance are synchronized and no background request is made until the user grants explicit affirmative consent** by clicking the "Agree & Continue" button. The floating button on SPeCTRUM pages (section 1.4) appears before that.
- Installs that last synced before version 1.0.4, when this disclosure was added, may already hold saved courses. On those, Auto-attendance and OCC detection can run before the disclosure is accepted.
- Users can review this disclosure and privacy policy at any time from the extension's Preferences and About sections.

---

## 6. Permissions Justification Summary

| Permission | Technical Justification |
| :--- | :--- |
| **`storage`** | Stores enrolled courses, deadlines, timetable entries, OCC settings, and preferences locally via `chrome.storage.local`. |
| **`unlimitedStorage`** | Lets the local on-device cache and user-selected custom wallpaper / slideshow images grow past Chrome's default size limit without truncation. No data leaves the device. |
| **`offscreen`** | Opens a hidden extension page to read SPeCTRUM pages during the background check for new work. |
| **`cookies`** | Inspects the active `MoodleSession` cookie on `https://spectrum.um.edu.my` to verify authentication status without handling credentials. |
| **`downloads`** | Saves lecture slides, assignments, and study materials directly to your device's Downloads directory upon request. |
| **`activeTab`** | Provides temporary access only when you press `Alt+S` or click "Pin Floating Window" to mount the floating companion overlay. |
| **`scripting`** | Injects the local floating companion interface into the active tab when invoked via `activeTab`, and (only if you connect TimeEdit) clicks TimeEdit's own Log in / SSO buttons during a background session reconnect. |
| **`alarms`** | Schedules the background jobs listed in section 2: keeping the session active, checking for new work, and Auto-attendance while it is on. |
| **`notifications`** | Displays optional local desktop alerts for new assignments and quizzes, open attendance windows that need a PIN, and recorded check-ins. |
| **`host_permissions`** (`https://spectrum.um.edu.my/*`) | Restricted strictly to Universiti Malaya's official LMS portal to fetch course materials, announcements, and attendance sessions. |
| **`optional_host_permissions`** (`https://cloud.timeedit.net/*`, `https://www.timeedit.net/*`) | Requested only when you click Connect / Sign in to TimeEdit on the Timetable tab, to read your exact class times and rooms and reconnect an expired TimeEdit session. |
| **`commands`** (`Alt+S`) | Keyboard shortcut to toggle the optional floating companion overlay. |

---

## 7. Open Source Transparency & Contact

- **Source Code Repository:** SPeCTRUM Pro is fully open-source and auditable on GitHub: [https://github.com/JSSY108/SPeCTRUM-PRO](https://github.com/JSSY108/SPeCTRUM-PRO)
- **Non-Affiliation Notice:** SPeCTRUM Pro is an independent academic tool developed by students and is not officially affiliated with, endorsed by, or maintained by Universiti Malaya (UM).
- **Contact & Inquiries:** If you have questions about this Privacy Policy or your data, please contact the developer via GitHub Issues at [https://github.com/JSSY108/SPeCTRUM-PRO/issues](https://github.com/JSSY108/SPeCTRUM-PRO/issues) or by email at `jonathansia108@gmail.com`.
