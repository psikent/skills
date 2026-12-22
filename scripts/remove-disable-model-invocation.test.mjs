import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { removeDisableModelInvocation } from "./remove-disable-model-invocation.mjs";

async function makeFixture() {
  const root = await mkdtemp(join(tmpdir(), "remove-disable-model-invocation-"));
  await mkdir(join(root, "skills", "nested", "false-value", "agents"), {
    recursive: true,
  });
  await mkdir(join(root, "skills", "user-invoked", "agents"), { recursive: true });
  await writeFile(
    join(root, "skills", "user-invoked", "SKILL.md"),
    "---\nname: user-invoked\ndisable-model-invocation: true\ndescription: Keep this description\n---\n# Body\n\ndisable-model-invocation: true\n",
  );
  await writeFile(
    join(root, "skills", "user-invoked", "agents", "openai.yaml"),
    "interface:\n  display_name: User invoked\npolicy:\n  allow_implicit_invocation: false\n",
  );
  await writeFile(
    join(root, "skills", "nested", "false-value", "SKILL.md"),
    "---\nname: false-value\ndisable-model-invocation: false\ndescription: Keep this field\n---\nBody\n",
  );
  await writeFile(
    join(root, "skills", "nested", "false-value", "agents", "openai.yaml"),
    "interface:\n  display_name: False value\npolicy: # keep policy\n  other_policy: Keep this field\n\n  # keep this comment\n  allow_implicit_invocation: false\n",
  );
  await mkdir(join(root, "skills", "quoted-value", "agents"), { recursive: true });
  await writeFile(
    join(root, "skills", "quoted-value", "SKILL.md"),
    "---\r\nname: quoted-value\r\ndisable-model-invocation: \"true\"\r\ndescription: |\r\n  disable-model-invocation: true\r\n---\r\nBody\r\n",
  );
  await writeFile(
    join(root, "skills", "quoted-value", "agents", "openai.yaml"),
    "interface:\r\n  display_name: Quoted value\r\npolicy:\r\n  allow_implicit_invocation: \"false\"\r\nother:\r\n  allow_implicit_invocation: false\r\n",
  );
  await mkdir(join(root, "skills", "no-frontmatter"), { recursive: true });
  await writeFile(
    join(root, "skills", "no-frontmatter", "SKILL.md"),
    "# No frontmatter\n\ndisable-model-invocation: true\n",
  );
  await writeFile(join(root, "skills", "notes.md"), "disable-model-invocation: true\n");
  return root;
}

test("removes only the true restriction from SKILL.md frontmatter", async () => {
  const root = await makeFixture();

  try {
    const result = removeDisableModelInvocation(join(root, "skills"));

    assert.deepEqual(result.changedFiles, [
      "nested/false-value/agents/openai.yaml",
      "user-invoked/SKILL.md",
      "user-invoked/agents/openai.yaml",
    ]);
    assert.equal(
      await readFile(join(root, "skills", "user-invoked", "SKILL.md"), "utf8"),
      "---\nname: user-invoked\ndescription: Keep this description\n---\n# Body\n\ndisable-model-invocation: true\n",
    );
    assert.equal(
      await readFile(
        join(root, "skills", "user-invoked", "agents", "openai.yaml"),
        "utf8",
      ),
      "interface:\n  display_name: User invoked\n",
    );
    assert.equal(
      await readFile(join(root, "skills", "nested", "false-value", "SKILL.md"), "utf8"),
      "---\nname: false-value\ndisable-model-invocation: false\ndescription: Keep this field\n---\nBody\n",
    );
    assert.equal(
      await readFile(
        join(root, "skills", "nested", "false-value", "agents", "openai.yaml"),
        "utf8",
      ),
      "interface:\n  display_name: False value\npolicy: # keep policy\n  other_policy: Keep this field\n\n  # keep this comment\n",
    );
    assert.equal(
      await readFile(join(root, "skills", "quoted-value", "SKILL.md"), "utf8"),
      "---\r\nname: quoted-value\r\ndisable-model-invocation: \"true\"\r\ndescription: |\r\n  disable-model-invocation: true\r\n---\r\nBody\r\n",
    );
    assert.equal(
      await readFile(
        join(root, "skills", "quoted-value", "agents", "openai.yaml"),
        "utf8",
      ),
      "interface:\r\n  display_name: Quoted value\r\npolicy:\r\n  allow_implicit_invocation: \"false\"\r\nother:\r\n  allow_implicit_invocation: false\r\n",
    );
    assert.equal(
      await readFile(join(root, "skills", "no-frontmatter", "SKILL.md"), "utf8"),
      "# No frontmatter\n\ndisable-model-invocation: true\n",
    );
    assert.equal(
      await readFile(join(root, "skills", "notes.md"), "utf8"),
      "disable-model-invocation: true\n",
    );
    assert.deepEqual(removeDisableModelInvocation(join(root, "skills")), {
      changedFiles: [],
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("reports no changes when the true restriction is absent", async () => {
  const root = await mkdtemp(join(tmpdir(), "remove-disable-model-invocation-"));
  await mkdir(join(root, "skill"), { recursive: true });
  await writeFile(
    join(root, "skill", "SKILL.md"),
    "---\nname: model-invoked\ndescription: No restriction\n---\nBody\n",
  );

  try {
    assert.deepEqual(removeDisableModelInvocation(root), { changedFiles: [] });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
