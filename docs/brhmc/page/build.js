// Builds frontend/public/questions.html from shell.html and questions.js (the questions and phases).
// node docs/brhmc/page/build.js
const fs = require("fs");
const path = require("path");

const here = __dirname;
const root = path.join(here, "..", "..", "..");
const shell = fs.readFileSync(path.join(here, "shell.html"), "utf8");
const style = fs.readFileSync(path.join(here, "style.css"), "utf8");
const questions = fs.readFileSync(path.join(here, "questions.js"), "utf8");

const page = shell.replace("/*STYLE*/", `<style>\n${style.trim()}\n</style>`).replace("/*QUESTIONS*/", questions.trim());
const out = path.join(root, "frontend", "public", "questions.html");

fs.writeFileSync(out, page);

const count = (questions.match(/^\s*\{ id: "[^"]+", phase:/gm) || []).length;
console.log(`${count} questions -> ${path.relative(root, out)}`);
