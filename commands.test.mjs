import test from "node:test";
import assert from "node:assert/strict";
import { interpret, visibleJobs, empty } from "./app/commands.ts";
import { blank, evaluate } from "./app/match.ts";
const rows = ["Fresher", "0-3 yrs", "2-5 yrs", "Fresher"].map((experience, i) =>
  evaluate(
    {
      title: "Engineer " + (i + 1),
      url: "https://example.com/" + i,
      company: "Test",
      experience,
      location: i === 3 ? "Delhi" : "Hyderabad, India",
      mode: i === 1 ? "office" : "remote",
      skills:
        i === 0
          ? ["SQL"]
          : i === 3
            ? ["SQL", "Python", "Java"]
            : ["SQL", "Java"],
    },
    { ...blank, skills: "SQL, Python" },
  ),
);
const run = (q, state = empty()) => interpret(q, rows, [rows[1]], state, []);
const urls = (a) => visibleJobs(rows, a.view).map((j) => j.url);
test("chat filters stack and reset", () => {
  const a = run("Show only fresher roles in Hyderabad");
  assert.deepEqual(urls(a), [rows[0].url, rows[1].url]);
  const b = run("Only remote", a.view);
  assert.deepEqual(urls(b), [rows[0].url]);
  assert.equal(urls(run("Clear filters", b.view)).length, 4);
});
test("top roles and numbered comparisons follow visible order", () => {
  assert.deepEqual(run("Compare my top three jobs.").compare, [
    rows[0].url,
    rows[3].url,
    rows[1].url,
  ]);
  assert.deepEqual(run("Compare jobs 1 and 3").compare, [
    rows[0].url,
    rows[1].url,
  ]);
  assert.equal(run("compare jobs 1 and 9").compare, undefined);
});
test("explain and bookmark individual roles", () => {
  assert.equal(run("Save job 1").bookmark, rows[0].url);
  const a = run("Explain the second one");
  assert.equal(a.detail, rows[3].url);
  assert.match(a.answer, /Java/);
  assert.match(run("show saved jobs").answer, /Engineer 2/);
});
test("minimum score and unavailable locations", () => {
  assert.equal(urls(run("Show roles above 50%")).length, 2);
  assert.equal(urls(run("At least 50 percent")).length, 4);
  assert.equal(urls(run("Only roles in Pune")).length, 0);
});
test("pass through fresh searches and program questions", () => {
  for (const q of [
    "Find Python jobs",
    "Compare the programs",
    "Which course covers Python?",
    "What is the fee?",
  ])
    assert.equal(run(q), undefined);
});

import { portalRequest } from "./app/commands.ts";
test("split portal keywords from explicit filters", () => {
  assert.deepEqual(portalRequest("Find remote Python jobs in Hyderabad"), {
    text: "Find jobs for Python",
    filter: "Only Hyderabad remote",
  });
  assert.equal(portalRequest("What are the fees?"), undefined);
});
