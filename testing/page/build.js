// Builds the shared testing page from the manual: reads the cases in testing/TESTING-MANUAL.md,
// puts them into template.html, and writes frontend/public/testing.html (served at /testing.html).
// Run after editing the manual: node testing/page/build.js
const fs = require("fs");
const path = require("path");

const manual = fs.readFileSync(path.join(__dirname, "..", "TESTING-MANUAL.md"), "utf8").replace(/\r\n/g, "\n");
const phases = [];
const cases = [];
let phase = null;

for (const block of manual.split(/\n(?=## |\*\*P\d-\d\d · )/)) {
  const heading = block.match(/^## (Phase \d[^\n]*)/);
  if (heading) {
    phase = { id: "ph" + heading[1].match(/Phase (\d)/)[1], title: heading[1].trim() };
    phases.push(phase);
    continue;
  }
  const head = block.match(/^\*\*(P\d-\d\d) · ([^*]+)\*\*(?: \*\(([^)]*)\)\*)?/);
  if (!head || !phase) continue;
  const field = (name) => (block.match(new RegExp("^" + name + ": (.*)$", "m")) || [])[1]?.trim() ?? "";
  const signIn = field("Sign in as");
  const title = head[2].trim();
  cases.push({
    id: head[1],
    phase: phase.id,
    title: title.replace(/ \((negative[^)]*)\)$/, ""),
    negative: /\(negative/.test(title),
    note: head[3] || "",
    signIn,
    accounts: [...new Set(signIn.match(/[a-z.]+@bpms\.local/g) || [])],
    screen: field("Screen"),
    steps: field("Steps"),
    expected: field("Expected"),
  });
}

const missing = cases.filter((c) => !c.signIn || !c.screen || !c.steps || !c.expected).map((c) => c.id);
if (missing.length) throw new Error("Cases missing a field: " + missing.join(", "));

const html = fs.readFileSync(path.join(__dirname, "template.html"), "utf8")
  .replace("/*PHASES*/[]", JSON.stringify(phases))
  .replace("/*CASES*/[]", JSON.stringify(cases));
const out = path.join(__dirname, "..", "..", "frontend", "public", "testing.html");
fs.writeFileSync(out, html);
console.log(`${phases.length} phases, ${cases.length} cases -> frontend/public/testing.html`);
