// Moved from popup/popup.js (DOMContentLoaded handler) in the file split; edit it here.
function popupBoot5() {
  hasPrivacyConsent = Boolean(privacyConsentStore && privacyConsentStore.privacyConsentAccepted);

  privacyConsentModal = document.getElementById('privacy-consent-modal');
  btnPrivacyConsentAgree = document.getElementById('btn-privacy-consent-agree');
  btnClosePrivacyConsentModal = document.getElementById('btn-close-privacy-consent-modal');
  btnReopenPrivacyDisclosure = document.getElementById('btn-reopen-privacy-disclosure');

  if (btnPrivacyConsentAgree) {
    btnPrivacyConsentAgree.addEventListener('click', async () => {
      hidePrivacyConsent();
      if (!hasPrivacyConsent) {
        hasPrivacyConsent = true;
        await chrome.storage.local.set({
          privacyConsentAccepted: true,
          privacyConsentDate: new Date().toISOString()
        });
        await handlePostConsentStartup();
      }
    });
  }

  if (btnClosePrivacyConsentModal) {
    btnClosePrivacyConsentModal.addEventListener('click', () => hidePrivacyConsent());
  }

  if (btnReopenPrivacyDisclosure) {
    btnReopenPrivacyDisclosure.addEventListener('click', () => showPrivacyConsent(true));
  }
}
