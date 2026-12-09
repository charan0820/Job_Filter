// Standalone isolated-world entry. All page data is validated again by the worker.
(() => {
  if (location.origin !== "http://127.0.0.1:41739") return;
  const scope = globalThis as typeof globalThis & { jobLensStop?: () => void };
  scope.jobLensStop?.();
  let timer = 0,
    previous = "",
    active = true;
  let watched: Element | null = null;
  const observer = new MutationObserver(() => {
    if (watched !== document.querySelector("main")) watch();
    else schedule();
  });
  function schedule() {
    clearTimeout(timer);
    if (active && !document.hidden) timer = window.setTimeout(scan, 220);
  }
  async function scan() {
    if (
      !active ||
      document.hidden ||
      !/^\/job-lens-pilot\/jobs(?:\/|$)/.test(location.pathname)
    )
      return;
    const root =
      document.querySelector("[data-job-results]") ??
      document.querySelector("main") ??
      document.body;
    const scripts: string[] = [];
    let size = 0;
    for (const s of document.querySelectorAll(
      'script[type="application/ld+json"]',
    )) {
      const v = s.textContent ?? "";
      if (scripts.length >= 48 || (size += v.length) > 256000) break;
      scripts.push(v);
    }
    const cards = Array.from(
      root.querySelectorAll<HTMLElement>("[data-job-card]"),
    )
      .filter((card) => card.checkVisibility())
      .slice(0, 200)
      .map((card) => {
        const read = (key: string) =>
          card
            .querySelector('[data-field="' + key + '"]')
            ?.textContent?.trim()
            .slice(0, 64000);
        return {
          identifier: card.dataset.jobId,
          title: read("title"),
          url: card.querySelector("a[data-posting]")?.getAttribute("href"),
          applicationUrl: card
            .querySelector("a[data-apply]")
            ?.getAttribute("href"),
          hiringOrganization: { name: read("company") },
          jobLocation: { address: { addressLocality: read("location") } },
          employmentType: read("employment"),
          description: read("description"),
          skills: read("skills"),
          experienceRequirements: read("experience"),
          jobLocationType: read("workMode"),
          incentiveCompensation: read("pay"),
          datePosted: read("posted"),
          validThrough: read("deadline"),
          closed:
            card.dataset.closed === "true"
              ? true
              : card.dataset.closed === "false"
                ? false
                : undefined,
        };
      });
    const packet = { type: "discovery", page: location.href, scripts, cards };
    const signature = JSON.stringify(packet);
    if (signature === previous || signature.length > 1000000) return;
    try {
      // A reloaded extension can invalidate this tab before sendMessage returns a promise.
      const response = await chrome.runtime.sendMessage(packet);
      if (response?.ok) previous = signature;
      else if (response?.disabled) stop();
    } catch {
      stop();
    }
  }
  function watch() {
    observer.disconnect();
    watched = document.querySelector("main");
    previous = "";
    if (
      !document.hidden &&
      /^\/job-lens-pilot\/jobs(?:\/|$)/.test(location.pathname)
    ) {
      observer.observe(
        document.querySelector("main") ?? document.documentElement,
        {
          childList: true,
          subtree: true,
          characterData: true,
          attributes: true,
          attributeFilter: ["href", "data-job-id", "data-closed"],
        },
      );
      const main = document.querySelector("main");
      if (main?.parentElement)
        observer.observe(main.parentElement, { childList: true });
      schedule();
    }
  }
  const navigation = (window as Window & { navigation?: EventTarget })
    .navigation;
  navigation?.addEventListener("currententrychange", watch);
  function stop() {
    if (!active) return;
    active = false;
    observer.disconnect();
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", watch);
    window.removeEventListener("popstate", watch);
    navigation?.removeEventListener("currententrychange", watch);
    if (scope.jobLensStop === stop) delete scope.jobLensStop;
    try {
      chrome.runtime.onMessage.removeListener(message);
    } catch {
      // Chrome already disposed of the old extension's listeners.
    }
  }
  function message(m: { type: string }) {
    if (m.type === "stop-discovery") stop();
  }
  chrome.runtime.onMessage.addListener(message);
  scope.jobLensStop = stop;
  document.addEventListener("visibilitychange", watch);
  window.addEventListener("popstate", watch);
  watch();
})();
