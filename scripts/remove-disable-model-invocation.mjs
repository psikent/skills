import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositorySkillsRoot = fileURLToPath(new URL("../skills", import.meta.url));
const frontmatterPattern = /^(---\r?\n)([\s\S]*?)(\r?\n---(?:\r?\n|$))/;
const removableClaudeFieldPattern =
  /^disable-model-invocation:\s*true(?:\s+#.*)?\s*$/;
const removableCodexFieldPattern =
  /^[ \t]+allow_implicit_invocation:\s*false(?:\s+#.*)?\s*$/;
const policyHeadingPattern = /^([ \t]*)policy:\s*(?:#.*)?$/;

function* skillFiles(directory) {
  const entries = readdirSync(directory, { withFileTypes: true }).sort((left, right) => {
    if (left.name < right.name) return -1;
    if (left.name > right.name) return 1;
    return 0;
  });

  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) yield* skillFiles(path);
    else if (entry.isFile() && entry.name === "SKILL.md") yield path;
  }
}

function relativePath(root, file) {
  return relative(root, file).split(sep).join("/");
}

function removeClaudeRestriction(content) {
  const match = content.match(frontmatterPattern);
  if (!match) return content;

  const newline = match[1].endsWith("\r\n") ? "\r\n" : "\n";
  const frontmatterLines = match[2].split(/\r?\n/);
  const retainedLines = frontmatterLines.filter(
    (line) => !removableClaudeFieldPattern.test(line),
  );

  if (retainedLines.length === frontmatterLines.length) return content;

  return (
    match[1] + retainedLines.join(newline) + match[3] + content.slice(match[0].length)
  );
}

function removeCodexRestriction(content) {
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(/\r?\n/);
  const retainedLines = [];
  let policyBlock = null;
  let changed = false;

  for (const line of lines) {
    const isBlank = line.trim() === "";
    const indent = line.match(/^[ \t]*/)[0].length;

    if (policyBlock && !isBlank && indent <= policyBlock.indent) {
      if (!policyBlock.hasContent) retainedLines.splice(policyBlock.headingIndex, 1);
      policyBlock = null;
    }

    const policyMatch = line.match(policyHeadingPattern);
    if (policyMatch && indent === 0) {
      retainedLines.push(line);
      policyBlock = {
        indent,
        childIndent: null,
        headingIndex: retainedLines.length - 1,
        hasContent: false,
      };
      continue;
    }

    if (policyBlock && !isBlank && indent > policyBlock.indent) {
      policyBlock.childIndent ??= indent;
      if (
        removableCodexFieldPattern.test(line) &&
        indent === policyBlock.childIndent
      ) {
        changed = true;
        continue;
      }
      policyBlock.hasContent = true;
    }

    retainedLines.push(line);
  }

  if (policyBlock && !policyBlock.hasContent) {
    retainedLines.splice(policyBlock.headingIndex, 1);
  }

  return changed ? retainedLines.join(newline) : content;
}

function updateFile(root, file, transform, changedFiles) {
  const content = readFileSync(file, "utf8");
  const updated = transform(content);
  if (updated === content) return;

  writeFileSync(file, updated);
  changedFiles.push(relativePath(root, file));
}

export function removeDisableModelInvocation(rootDirectory = repositorySkillsRoot) {
  const root = resolve(rootDirectory);
  const changedFiles = [];

  for (const skillFile of skillFiles(root)) {
    updateFile(root, skillFile, removeClaudeRestriction, changedFiles);

    const codexMetadataFile = join(skillFile, "..", "agents", "openai.yaml");
    if (existsSync(codexMetadataFile)) {
      updateFile(root, codexMetadataFile, removeCodexRestriction, changedFiles);
    }
  }

  return { changedFiles };
}

const invokedPath = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href;
if (invokedPath === import.meta.url) {
  const { changedFiles } = removeDisableModelInvocation();
  if (changedFiles.length === 0) {
    console.log("No invocation restrictions to remove.");
  } else {
    console.log(`Removed invocation restrictions from ${changedFiles.length} file(s):`);
    for (const file of changedFiles) console.log(`- ${file}`);
  }
}
