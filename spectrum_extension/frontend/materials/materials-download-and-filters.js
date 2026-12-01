// Moved from popup/modules/materials.js (IIFE) in the file split; edit it here.
'use strict';

  // 4. Single File & Course Pack Downloader
  async function materialsDownloadSingleFile(file, course) {
    const courseCodeClean = materialsSanitizeFilename(course.code || 'Course');

    // Visual loading state on the button
    const dlBtns = document.querySelectorAll(`.btn-single-download[data-file-id="${file.id}"]`);
    const inspDlText = document.getElementById('insp-download-text');
    const prevInspText = inspDlText ? inspDlText.textContent : '';
    if (inspDlText) inspDlText.textContent = materialsT('materials', 'downloading');
    dlBtns.forEach(btn => {
      btn.disabled = true;
      btn.style.opacity = '0.5';
    });

    try {
      const currentPrefs = await chrome.storage.local.get(materialsDefaultSettings);
      const allowedExts = currentPrefs.extensions || materialsDefaultSettings.extensions;

      let targetUrl = file.realDownloadUrl || file.url;
      const fileData = await materialsFetchFileWithRedirect(targetUrl, file.title, allowedExts);

      if (fileData && fileData.blob) {
        let finalFilename = fileData.filename;

        // Ensure extension is present
        if (!/\.[a-zA-Z0-9]{2,5}$/.test(finalFilename)) {
          const badge = materialsDetectFileBadge(file.title, targetUrl);
          const ext = badge.label && badge.label !== 'FILE' ? `.${badge.label.toLowerCase()}` : '.pdf';
          finalFilename = `${materialsSanitizeFilename(file.title)}${ext}`;
        }

        const blobUrl = URL.createObjectURL(fileData.blob);
        const destinationPath = `${courseCodeClean}/${finalFilename}`;

        if (chrome.downloads && chrome.downloads.download) {
          chrome.downloads.download({
            url: blobUrl,
            filename: destinationPath,
            saveAs: false
          }, () => {
            setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);
          });
        } else {
          const a = document.createElement('a');
          a.href = blobUrl;
          a.download = finalFilename;
          a.click();
          setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
        }

        if (inspDlText) inspDlText.textContent = '✔ Downloaded!';
        dlBtns.forEach(btn => {
          btn.style.opacity = '1';
          btn.innerHTML = `<svg class="icon-svg" viewBox="0 0 24 24" style="width:13px;height:13px;stroke:#16A34A;"><polyline points="20 6 9 17 4 12"/></svg>`;
        });
        setTimeout(() => {
          dlBtns.forEach(btn => {
            btn.disabled = false;
            btn.innerHTML = `<svg class="icon-svg" viewBox="0 0 24 24" style="width:13px;height:13px;"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;
          });
          if (inspDlText && prevInspText) inspDlText.textContent = prevInspText;
        }, 2500);
        return;
      }
    } catch (err) {
      console.warn('[SPeCTRUM Pro] downloadSingleFile fetch failed, falling back:', err);
    }

    // Direct Chrome Download Fallback with enforced extension
    let fallbackExt = '.pdf';
    const badge = materialsDetectFileBadge(file.title, file.url);
    if (badge.label && badge.label !== 'FILE') {
      fallbackExt = `.${badge.label.toLowerCase()}`;
    }
    const cleanTitle = materialsSanitizeFilename(file.title);
    const filenameWithExt = cleanTitle.includes('.') ? cleanTitle : `${cleanTitle}${fallbackExt}`;
    let directUrl = file.realDownloadUrl || file.url;
    if (directUrl && directUrl.includes('/mod/resource/view.php') && !directUrl.includes('redirect=1')) {
      directUrl += (directUrl.includes('?') ? '&' : '?') + 'redirect=1';
    }

    if (chrome.downloads && chrome.downloads.download && directUrl) {
      chrome.downloads.download({
        url: directUrl,
        filename: `${courseCodeClean}/${filenameWithExt}`,
        saveAs: false
      });
    }

    dlBtns.forEach(btn => {
      btn.disabled = false;
      btn.style.opacity = '1';
    });
    if (inspDlText && prevInspText) inspDlText.textContent = prevInspText;
  }

  async function materialsDownloadCoursePack(course) {
    const courseFiles = [];
    (course.sections || []).forEach(sec => {
      (sec.files || []).forEach(f => {
        courseFiles.push({
          sectionFolder: materialsSanitizeFilename(sec.name),
          title: f.title,
          url: f.url
        });
      });
    });

    if (courseFiles.length === 0) {
      alert(`No downloadable files found in ${course.code}.`);
      return;
    }

    if (typeof JSZip === 'undefined') {
      alert('JSZip library is missing. Please reload the extension.');
      return;
    }

    if (materialsProgressContainer) {
      materialsProgressContainer.style.display = 'block';
      materialsProgressBarFill.style.width = '0%';
      materialsProgressPercent.textContent = '0%';
      materialsProgressStatusLabel.textContent = `Packaging ${course.code} Course Pack...`;
    }

    const zip = new JSZip();
    let totalSaved = 0;
    const currentPrefs = await chrome.storage.local.get(materialsDefaultSettings);
    const allowedExts = currentPrefs.extensions || materialsDefaultSettings.extensions;

    for (let i = 0; i < courseFiles.length; i++) {
      const item = courseFiles[i];
      const percent = Math.round(((i + 1) / courseFiles.length) * 85);
      if (materialsProgressBarFill) materialsProgressBarFill.style.width = `${percent}%`;
      if (materialsProgressPercent) materialsProgressPercent.textContent = `${percent}%`;
      if (materialsProgressCurrentFile) materialsProgressCurrentFile.textContent = item.title;
      if (materialsProgressFileCount) materialsProgressFileCount.textContent = `${i + 1} / ${courseFiles.length}`;

      try {
        const fileData = await materialsFetchFileWithRedirect(item.url, item.title, allowedExts);
        if (fileData && fileData.blob) {
          zip.folder(item.sectionFolder).file(fileData.filename, fileData.blob);
          totalSaved++;
        } else {
          const fallbackName = materialsSanitizeFilename(item.title).includes('.') ? materialsSanitizeFilename(item.title) : `${materialsSanitizeFilename(item.title)}.txt`;
          zip.folder(item.sectionFolder).file(fallbackName, `SPeCTRUM Academic Pack File\nCourse: ${course.code}\nResource: ${item.title}`);
          totalSaved++;
        }
      } catch (err) {
        const fallbackName = materialsSanitizeFilename(item.title).includes('.') ? materialsSanitizeFilename(item.title) : `${materialsSanitizeFilename(item.title)}.txt`;
        zip.folder(item.sectionFolder).file(fallbackName, `SPeCTRUM Academic Pack File\nCourse: ${course.code}\nResource: ${item.title}`);
        totalSaved++;
      }
    }

    if (materialsProgressStatusLabel) materialsProgressStatusLabel.textContent = 'Compressing Course Pack (.zip)...';
    if (materialsProgressBarFill) materialsProgressBarFill.style.width = '90%';
    if (materialsProgressPercent) materialsProgressPercent.textContent = '90%';

    const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    const cleanCode = materialsSanitizeFilename(course.code.replace(/[\/\\]+/g, '_'));
    const zipFilename = `${cleanCode}_CoursePack.zip`;
    const blobUrl = URL.createObjectURL(zipBlob);

    if (chrome.downloads && chrome.downloads.download) {
      chrome.downloads.download({ url: blobUrl, filename: zipFilename, saveAs: true });
    } else {
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = zipFilename;
      a.click();
    }

    if (materialsProgressBarFill) materialsProgressBarFill.style.width = '100%';
    if (materialsProgressPercent) materialsProgressPercent.textContent = '100%';
    if (materialsProgressStatusLabel) materialsProgressStatusLabel.textContent = `✔ Complete! (${totalSaved} files packaged)`;
    if (materialsProgressCurrentFile) materialsProgressCurrentFile.textContent = `Saved ${zipFilename}`;
    setTimeout(() => { if (materialsProgressContainer) materialsProgressContainer.style.display = 'none'; }, 3000);
  }

  // 5. Checkbox Cascade Helpers
  function materialsSyncCourseDomCheckboxes(course, courseEl) {
    const isCourseChecked = course.checked !== false;
    courseEl.querySelectorAll('.chk-section').forEach(sc => { sc.checked = isCourseChecked; });
    courseEl.querySelectorAll('.chk-file').forEach(fc => {
      fc.checked = isCourseChecked;
      fc.closest('.file-tree-item')?.classList.toggle('selected', isCourseChecked);
    });
    courseEl.classList.toggle('selected', isCourseChecked);
  }

  function materialsUpdateParentSectionCheckbox(sec, secItem) {
    const allChecked = sec.files.length > 0 && sec.files.every(f => f.checked !== false);
    const someChecked = sec.files.some(f => f.checked !== false);
    const secChk = secItem.querySelector('.chk-section');
    if (secChk) {
      secChk.checked = allChecked;
      secChk.indeterminate = !allChecked && someChecked;
    }
    sec.checked = allChecked;
  }

  function materialsUpdateParentCourseCheckbox(course, courseEl) {
    const allFiles = (course.sections || []).flatMap(s => s.files || []);
    const allChecked = allFiles.length > 0 && allFiles.every(f => f.checked !== false);
    const someChecked = allFiles.some(f => f.checked !== false);
    const courseChk = courseEl.querySelector('.chk-course');
    if (courseChk) {
      courseChk.checked = allChecked;
      courseChk.indeterminate = !allChecked && someChecked;
    }
    course.checked = allChecked;
    courseEl.classList.toggle('selected', allChecked || someChecked);
  }

  function materialsUpdateAllCounts() {
    let totalSelected = 0;
    let totalAvailable = 0;
    let totalSizeBytes = 0;

    materialsCoursesData.forEach(c => {
      (c.sections || []).forEach(s => {
        (s.files || []).forEach(f => {
          totalAvailable++;
          if (f.checked !== false) {
            totalSelected++;
            const meta = materialsGetFileMetadata(f, c);
            totalSizeBytes += (meta.sizeBytes || 0);
          }
        });
      });
    });

    const totalSizeMb = (totalSizeBytes / (1024 * 1024)).toFixed(1);

    if (materialsSelectedCountEl) {
      const fileWord = totalSelected === 1 ? materialsT('materials', 'fileSingle') : materialsT('materials', 'filePlural');
      materialsSelectedCountEl.textContent = `${totalSelected} ${fileWord}`;
    }
    const selectedSizeTextEl = document.getElementById('selected-size-text');
    if (selectedSizeTextEl) selectedSizeTextEl.style.display = 'none';

    if (materialsBtnDownloadText) materialsBtnDownloadText.textContent = `Download Selected (.zip)`;
    if (materialsSelectAllChk) {
      materialsSelectAllChk.checked = totalAvailable > 0 && totalSelected === totalAvailable;
      materialsSelectAllChk.indeterminate = totalSelected > 0 && totalSelected < totalAvailable;
    }
    if (materialsBtnDownloadZip) {
      materialsBtnDownloadZip.disabled = totalSelected === 0;
    }
    materialsUpdateSelectAllButtonState();
  }

  // 6. Filtering & Search
  function materialsApplyMaterialsFilters() {
    if (!materialsCourseTreeEl) return;
    const q = (materialsFilterSearchInput ? materialsFilterSearchInput.value : '').trim().toLowerCase();
    const ext = (materialsCurrentExtFilter || 'ALL').toUpperCase();

    const courseItems = materialsCourseTreeEl.querySelectorAll('.course-tree-item');

    courseItems.forEach(ci => {
      const courseId = ci.dataset.courseId;
      const course = materialsCoursesData.find(c => String(c.id) === String(courseId));
      if (!course) return;

      const courseTitle = (course.title || '').toLowerCase();
      const courseCode = (course.code || '').toLowerCase();
      const courseMatchesQuery = !q || courseTitle.includes(q) || courseCode.includes(q);

      let anyChildMatches = false;

      ci.querySelectorAll('.section-tree-item').forEach(secItem => {
        const secName = (secItem.dataset.secName || '').toLowerCase();
        const secMatchesQuery = !q || secName.includes(q);

        let anyFileInSecMatches = false;
        let secMatchingCount = 0;
        let secTotalCount = 0;

        secItem.querySelectorAll('.file-tree-item').forEach(fileItem => {
          const fileId = fileItem.dataset.fileId;
          const file = (course.sections || []).flatMap(s => s.files || []).find(f => String(f.id) === String(fileId));
          if (!file) return;

          secTotalCount++;
          const fileTitle = (file.title || '').toLowerCase();
          const fileMatchesQuery = !q || fileTitle.includes(q) || courseMatchesQuery || secMatchesQuery;

          let fileMatchesExt = true;
          if (ext !== 'ALL') {
            const badge = materialsDetectFileBadge(file);
            if (ext === 'PDF') fileMatchesExt = badge.label === 'PDF';
            else if (ext === 'PPTX') fileMatchesExt = (badge.label === 'PPTX' || badge.label === 'PPT');
            else if (ext === 'ZIP') fileMatchesExt = (badge.label === 'ZIP' || badge.label === 'RAR');
            else if (ext === 'DOCX') fileMatchesExt = (badge.label === 'DOCX' || badge.label === 'DOC');
            else if (ext === 'IPYNB') fileMatchesExt = (badge.label === 'IPYNB' || badge.label === 'PY');
            else fileMatchesExt = badge.label.includes(ext);
          }

          const visible = fileMatchesQuery && fileMatchesExt;
          fileItem.style.display = visible ? '' : 'none';
          if (visible) {
            anyFileInSecMatches = true;
            secMatchingCount++;
          }
        });

        const isSecVisible = (ext === 'ALL' && !q) ? true : anyFileInSecMatches;
        secItem.style.display = isSecVisible ? '' : 'none';
        if (isSecVisible) anyChildMatches = true;

        if (anyFileInSecMatches && (ext !== 'ALL' || q)) {
          secItem.classList.add('expanded');
        }

        const countBadge = secItem.querySelector('.section-count-badge');
        if (countBadge && secTotalCount > 0) {
          if (ext !== 'ALL' || q) {
            countBadge.textContent = materialsT('materials', 'matchingFiles', { count: secMatchingCount, total: secTotalCount });
          } else {
            const fWord = secTotalCount === 1 ? materialsT('materials', 'fileSingle') : materialsT('materials', 'filePlural');
            countBadge.textContent = `${secTotalCount} ${fWord}`;
          }
        }
      });

      ci.style.display = (anyChildMatches || (ext === 'ALL' && !q)) ? '' : 'none';
      if (anyChildMatches && (ext !== 'ALL' || q)) {
        ci.classList.add('expanded');
      }
    });
  }

  function bindMaterialsEventListeners() {
    // Extension filter pills
    document.querySelectorAll('.mat-ext-pill').forEach(pill => {
      pill.onclick = () => {
        document.querySelectorAll('.mat-ext-pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        materialsCurrentExtFilter = pill.dataset.ext || 'ALL';
        materialsApplyMaterialsFilters();
      };
    });

    // Sort dropdown
    const matSortSelect = document.getElementById('mat-sort-select');
    if (matSortSelect) {
      matSortSelect.onchange = () => {
        const mode = matSortSelect.value;
        const list = (typeof window !== 'undefined' && Array.isArray(window.coursesData)) ? window.coursesData : materialsCoursesData;
        list.forEach(c => {
          (c.sections || []).forEach(s => {
            if (mode === 'name') {
              s.files.sort((a, b) => a.title.localeCompare(b.title));
            } else {
              s.files.sort((a, b) => (a.id || '').localeCompare(b.id || '', undefined, { numeric: true }));
            }
          });
        });
        materialsRenderCourseTreeShells();
      };
    }

    // Search input & clear button
    const searchInput = document.getElementById('filter-search-input');
    const clearBtn = document.getElementById('btn-clear-search');
    if (searchInput) {
      searchInput.oninput = () => {
        const query = searchInput.value.trim();
        if (clearBtn) clearBtn.style.display = query ? 'block' : 'none';
        materialsApplyMaterialsFilters();
      };
    }

    if (clearBtn && searchInput) {
      clearBtn.onclick = () => {
        searchInput.value = '';
        clearBtn.style.display = 'none';
        materialsApplyMaterialsFilters();
      };
    }

    // Select All / Deselect All
    const btnSelectAllEl = document.getElementById('btn-select-all');
    if (btnSelectAllEl) {
      btnSelectAllEl.onclick = () => {
        const list = (typeof window !== 'undefined' && Array.isArray(window.coursesData)) ? window.coursesData : materialsCoursesData;
        let totalAvailable = 0;
        let totalSelected = 0;
        list.forEach(c => {
          (c.sections || []).forEach(s => {
            (s.files || []).forEach(f => {
              totalAvailable++;
              if (f.checked !== false) totalSelected++;
            });
          });
        });

        const targetChecked = !(totalAvailable > 0 && totalSelected === totalAvailable);

        list.forEach(c => {
          c.checked = targetChecked;
          (c.sections || []).forEach(s => {
            s.checked = targetChecked;
            (s.files || []).forEach(f => { f.checked = targetChecked; });
          });
        });

        document.querySelectorAll('.chk-course, .chk-section, .chk-file').forEach(chk => {
          chk.checked = targetChecked;
        });
        document.querySelectorAll('.file-tree-item, .course-tree-item').forEach(el => {
          el.classList.toggle('selected', targetChecked);
        });

        materialsUpdateAllCounts();
        materialsDebounceSaveCache();
      };
    }

    // Expand All Button
    if (materialsBtnToggleExpandAll) {
      materialsBtnToggleExpandAll.onclick = () => {
        materialsToggleExpandAllMaterials();
      };
    }

    // Rescan Button
    if (materialsBtnRescan) {
      materialsBtnRescan.onclick = async () => {
        materialsLogDiag('Materials', 'Rescan button clicked! Starting direct materials scan...');
        await materialsScanCourses(null, true);
      };
    }

    // Download Zip Button
    if (materialsBtnDownloadZip) {
      materialsBtnDownloadZip.onclick = async () => {
        const list = (typeof window !== 'undefined' && Array.isArray(window.coursesData)) ? window.coursesData : materialsCoursesData;
        const selectedFiles = [];
        list.forEach(c => {
          const courseFolder = `${materialsSanitizeFilename(c.code)} ${materialsSanitizeFilename(c.title)}`.trim();
          (c.sections || []).forEach(s => {
            const sectionFolder = materialsSanitizeFilename(s.name);
            (s.files || []).forEach(f => {
              if (f.checked !== false) {
                selectedFiles.push({
                  courseFolder,
                  sectionFolder,
                  title: f.title,
                  url: f.url
                });
              }
            });
          });
        });

        if (selectedFiles.length === 0) {
          alert(materialsT('materials', 'noFilesSelected'));
          return;
        }

        if (typeof JSZip === 'undefined') {
          alert('JSZip library is missing. Please reload the extension.');
          return;
        }

        if (materialsProgressContainer) materialsProgressContainer.style.display = 'block';
        if (materialsProgressBarFill) materialsProgressBarFill.style.width = '0%';
        if (materialsProgressPercent) materialsProgressPercent.textContent = '0%';
        if (materialsProgressStatusLabel) materialsProgressStatusLabel.textContent = 'Starting file download...';
        materialsBtnDownloadZip.disabled = true;

        const zip = new JSZip();
        let totalSaved = 0;
        let totalFailed = 0;

        let allowedExts = materialsDefaultSettings.extensions;
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          try {
            const currentPrefs = await chrome.storage.local.get(materialsDefaultSettings);
            if (currentPrefs && Array.isArray(currentPrefs.extensions) && currentPrefs.extensions.length > 0) {
              allowedExts = currentPrefs.extensions;
            }
          } catch (e) {}
        }

        for (let i = 0; i < selectedFiles.length; i++) {
          const item = selectedFiles[i];
          const percent = Math.round(((i + 1) / selectedFiles.length) * 85);

          if (materialsProgressBarFill) materialsProgressBarFill.style.width = `${percent}%`;
          if (materialsProgressPercent) materialsProgressPercent.textContent = `${percent}%`;
          if (materialsProgressCurrentFile) materialsProgressCurrentFile.textContent = item.title;
          if (materialsProgressFileCount) materialsProgressFileCount.textContent = `${i + 1} / ${selectedFiles.length}`;

          try {
            const fileData = await materialsFetchFileWithRedirect(item.url, item.title, allowedExts);
            if (fileData && fileData.blob) {
              const folderPath = `${item.courseFolder}/${item.sectionFolder}`;
              zip.folder(folderPath).file(fileData.filename, fileData.blob);
              totalSaved++;
            } else {
              totalFailed++;
            }
          } catch (e) {
            console.log(`Download item note for ${item.title}:`, e?.message || e);
            totalFailed++;
          }
        }

        if (materialsProgressStatusLabel) materialsProgressStatusLabel.textContent = 'Compressing organized .ZIP archive...';
        if (materialsProgressBarFill) materialsProgressBarFill.style.width = '90%';
        if (materialsProgressPercent) materialsProgressPercent.textContent = '90%';

        const zipBlob = await zip.generateAsync({
          type: 'blob',
          compression: 'DEFLATE',
          compressionOptions: { level: 6 }
        }, (meta) => {
          const p = Math.round(90 + (meta.percent * 0.10));
          if (materialsProgressBarFill) materialsProgressBarFill.style.width = `${p}%`;
          if (materialsProgressPercent) materialsProgressPercent.textContent = `${p}%`;
        });

        const timestamp = new Date().toISOString().slice(0, 10);
        const zipFilename = `SPeCTRUM_Materials_${timestamp}.zip`;
        const blobUrl = URL.createObjectURL(zipBlob);

        if (chrome.downloads && chrome.downloads.download) {
          chrome.downloads.download({
            url: blobUrl,
            filename: zipFilename,
            saveAs: true
          });
        } else {
          const a = document.createElement('a');
          a.href = blobUrl;
          a.download = zipFilename;
          a.click();
        }

        if (materialsProgressBarFill) materialsProgressBarFill.style.width = '100%';
        if (materialsProgressPercent) materialsProgressPercent.textContent = '100%';
        if (materialsProgressStatusLabel) materialsProgressStatusLabel.textContent = materialsT('materials', 'downloadComplete', { count: totalSaved });;
        if (materialsProgressCurrentFile) materialsProgressCurrentFile.textContent = 'Saved to your Downloads folder';
        if (materialsBtnDownloadText) materialsBtnDownloadText.textContent = '✔ Download Complete!';
        setTimeout(materialsUpdateAllCounts, 3500);
      };
    }
  }
