import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
const base = "/job-lens-pilot/jobs";
const jobs = [
  {
    id: "backend",
    title: "Backend Engineer",
    description: "Paid position. Required skills: Python, SQL.",
  },
  {
    id: "sales",
    title: "Sales Executive",
    description: "Paid position. Required skills: SQL.",
  },
];
export function startPilot() {
  const server = createServer((req, res) => {
    const path = new URL(req.url, "http://localhost").pathname;
    const job = jobs.find((j) => path === base + "/" + j.id);
    if (path !== base && !job) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    const cards = jobs
      .map(
        (j) =>
          `<article data-job-card data-job-id="${j.id}"><a data-posting data-field="title" href="${base}/${j.id}">${j.title}</a><p data-field="company">Pilot Works</p><p data-field="location">Hyderabad</p></article>`,
      )
      .join("");
    const data = job
      ? JSON.stringify({
          "@type": "JobPosting",
          identifier: job.id,
          url: base + "/" + job.id,
          title: job.title,
          description: job.description,
          hiringOrganization: { name: "Pilot Works" },
          jobLocation: { address: { addressLocality: "Hyderabad" } },
          baseSalary: {
            currency: "INR",
            value: { minValue: 25000, maxValue: 35000, unitText: "MONTH" },
          },
        })
      : "";
    res.end(
      `<!doctype html><title>Job Lens local pilot</title><main><h1>${job?.title ?? "Pilot openings"}</h1>${job ? `<p>${job.description}</p><script type="application/ld+json">${data}</script>` : `<section data-job-results>${cards}</section>`}</main>`,
    );
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(41739, "127.0.0.1", () => resolve(server));
  });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await startPilot();
  console.log("Open http://127.0.0.1:41739" + base);
}
