import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { BUSY_DIGEST, CampusError } from "../src/shared/http/errors";
import { PLACEMENT_PAGES, placementTarget } from "../src/features/placement/lib/page-paths";

const id = "0b7c1c1e-5a52-4c39-9d5e-2f6f1f0f9a11";

test("the page list matches the placement page folders, so a real page never answers 404", () => {
  const root = path.join(process.cwd(), "src/app/placement");
  const folders = readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith("[") && existsSync(path.join(root, d.name, "page.tsx")))
    .map((d) => d.name);
  assert.deepEqual([...PLACEMENT_PAGES].sort(), folders.sort());
  // Folders with an [id] page: their fixed pages must not be read as record ids.
  for (const folder of readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()))
    for (const child of readdirSync(path.join(root, folder.name), { withFileTypes: true }))
      if (child.isDirectory() && !child.name.startsWith("[") && existsSync(path.join(root, folder.name, child.name, "page.tsx")))
        assert.equal(placementTarget(`/placement/${folder.name}/${child.name}`), null, `${folder.name}/${child.name}`);
});

test("wrong placement addresses are missing, records are looked up and other pages are left alone", () => {
  for (const p of ["/placement/nothing", "/placement/students", "/placement/drives/123", `/placement/companies/${id}x`, "/placement/assistants/other", "/placement/categories/other", "/placement/team/officers/x"])
    assert.equal(placementTarget(p), "missing", p);
  for (const kind of ["approvals", "companies", "drive-requests", "drives", "students"])
    assert.deepEqual(placementTarget(`/placement/${kind}/${id}`), { kind, id });
  assert.deepEqual(placementTarget(`/placement/team/officers/${id}`), { kind: "officers", id });
  for (const p of ["/placement", "/placement/", "/placement/overview", "/placement/drives", "/placement/departments", "/placement/drives/new", "/placement/companies/new", "/placement/companies/invite", "/placement/assistants/friday", "/placement/categories/medium", `/placement/students-ranking/${id}`, "/student/dashboard"])
    assert.equal(placementTarget(p), null, p);
});

test("only too many requests carries the please-wait mark", () => {
  assert.equal(new CampusError(429, "x").digest, BUSY_DIGEST);
  assert.equal(new CampusError(503, "x").digest, undefined);
});
