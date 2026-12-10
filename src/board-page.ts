// Isolated, top-frame reader. The verdict stays in Chrome's toolbar.
(() => {
  const scope = globalThis as typeof globalThis & {
    jobLensBrowse?: () => void;
  };
  if (scope.jobLensBrowse) {
    scope.jobLensBrowse();
    return;
  }
  let timer = 0,
    previous = "",
    stopped = false;
  const linked =
    location.hostname.endsWith(".linkedin.com") ||
    location.hostname === "linkedin.com";
  function schedule() {
    if (!stopped && !timer && !document.hidden)
      timer = window.setTimeout(scan, 350);
  }
  function description() {
    const path = location.pathname;
    if (
      linked
        ? !/^\/jobs(?:\/|$)/.test(path)
        : !/^\/(?:job|internship)\/detail\//.test(path)
    )
      return "";
    const find = (selectors: string) =>
      Array.from(document.querySelectorAll<HTMLElement>(selectors)).find(
        (n) => n.checkVisibility() && n.innerText.trim(),
      );
    const body = find(
      linked
        ? "#job-details, .jobs-description__content, .description__text .show-more-less-html__markup, [itemprop='description']"
        : "#internship_details, .internship_details, .detail_view, .internship_details_container, [itemprop='description']",
    );
    if (!body) return "";
    const title = find(
      linked
        ? ".job-details-jobs-unified-top-card__job-title, .top-card-layout__title, main h1"
        : ".heading_4_5.profile, .heading_2_4.heading_title, h1",
    );
    const company = find(
      linked
        ? ".job-details-jobs-unified-top-card__company-name, .topcard__org-name-link"
        : ".company_and_premium .company_name, .company_and_premium .link_display_like_text",
    );
    const place = find(
      linked
        ? ".topcard__flavor--bullet, .job-details-jobs-unified-top-card__primary-description-container .tvm__text:first-child"
        : "#location_names",
    );
    return [
      title && "Title: " + title.innerText.trim(),
      company && "Company: " + company.innerText.trim(),
      place && "Location: " + place.innerText.trim(),
      body.innerText.trim(),
    ]
      .filter(Boolean)
      .join("\n")
      .slice(0, 64000);
  }
  async function scan() {
    timer = 0;
    if (document.hidden || stopped) return;
    const text = description();
    const page = location.href;
    const key = page + "\n" + text;
    if (key === previous) return;
    previous = key;
    try {
      const response = await chrome.runtime.sendMessage({
        type: "browse-verdict",
        page,
        text,
      });
      if (response?.stop) stop();
      else if (!response?.ok && previous === key) previous = "";
    } catch {
      stop();
    }
  }
  function force() {
    previous = "";
    schedule();
  }
  const observer = new MutationObserver(schedule);
  function stop() {
    stopped = true;
    observer.disconnect();
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", force);
    try {
      chrome.runtime.onMessage.removeListener(message);
    } catch {
      /* extension reloaded */
    }
    delete scope.jobLensBrowse;
  }
  function message(
    msg: { type: string; origin?: string },
    _sender: chrome.runtime.MessageSender,
    reply: (value: boolean) => void,
  ) {
    if (msg.type === "stop-board" && msg.origin === location.origin + "/*") {
      stop();
      reply(true);
    }
  }
  scope.jobLensBrowse = force;
  chrome.runtime.onMessage.addListener(message);
  document.addEventListener("visibilitychange", force);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["hidden", "class"],
  });
  schedule();
})();
