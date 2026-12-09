// A JSON feed is a single document. Signal once, when the user views it.
(() => {
  function ready() {
    if (document.hidden) return;
    document.removeEventListener("visibilitychange", ready);
    try {
      if (chrome.runtime?.id)
        void chrome.runtime
          .sendMessage({ type: "remote-feed-ready" })
          .catch(() => {});
    } catch {
      // A waiting tab can outlive the installed extension.
    }
  }
  if (document.hidden) document.addEventListener("visibilitychange", ready);
  else ready();
})();
