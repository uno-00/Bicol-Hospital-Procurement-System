// Builds the shared testing page from the manuals: reads the cases in testing/TESTING-MANUAL.md (Batch 1)
// and testing/TESTING-MANUAL-BATCH2.md (Batch 2), puts them into template.html, and writes
// frontend/public/testing.html (served at /testing.html).
// Run after editing the manual: node testing/page/build.js
const fs = require("fs");
const path = require("path");

const MANUALS = [
  { batch: 1, file: "TESTING-MANUAL.md", prefix: "ph" },
  { batch: 2, file: "TESTING-MANUAL-BATCH2.md", prefix: "b2p" },
];
const phases = [];
const cases = [];

for (const { batch, file, prefix } of MANUALS) {
  const manual = fs.readFileSync(path.join(__dirname, "..", file), "utf8").replace(/\r\n/g, "\n");
  let phase = null;

  for (const block of manual.split(/\n(?=## |\*\*(?:P\d|B2)-\d\d · )/)) {
    const heading = block.match(/^## ((?:Phase|Part) \d[^\n]*)/);
    if (heading) {
      phase = { id: prefix + heading[1].match(/(?:Phase|Part) (\d)/)[1], title: heading[1].trim(), batch };
      phases.push(phase);
      continue;
    }
    const head = block.match(/^\*\*((?:P\d|B2)-\d\d) · ([^*]+)\*\*(?: \*\(([^)]*)\)\*)?/);
    if (!head || !phase) continue;
    const field = (name) => (block.match(new RegExp("^" + name + ": (.*)$", "m")) || [])[1]?.trim() ?? "";
    const signIn = field("Sign in as");
    const title = head[2].trim();
    cases.push({
      id: head[1],
      phase: phase.id,
      batch,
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
}

if (new Set(cases.map((c) => c.id)).size !== cases.length) throw new Error("Duplicate case ids");
const missing = cases.filter((c) => !c.signIn || !c.screen || !c.steps || !c.expected).map((c) => c.id);
if (missing.length) throw new Error("Cases missing a field: " + missing.join(", "));

const html = fs.readFileSync(path.join(__dirname, "template.html"), "utf8")
  .replace("/*PHASES*/[]", JSON.stringify(phases))
  .replace("/*CASES*/[]", JSON.stringify(cases));
const out = path.join(__dirname, "..", "..", "frontend", "public", "testing.html");
fs.writeFileSync(out, html);
console.log(`${phases.length} sections, ${cases.length} cases -> frontend/public/testing.html`);
