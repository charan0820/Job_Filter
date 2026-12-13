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
  let screened:
    | {
        page: string;
        text: string;
        token: string;
        title: string;
        postingTitle?: string;
      }
    | undefined;
  const linked =
    location.hostname.endsWith(".linkedin.com") ||
    location.hostname === "linkedin.com";
  function schedule() {
    if (!stopped && !timer && !document.hidden)
      timer = window.setTimeout(scan, 350);
  }
  function description() {
    const path = location.pathname;
    const find = (selectors: string) =>
      Array.from(document.querySelectorAll<HTMLElement>(selectors)).find(
        (n) => n.checkVisibility() && n.innerText.trim(),
      );
    if (/^(?:www\.)?unstop\.com$/.test(location.hostname)) {
      if (!/^\/(?:jobs|internships)\/[\w-]+-\d+(?:\/amp)?\/?$/i.test(path))
        return "";
      const title = find(".my_sect h1") ?? find("h1");
      const body = find("#tab-detail");
      if (!title || !body) return "";
      const company = title
        .closest(".my_sect")
        ?.querySelector<HTMLElement>("h2");
      const eligibility = find(".el-name")?.parentElement?.innerText.trim();
      return [
        "Title: " + title.innerText.trim(),
        company && "Company: " + company.innerText.trim(),
        eligibility,
        body.innerText.trim(),
      ]
        .filter(Boolean)
        .join("\n")
        .slice(0, 64000);
    }
    if (/^(?:(?:in|www)\.)?indeed\.com$/.test(location.hostname)) {
      // Indeed can render the first panel before it attaches the selected job key.
      if (
        !/^\/(?:m\/)?viewjob\/?$/i.test(path) &&
        !/^[a-f\d]{16}$/i.test(
          new URLSearchParams(location.search).get("vjk") ?? "",
        )
      )
        return "";
      if (!/^\/(?:m\/viewjob|viewjob|jobs|[^/]+-jobs\.html)\/?$/i.test(path))
        return "";
      const body = find(
        "#jobDescriptionText, [data-testid='vj-job-description-heading']",
      );
      const title = find(
        "[data-testid='vj-job-title'], [data-testid='jobsearch-JobInfoHeader-title'], .jobsearch-JobInfoHeader-title",
      );
      if (!body || !title) return "";
      const description =
        body.id === "jobDescriptionText"
          ? body.innerText.trim()
          : body.parentElement?.innerText
              .trim()
              .slice(body.innerText.trim().length)
              .trim();
      if (!description) return "";
      const metadata = find("[data-testid='company-info-metadata']");
      const company = find(
        "[data-testid='inlineHeader-companyName'], [data-testid='company-info-metadata'] a",
      );
      const companyName = company?.innerText.trim();
      const parts = metadata?.innerText
        .trim()
        .split(/\n+/)
        .map((part) => part.trim());
      const place =
        find(
          "[data-testid='inlineHeader-companyLocation'], [data-testid='job-location']",
        )?.innerText.trim() ||
        (parts?.length === 2 && companyName === parts[0] ? parts[1] : "");
      const summary = find(
        "[data-testid='structured-job-summary'], #salaryInfoAndJobType",
      );
      const pay = summary?.innerText
        .split("\n")
        .map((s) => s.trim())
        .find((s) => /^[₹$£€]\s*\d/.test(s));
      return [
        "Title: " + title.innerText.trim(),
        companyName && "Company: " + companyName,
        place && "Location: " + place,
        pay && "Compensation: " + pay,
        description,
      ]
        .filter(Boolean)
        .join("\n")
        .slice(0, 64000);
    }
    if (/^(?:www\.)?naukri\.com$/.test(location.hostname)) {
      if (!/^\/job-listings-[^/]+\/?$/i.test(path)) return "";
      const title = find("h1[class*='jd-header-title']") ?? find("main h1");
      const body = find(
        "[class*='styles_JDC__dang-inner-html'], .dang-inner-html, [itemprop='description']",
      );
      if (!title || !body) return "";
      const fields = [
        ["Company", "[class*='styles_jd-header-comp-name'] a:first-child"],
        ["Location", "[class*='styles_jhc__location']"],
        ["Experience", "[class*='styles_jhc__exp__']"],
        ["Work mode", "[class*='styles_jhc__wfhmode__']"],
        ["Compensation", "[class*='styles_jhc__salary']"],
      ];
      const lines = ["Title: " + title.innerText.trim()];
      for (const [label, selector] of fields) {
        const value = find(selector)?.innerText.trim().replace(/\s+/g, " ");
        if (value) {
          const range =
            label === "Experience" &&
            /^\d+(?:\.\d+)?\s*[-–]\s*\d+(?:\.\d+)?\s*years?$/i.test(value);
          lines.push(
            (range ? "Advertised experience range" : label) + ": " + value,
          );
        }
      }
      return [...lines, body.innerText.trim()].join("\n").slice(0, 64000);
    }
    if (
      linked
        ? !/^\/jobs(?:\/|$)/.test(path)
        : !/^\/(?:job|internship)\/detail\//.test(path)
    )
      return "";
    let body = find(
      linked
        ? "#job-details, .jobs-description__content, .description__text .show-more-less-html__markup, [itemprop='description']"
        : "#internship_details, .internship_details, .detail_view, .internship_details_container, [itemprop='description']",
    );
    if (!body && linked) {
      const heading = Array.from(
        document.querySelectorAll<HTMLElement>("h1,h2,h3,[role=heading]"),
      ).find(
        (n) =>
          n.checkVisibility() && /^About the job$/i.test(n.innerText.trim()),
      );
      // Signed-in job details can have a heading and content without stable CSS classes.
      for (
        let section = heading?.parentElement;
        section && !section.matches("main,body,html");
        section = section.parentElement
      ) {
        if (
          Array.from(
            section.querySelectorAll<HTMLElement>("h1,h2,h3,[role=heading]"),
          ).some((n) =>
            /^(More jobs|About the company|People you can reach out to|Set alert for similar jobs)$/i.test(
              n.innerText.trim(),
            ),
          )
        )
          break;
        if (
          section.innerText.trim().length >
          heading!.innerText.trim().length + 30
        ) {
          body = section;
          break;
        }
      }
    }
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
    const pageTitle =
      linked && /^\/jobs\/view\//.test(path)
        ? /^(?:\(\d+\)\s*)?(.+?) \| (.+?) \| LinkedIn$/.exec(document.title)
        : null;
    const role = title?.innerText.trim() || pageTitle?.[1];
    const employer = company?.innerText.trim() || pageTitle?.[2];
    let locationText = place?.innerText.trim();
    let employment: string | undefined;
    if (linked && role && employer) {
      const employerLink = Array.from(
        document.querySelectorAll<HTMLAnchorElement>('a[href*="/company/"]'),
      ).find((a) => a.checkVisibility() && a.innerText.trim() === employer);
      for (
        let card = employerLink?.parentElement;
        card && !card.contains(body) && !card.matches("main,body,html");
        card = card.parentElement
      ) {
        const header = card.innerText;
        if (!header.includes(role)) continue;
        // The detail header places the location immediately before the posting age.
        locationText ||= header
          .match(
            /(?:^|\n)([^·\n]{2,120}?)\s*·\s*(?:Reposted\s+)?(?:\d+\s+(?:minute|hour|day|week|month|year)s?\s+ago|just now)\b/i,
          )?.[1]
          .trim();
        const types = header
          .split(/\n|·/)
          .map((part) => part.trim())
          .filter(
            (part) =>
              /^(full[- ]time|part[- ]time|contract|temporary|internship|apprenticeship|volunteer)$/i.test(
                part,
              ) && part !== role,
          );
        if (new Set(types).size === 1) employment = types[0];
        if (
          employment ||
          /(?:^|\n)(?:Easy Apply|Apply|Save)(?:\n|$)/.test(header)
        )
          break;
      }
    }
    return [
      role && "Title: " + role,
      employer && "Company: " + employer,
      locationText && "Location: " + locationText,
      employment && "Employment type: " + employment,
      body.innerText.trim(),
    ]
      .filter(Boolean)
      .join("\n")
      .slice(0, 64000);
  }
  async function scan() {
    timer = 0;
    if (document.hidden || stopped) return;
    const visibleText = description();
    const page = location.href;
    // Results pages can change the selected posting URL before replacing its detail panel.
    const text =
      screened && screened.page !== page && screened.text === visibleText
        ? ""
        : visibleText;
    const key = page + "\n" + text;
    if (key === previous) return;
    previous = key;
    try {
      const response = await chrome.runtime.sendMessage({
        type: "browse-verdict",
        page,
        text,
      });
      if (
        text &&
        response?.ok &&
        previous === key &&
        !stopped &&
        !(
          screened?.page === page &&
          screened.text === text &&
          screened.title === response.title
        )
      ) {
        screened = {
          page,
          text,
          token: crypto.randomUUID(),
          title: response.title,
          postingTitle: response.postingTitle,
        };
        void chrome.runtime
          .sendMessage({ type: "current-match-ready", page })
          .catch(() => {});
      }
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
    msg: { type: string; origin?: string; token?: string },
    sender: chrome.runtime.MessageSender,
    reply: (value: unknown) => void,
  ) {
    if (msg.type === "current-match" && sender.id === chrome.runtime.id) {
      if (
        !screened ||
        stopped ||
        screened.page !== location.href ||
        screened.text !== description()
      ) {
        reply(null);
        return;
      }
      if (msg.token !== undefined && msg.token !== screened.token) {
        reply(null);
        return;
      }
      reply({
        page: screened.page,
        title: screened.title,
        postingTitle: screened.postingTitle,
        token: screened.token,
        ...(msg.token ? { text: screened.text } : {}),
      });
      return;
    }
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
