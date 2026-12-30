import test from "node:test";
import assert from "node:assert/strict";
import { parseJobs, evaluate, blank } from "./app/match.ts";
const [job] = parseJobs(
  "AI Engineer at Example\nLocation: Hyderabad, India | Mode: hybrid | Experience: 0-3 yrs | Skills: Python, SQL, FastAPI, LangChain, LangGraph\nMatched terms: python, sql\nhttps://example.com/role",
);
test("parses portal fields", () => {
  assert.equal(job.company, "Example");
  assert.equal(job.title, "AI Engineer");
  assert.equal(job.skills.length, 5);
  assert.equal(job.url, "https://example.com/role");
});
test("skill coverage explains specific gaps", () => {
  const r = evaluate(job, { ...blank, skills: "Python, SQL, FastAPI" });
  assert.equal(r.score, 60);
  assert.deepEqual(r.missing, ["LangChain", "LangGraph"]);
});
test("missing evidence stays unscored", () => {
  assert.equal(evaluate(job, blank).score, null);
  assert.equal(
    evaluate({ ...job, skills: [] }, { ...blank, skills: "Python" }).score,
    null,
  );
});
test("weights account for location, experience, title and work mode", () => {
  const p = {
    skills: "Python, SQL, FastAPI",
    years: "2",
    mode: "office",
    city: "Hyderabad",
    role: "AI Engineer",
  };
  assert.equal(evaluate(job, p).score, 71);
  assert.equal(evaluate({ ...job, mode: "" }, p).score, 75);
});
test("aliases and repeated skills count only once", () => {
  const r = evaluate(
    { ...job, skills: ["JS", "JavaScript", "SQL"] },
    { ...blank, skills: "javascript" },
  );
  assert.equal(r.score, 50);
});
test("ignore invalid application links", () => {
  assert.equal(parseJobs("Title\njavascript:alert(1)").length, 0);
});
