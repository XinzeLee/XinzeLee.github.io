import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mainPages = [
  "index.html",
  "group.html",
  "research.html",
  "teaching.html",
  "publications.html",
  "service.html",
  "opensource.html",
  "sitestats.html",
];
const allPages = [...mainPages, "hiring.html", "postdoc.html"];
const errors = [];

for (const file of allPages) {
  const html = fs.readFileSync(path.join(root, file), "utf8");
  const urls = [...html.matchAll(/(?:href|src|poster)="([^"]+)"/g)].map(match => match[1]);
  for (const [, srcset] of html.matchAll(/srcset="([^"]+)"/g)) {
    for (const entry of srcset.split(",")) urls.push(entry.trim().split(/\s+/)[0]);
  }
  for (const value of urls) {
    const url = value.split("#")[0].split("?")[0];
    if (!url || /^(https?:|mailto:|data:)/.test(url)) continue;
    const decoded = decodeURIComponent(url);
    const target = path.resolve(root, path.dirname(file), decoded);
    if (path.relative(root, target).split(path.sep).includes(".legacy")) {
      errors.push(`${file}: references local-only figure ${decoded}`);
    }
    if (!fs.existsSync(target)) errors.push(`${file}: missing ${decoded}`);
  }
}

for (const file of mainPages) {
  const html = fs.readFileSync(path.join(root, file), "utf8");
  if (!html.includes('srcset="assets/XZL_photo.avif"')) errors.push(`${file}: missing optimized portrait`);
  for (const [video] of html.matchAll(/<video\b[^>]*>/g)) {
    if (!video.includes('preload="none"')) errors.push(`${file}: video should load on demand`);
  }
  const activeLinks = (html.match(/aria-current="page"/g) || []).length;
  if (activeLinks !== 1) errors.push(`${file}: expected one active navigation link`);
  for (const tag of ["html", "head", "body", "main", "aside"]) {
    const opens = (html.match(new RegExp(`<${tag}(?:\\s|>)`, "g")) || []).length;
    const closes = (html.match(new RegExp(`</${tag}>`, "g")) || []).length;
    if (opens !== closes) errors.push(`${file}: unbalanced ${tag} tags`);
  }
}

const publicFiles = [
  ...mainPages,
  "README.md",
  "assets/site.js",
].map(file => [file, fs.readFileSync(path.join(root, file), "utf8")]);
for (const [file, text] of publicFiles) {
  if (/href="postdoc\.html"/i.test(text)) {
    errors.push(`${file}: active postdoc link found`);
  }
  if (/Built for GitHub Pages|©\s*(?:<[^>]+>)*\s*Xinze Li/i.test(text)) {
    errors.push(`${file}: retired footer text found`);
  }
}

for (const file of allPages) {
  const html = fs.readFileSync(path.join(root, file), "utf8");
  if (!html.includes('src="assets/counter.js"')) errors.push(`${file}: missing visit counter beacon`);
}
if (/infinityfree/i.test(fs.readFileSync(path.join(root, "assets", "site.js"), "utf8"))) {
  errors.push("assets/site.js still references the retired InfinityFree counter");
}

const sitestats = fs.readFileSync(path.join(root, "sitestats.html"), "utf8");
const navOpen = sitestats.indexOf('href="opensource.html"');
const navStats = sitestats.indexOf('href="sitestats.html"');
if (navOpen < 0 || navStats < navOpen) errors.push("Site-stats nav link must follow Open-source Projects");
for (const marker of ['data-stat="total_hits"', 'data-stat="unique_visitors"', "data-visit-globe", "data-globe-tooltip", "data-stats-since", 'id="site-stats-data"', "assets/geo/ne_50m_land.js", "assets/sitestats.bundle.js"]) {
  if (!sitestats.includes(marker)) errors.push(`sitestats.html is missing ${marker}`);
}
if (/type="module"|importmap/.test(sitestats)) errors.push("sitestats.html must use classic scripts so it also works from file://");
for (const asset of ["assets/sitestats.bundle.js", "assets/geo/ne_50m_land.js", "src/sitestats/globe.js", "src/sitestats/main.js"]) {
  if (!fs.existsSync(path.join(root, asset))) errors.push(`Missing ${asset}`);
}
try {
  const siteStatsData = JSON.parse(fs.readFileSync(path.join(root, "data", "site_stats.json"), "utf8"));
  if (!Number.isFinite(siteStatsData.total_hits) || !Number.isFinite(siteStatsData.unique_visitors)) {
    errors.push("data/site_stats.json is missing numeric totals");
  }
  if (!Array.isArray(siteStatsData.locations) ||
      siteStatsData.locations.some(location => "lat" in location && (typeof location.lat !== "number" || typeof location.lon !== "number"))) {
    errors.push("data/site_stats.json locations need numeric lat/lon");
  }
} catch {
  errors.push("data/site_stats.json is missing or invalid");
}

const home = fs.readFileSync(path.join(root, "index.html"), "utf8");
const homeOrder = ["id=\"about\"", "id=\"news\"", "id=\"upcoming-sessions\"", "id=\"openings\"", "id=\"contact\"", "id=\"page-notes\""];
const homePositions = homeOrder.map(marker => home.indexOf(marker));
if (homePositions.some(position => position < 0) ||
    homePositions.some((position, index) => index > 0 && position < homePositions[index - 1])) {
  errors.push("Homepage sections are missing or out of order");
}
if (home.includes("news-category") || !home.includes("[Appointment]") || !home.includes("[Award]")) {
  errors.push("Homepage news is not the expected flat tagged feed");
}
for (const media of ["assets/intro.mp4", "assets/website_gen.mp4"]) {
  if (!home.includes(media)) errors.push(`Homepage is missing ${media}`);
}

const teaching = fs.readFileSync(path.join(root, "teaching.html"), "utf8");
for (const content of [
  "David Setor Agogo-Mawuli",
  "Outstanding Mentor Award (2026) - David Setor Agogo-Mawuli",
  "Anna Corbitt",
  "assets/teaching_awards_2026.webp",
  "assets/teaching_grad.webp",
  "assets/teaching_reu.webp",
  "assets/grad_course_outcome.mp4",
]) {
  if (!teaching.includes(content)) errors.push(`Teaching page is missing ${content}`);
}
if (!teaching.includes("class=\"teaching-split\"") ||
    !teaching.includes("class=\"section-media\"")) {
  errors.push("Teaching page is missing balanced media layout hooks");
}
if (!home.includes("class=\"contact-columns\"") || !home.includes("class=\"news-copy\"")) {
  errors.push("Homepage is missing balanced contact or news layout hooks");
}

const recruitment = [
  fs.readFileSync(path.join(root, "hiring.html"), "utf8"),
  fs.readFileSync(path.join(root, "postdoc.html"), "utf8"),
].join("\n");
const legacyScript = fs.readFileSync(path.join(root, "assets", "script.js"), "utf8");
if (recruitment.includes("themeBtn") || legacyScript.includes("localStorage.getItem(\"theme\")")) {
  errors.push("Retired theme switching is still present");
}

const publications = JSON.parse(
  fs.readFileSync(path.join(root, "assets", "publications.json"), "utf8").replace(/^\uFEFF/, "")
);
const keys = publications.map(item =>
  [item.title.toLowerCase(), item.publication.toLowerCase(), item.year, item.pages.replace(/\s/g, "")].join("|")
);
if (keys.length !== new Set(keys).size) errors.push("Duplicate publication records found");
const categoryCounts = Object.fromEntries(
  ["journal", "conference", "book", "other"].map(category => [
    category,
    publications.filter(item => item.category === category).length,
  ])
);
if (Object.values(categoryCounts).some(count => count === 0)) {
  errors.push("One or more publication categories is empty");
}
const magazineAsJournal = publications.some(
  item => /magazine/i.test(item.publication) && item.category === "journal"
);
if (magazineAsJournal) {
  errors.push("Magazine publications must be classified as other, not journal");
}
if (teaching.includes("Hui Cao")) {
  errors.push("Teaching page still lists Hui Cao");
}

const research = fs.readFileSync(path.join(root, "research.html"), "utf8");
const recruitmentCss = fs.readFileSync(path.join(root, "assets", "recruitment.css"), "utf8");
if (!/color:\s*#fff/.test(recruitmentCss) || !recruitmentCss.includes(".hiring-mailto")) {
  errors.push("Hiring apply email is missing forced white text styles");
}
for (const title of [
  "One-stop AI-based solutions for the modulation design of dual-active-bridge converters, 2020~2023",
  "Physics-in-architecture neural networks (PANN) for time-domain modeling of power converters, 2023~Now",
  "PE-GPT – the first AI agent in Power Electronics, 2023~Now",
  "Quantum computing for smart grid – cover story of Nature Review Electrical Engineering, 2026",
  "Physics-informed machine learning for power semiconductor fabrication modeling and optimization – Ion implantation and annealing as examples, 2026~Now",
  "Fundamentals of AI for power electronics – a comprehensive guideline from practitioners, 2026",
]) {
  if (!research.includes(title)) errors.push(`Research page is missing highlight: ${title}`);
}
for (const marker of [
  "assets/research/DAB-Modulation/Slide1.webp",
  "assets/research/PANN/Slide1.webp",
  "assets/research/PE-GPT/Slide1.webp",
  "assets/research/NREE/Fig0-1.webp",
  "assets/research/power%20semiconductor/implantation/",
  "assets/research/Fundamentals%20of%20AI%20for%20PE/Picture0.webp",
  "assets/pe-gpt.mp4",
  "type=\"video/mp4\"",
  "data-aspect=\"portrait\"",
  "research-carousel--portrait",
  "Ion implantation",
  "Annealing",
  "data-expand-cue",
  "data-lightbox-trigger",
  "10.1109/JESTPE.2021.3105522",
  "10.1109/TIE.2024.3406858",
  "10.1109/TIE.2024.3454408",
  "10.1038/s44287-026-00295-6",
  "data-research-highlight",
  "data-research-carousel",
]) {
  if (!research.includes(marker)) errors.push(`Research page is missing expected marker: ${marker}`);
}
if (research.includes("private-user-images.githubusercontent.com") ||
    research.includes("Machine-learning-optimized power electronics") ||
    research.includes("Wireless power transfer") ||
    research.includes("Closed-loop one-stop")) {
  errors.push("Research page still contains retired highlight content or JWT video URL");
}
const powerSemiBlock = research.split("power semiconductor")[1] || "";
if (/Associated papers/i.test(powerSemiBlock.split("Fundamentals of AI for power electronics")[0] || "")) {
  errors.push("Power Semiconductor highlight should not include an Associated papers block");
}
const siteJs = fs.readFileSync(path.join(root, "assets", "site.js"), "utf8");
if (!siteJs.includes("research-lightbox") || !siteJs.includes("closeLightbox")) {
  errors.push("site.js is missing research lightbox behavior");
}
const redesignCss = fs.readFileSync(path.join(root, "assets", "redesign.css"), "utf8");
if (!redesignCss.includes("research-highlight__cue") ||
    !redesignCss.includes("aspect-ratio: 3 / 4") ||
    !redesignCss.includes("research-lightbox")) {
  errors.push("redesign.css is missing highlight polish styles");
}

for (const file of mainPages) {
  const html = fs.readFileSync(path.join(root, file), "utf8");
  if (!html.includes('src="assets/formula-stream.js')) errors.push(`${file}: missing formula field script`);
}
if (/province level|refreshed every week/.test(sitestats)) {
  errors.push("sitestats.html lead should end after the since-date");
}
const globePanelCss = redesignCss.match(/\.globe-panel\s*\{[^}]*\}/)?.[0] || "";
if (!globePanelCss || /#000\b/.test(globePanelCss)) errors.push("Globe panel must not use the dark #000 background");
const globeBundle = fs.readFileSync(path.join(root, "assets", "sitestats.bundle.js"), "utf8");
if (!globeBundle.includes("teal-amber") || !globeBundle.includes("garnet-gold")) {
  errors.push("sitestats.bundle.js is stale; run npm run bundle for the current marker styles");
}
// Cache versions must describe the actual file, not a manually maintained date.
for (const file of mainPages) {
  const html = fs.readFileSync(path.join(root, file), "utf8");
  for (const match of html.matchAll(/(?:href|src)="(assets\/[^"?]+)\?v=([a-f0-9]{12})"/g)) {
    const hash = createHash("sha256").update(fs.readFileSync(path.join(root, match[1]))).digest("hex").slice(0, 12);
    if (hash !== match[2]) errors.push(`${file}: stale cache version for ${match[1]}`);
  }
}
for (const asset of ["assets/geo/ne_50m_land.js", "assets/sitestats.bundle.js"]) {
  if (!sitestats.includes(`${asset}?v=`)) errors.push(`Site-stats must version ${asset}`);
}
const embeddedStats = JSON.parse(sitestats.match(/<script type="application\/json" id="site-stats-data">([\s\S]*?)<\/script>/)?.[1] || "null");
const latestStats = JSON.parse(fs.readFileSync(path.join(root, "data", "site_stats.json"), "utf8"));
if (JSON.stringify(embeddedStats) !== JSON.stringify(latestStats)) errors.push("Site-stats embedded snapshot is stale; rebuild the pages");
if (!workflowIncludesBuild()) errors.push("Weekly visit-stats sync must rebuild and commit sitestats.html");
function workflowIncludesBuild() {
  const workflow = fs.readFileSync(path.join(root, ".github", "workflows", "update-visit-stats.yml"), "utf8");
  return workflow.includes("node scripts/build_redesign.mjs") && /git add[^\n]+sitestats\.html/.test(workflow);
}

const groupPage = fs.readFileSync(path.join(root, "group.html"), "utf8");
for (const marker of [
  "Group · People",
  "<h1>ASTRA Lab</h1>",
  "Next-generation <u>A</u>I for <u>S</u>emiconductors and power elec<u>T</u>ronics - <u>R</u>esearch and <u>A</u>dvancements",
  "Ad Astra Per Aspera — To the Stars through Hardships",
]) {
  if (!groupPage.includes(marker)) errors.push(`group.html is missing ${marker}`);
}
if (!/<a href="group\.html"[^>]*>Group<\/a>/.test(groupPage)) errors.push("Nav label for group.html must stay Group");

const gitignore = fs.readFileSync(path.join(root, ".gitignore"), "utf8");
if (!gitignore.split(/\r?\n/).includes("/.legacy/")) {
  errors.push(".gitignore must exclude the local .legacy archive");
}
if (!/^hosting\/\*$/m.test(gitignore) || !/^!hosting\/README\.md$/m.test(gitignore)) {
  errors.push(".gitignore must ignore hosting/* while keeping hosting/README.md");
}
if (!/^\.dev\.vars$/m.test(gitignore) || !/^\.env$/m.test(gitignore)) {
  errors.push(".gitignore must ignore .dev.vars and .env");
}
const visitStats = JSON.parse(fs.readFileSync(path.join(root, "data", "visit_stats.json"), "utf8").replace(/^\uFEFF/, ""));
if (visitStats.ok !== true || typeof visitStats.total_hits !== "number") {
  errors.push("data/visit_stats.json must be a weekly Cloudflare /stats copy with ok:true");
}
if (visitStats.visitors || /"hash"\s*:/.test(JSON.stringify(visitStats))) {
  errors.push("data/visit_stats.json must not include raw visitor hashes");
}
if (!fs.existsSync(path.join(root, ".github", "workflows", "update-visit-stats.yml"))) {
  errors.push("Missing weekly visit-stats workflow");
}
const workflow = fs.readFileSync(path.join(root, ".github", "workflows", "update-visit-stats.yml"), "utf8");
for (const marker of ["secrets.COUNTER_API_KEY", "data/visit_stats.json", "data/site_stats.json", "scripts/geocode_visits.mjs", "0 12 * * 1"]) {
  if (!workflow.includes(marker)) errors.push(`update-visit-stats.yml is missing ${marker}`);
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

console.log(`Validated ${allPages.length} pages and ${publications.length} publications.`);
console.log(categoryCounts);
