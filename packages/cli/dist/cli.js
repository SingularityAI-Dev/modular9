#!/usr/bin/env node

// src/cli.ts
import { Command } from "commander";
import { createRequire } from "module";

// src/output/color.ts
import { createColors } from "picocolors";
function makeColors(enabled) {
  return createColors(enabled);
}
function detectColorSupport() {
  return !process.env["NO_COLOR"] && !process.argv.includes("--no-color");
}

// src/commands/validate.ts
import { readFileSync, writeFileSync } from "fs";
import { dirname } from "path";
import { parse, validate, resolveImports } from "@logic-md/core";

// src/output/formatter.ts
function formatError(file, err, colors2) {
  const loc = `${err.line ?? 0}:${err.column ?? 0}`;
  const label = colors2.red("[ERROR]");
  return `${file}:${loc} ${label} ${err.message}`;
}
function formatWarning(file, issue, colors2) {
  const loc = `${issue.line ?? 0}:${issue.column ?? 0}`;
  const label = colors2.yellow("[WARN]");
  return `${file}:${loc} ${label} ${issue.message}`;
}
function formatSuccess(file, colors2) {
  return `${colors2.green("\u2713")} ${file}`;
}

// src/commands/validate.ts
import { glob } from "tinyglobby";
function applySpecVersionFix(filePath, content) {
  const lines = content.split("\n");
  const fmStart = lines.indexOf("---");
  const fmEnd = lines.indexOf("---", fmStart + 1);
  if (fmStart === -1 || fmEnd === -1) {
    return null;
  }
  const frontmatterLines = lines.slice(fmStart + 1, fmEnd);
  const specVersionIdx = frontmatterLines.findIndex(
    (l) => l.startsWith("spec_version:")
  );
  if (specVersionIdx !== -1) {
    frontmatterLines[specVersionIdx] = 'spec_version: "1.0"';
  } else {
    frontmatterLines.unshift('spec_version: "1.0"');
  }
  const before = lines.slice(0, fmStart + 1).join("\n");
  const middle = frontmatterLines.join("\n");
  const after = lines.slice(fmEnd).join("\n");
  const separator = before.length > 0 ? "\n" : "";
  return [before + separator + middle + "\n" + after].join("");
}
function validateFile(filePath, content) {
  const parsed = parse(content);
  if (!parsed.ok) {
    return parsed.errors.map((e) => ({
      message: e.message,
      path: "",
      line: e.line,
      column: e.column,
      file: filePath
    }));
  }
  const validated = validate(content);
  if (!validated.ok) {
    return validated.errors.map((e) => ({
      ...e,
      file: filePath
    }));
  }
  const imports = resolveImports(validated.data, dirname(filePath));
  if (!imports.ok) {
    return imports.errors.map((e) => ({
      message: e.message,
      path: "",
      file: filePath
    }));
  }
  return [];
}
function processFile(filePath, options) {
  let content;
  try {
    content = readFileSync(filePath, "utf8");
  } catch {
    return [
      {
        message: `File not found: ${filePath}`,
        path: "",
        line: void 0,
        column: void 0,
        file: filePath
      }
    ];
  }
  const initialErrors = validateFile(filePath, content);
  if (options.fix && initialErrors.length > 0) {
    const hasSpecVersionError = initialErrors.some(
      (e) => e.path === "/spec_version" || e.message.toLowerCase().includes("spec_version")
    );
    if (hasSpecVersionError) {
      const fixedContent = applySpecVersionFix(filePath, content);
      if (fixedContent !== null) {
        writeFileSync(filePath, fixedContent, "utf8");
        process.stderr.write(`${filePath}: fixed spec_version
`);
        const reErrors = validateFile(filePath, fixedContent);
        return reErrors;
      }
    }
  }
  return initialErrors;
}
function registerValidateCommand(program2, colors2) {
  program2.command("validate").description("Validate LOGIC.md files against schema").argument("<files...>", "file paths or glob patterns").option("--json", "output machine-readable JSON").option("--fix", "auto-fix safe issues").option("--no-color", "disable colored output").action(async (patterns, options) => {
    const files = await glob(patterns, { expandDirectories: false });
    if (files.length === 0) {
      program2.error("No files matched the given pattern(s)", { exitCode: 2 });
      return;
    }
    if (options.json) {
      const allErrors = [];
      for (const filePath of files) {
        const fileErrors = processFile(filePath, options);
        allErrors.push(...fileErrors);
      }
      process.stdout.write(JSON.stringify(allErrors, null, 2) + "\n");
      if (allErrors.length > 0) {
        process.exitCode = 1;
      }
    } else {
      let errorCount = 0;
      for (const filePath of files) {
        const fileErrors = processFile(filePath, options);
        if (fileErrors.length > 0) {
          for (const err of fileErrors) {
            process.stderr.write(formatError(filePath, err, colors2) + "\n");
          }
          errorCount++;
        } else {
          process.stdout.write(formatSuccess(filePath, colors2) + "\n");
        }
      }
      process.stderr.write(
        `${files.length} file(s) checked, ${errorCount} with errors
`
      );
      if (errorCount > 0) {
        process.exitCode = 1;
      }
    }
  });
}

// src/commands/lint.ts
import { readFileSync as readFileSync2, writeFileSync as writeFileSync2 } from "fs";
import { parse as parse2 } from "@logic-md/core";
import { glob as glob2 } from "tinyglobby";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";

// src/rules/lint-rules.ts
function checkMissingDescriptions(spec, file) {
  const issues = [];
  if (!spec.description) {
    issues.push({
      rule: "missing-description",
      message: "Top-level description is missing",
      file,
      severity: "warning"
    });
  }
  if (spec.steps) {
    for (const [name, step] of Object.entries(spec.steps)) {
      if (!step.description) {
        issues.push({
          rule: "missing-step-description",
          message: `Step "${name}" has no description`,
          file,
          severity: "warning"
        });
      }
    }
  }
  return issues;
}
function checkUnreachableSteps(spec, file) {
  const issues = [];
  if (!spec.steps || Object.keys(spec.steps).length < 2) {
    return [];
  }
  const referenced = /* @__PURE__ */ new Set();
  for (const step of Object.values(spec.steps)) {
    if (step.needs) {
      for (const dep of step.needs) {
        referenced.add(dep);
      }
    }
  }
  for (const name of Object.keys(spec.steps)) {
    if (!referenced.has(name)) {
      const step = spec.steps[name];
      const hasOutgoing = step.needs && step.needs.length > 0;
      if (!hasOutgoing) {
        issues.push({
          rule: "unreachable-step",
          message: `Step "${name}" is not reachable from any other step`,
          file,
          severity: "warning"
        });
      }
    }
  }
  return issues;
}
function checkUnusedImports(spec, file) {
  const issues = [];
  if (!spec.imports || spec.imports.length === 0) {
    return [];
  }
  const allNeeds = [];
  if (spec.steps) {
    for (const step of Object.values(spec.steps)) {
      if (step.needs) {
        allNeeds.push(...step.needs);
      }
    }
  }
  for (const imp of spec.imports) {
    const namespace = imp.as;
    const isReferenced = allNeeds.some((need) => need.startsWith(`${namespace}.`));
    if (!isReferenced) {
      issues.push({
        rule: "unused-import",
        message: `Import "${imp.as}" (from "${imp.ref}") is never referenced`,
        file,
        severity: "info"
      });
    }
  }
  return issues;
}
function runAllRules(spec, file) {
  return [
    ...checkMissingDescriptions(spec, file),
    ...checkUnreachableSteps(spec, file),
    ...checkUnusedImports(spec, file)
  ];
}

// src/commands/lint.ts
function applyFix(filePath, issues) {
  const missingDescIssues = issues.filter(
    (i) => i.rule === "missing-description" || i.rule === "missing-step-description"
  );
  if (missingDescIssues.length === 0) {
    return false;
  }
  const content = readFileSync2(filePath, "utf8");
  const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fmMatch) {
    return false;
  }
  const frontmatterRaw = fmMatch[1];
  const afterFrontmatter = content.slice(fmMatch[0].length);
  const doc = parseYaml(frontmatterRaw);
  let changed = false;
  if (missingDescIssues.some((i) => i.rule === "missing-description")) {
    if (!doc["description"]) {
      doc["description"] = "TODO: Add description";
      changed = true;
    }
  }
  const stepIssues = missingDescIssues.filter((i) => i.rule === "missing-step-description");
  if (stepIssues.length > 0 && doc["steps"] && typeof doc["steps"] === "object") {
    for (const issue of stepIssues) {
      const match = issue.message.match(/^Step "(.+)" has no description$/);
      if (match) {
        const stepName = match[1];
        if (doc["steps"][stepName] && !doc["steps"][stepName]["description"]) {
          doc["steps"][stepName]["description"] = "TODO: Add description";
          changed = true;
        }
      }
    }
  }
  if (!changed) {
    return false;
  }
  const newFrontmatter = stringifyYaml(doc, { lineWidth: 0 }).trimEnd();
  const newContent = `---
${newFrontmatter}
---${afterFrontmatter}`;
  writeFileSync2(filePath, newContent, "utf8");
  return true;
}
function lintFile(filePath, fix) {
  const content = readFileSync2(filePath, "utf8");
  const parsed = parse2(content);
  if (!parsed.ok) {
    const parseIssues = parsed.errors.map((err) => ({
      rule: "parse-error",
      message: err.message,
      file: filePath,
      line: err.line,
      column: err.column,
      severity: "warning"
    }));
    return { issues: parseIssues, didFix: false };
  }
  let issues = runAllRules(parsed.data, filePath);
  let didFix = false;
  if (fix) {
    didFix = applyFix(filePath, issues);
    if (didFix) {
      const fixedContent = readFileSync2(filePath, "utf8");
      const reParsed = parse2(fixedContent);
      if (reParsed.ok) {
        issues = runAllRules(reParsed.data, filePath);
      }
    }
  }
  return { issues, didFix };
}
function registerLintCommand(program2, colors2) {
  program2.command("lint").description("Lint LOGIC.md files for advisory issues").argument("<files...>", "file paths or glob patterns").option("--json", "output machine-readable JSON").option("--fix", "auto-fix safe issues (adds placeholder descriptions)").option("--no-color", "disable colored output").action(async (files, opts) => {
    const jsonMode = opts.json ?? false;
    const fixMode = opts.fix ?? false;
    const expanded = await glob2(files, { absolute: true });
    if (expanded.length === 0) {
      process.stderr.write(`No files matched: ${files.join(", ")}
`);
      process.exit(2);
    }
    const allIssues = [];
    let totalIssues = 0;
    for (const filePath of expanded) {
      const { issues, didFix } = lintFile(filePath, fixMode);
      allIssues.push(...issues);
      totalIssues += issues.length;
      if (fixMode && didFix) {
        process.stderr.write(`${filePath}: added missing description(s)
`);
      }
      if (!jsonMode) {
        if (issues.length === 0) {
          process.stdout.write(formatSuccess(filePath, colors2) + "\n");
        } else {
          for (const issue of issues) {
            process.stderr.write(formatWarning(filePath, issue, colors2) + "\n");
          }
        }
      }
    }
    if (jsonMode) {
      process.stdout.write(JSON.stringify(allIssues, null, 2) + "\n");
    }
    process.stderr.write(
      `${expanded.length} file(s) linted, ${totalIssues} issue(s) found
`
    );
    process.exit(0);
  });
}

// src/commands/fmt.ts
import { readFileSync as readFileSync3, writeFileSync as writeFileSync3 } from "fs";
import { glob as glob3 } from "tinyglobby";
import { parse as parseYaml2, stringify as stringifyYaml2 } from "yaml";
var CANONICAL_ORDER = [
  "spec_version",
  "name",
  "description",
  "imports",
  "reasoning",
  "steps",
  "contracts",
  "quality_gates",
  "decision_trees",
  "fallback",
  "global",
  "nodes",
  "edges",
  "visual",
  "metadata"
];
function toCanonical(content) {
  const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fmMatch) {
    return null;
  }
  const body = content.slice(fmMatch[0].length);
  const parsed = parseYaml2(fmMatch[1]);
  const reordered = {};
  for (const key of CANONICAL_ORDER) {
    if (Object.prototype.hasOwnProperty.call(parsed, key)) {
      reordered[key] = parsed[key];
    }
  }
  for (const key of Object.keys(parsed)) {
    if (!CANONICAL_ORDER.includes(key)) {
      reordered[key] = parsed[key];
    }
  }
  const canonical = stringifyYaml2(reordered, { lineWidth: 0, indent: 2 }).trimEnd();
  return `---
${canonical}
---${body}`;
}
function registerFmtCommand(program2, colors2) {
  program2.command("fmt").description("Format LOGIC.md files to canonical style").argument("<files...>", "files or glob patterns to format").option("--check", "check formatting without writing (exits 1 if not canonical)").option("--no-color", "disable colored output").action(async (files, options) => {
    const checkMode = options.check ?? false;
    const expanded = await glob3(files, { absolute: true });
    if (expanded.length === 0) {
      process.stderr.write(`No files matched: ${files.join(", ")}
`);
      process.exit(2);
    }
    let hasNonCanonical = false;
    for (const filePath of expanded) {
      const content = readFileSync3(filePath, "utf8");
      const canonical = toCanonical(content);
      if (canonical === null) {
        process.stderr.write(`${filePath}: skipped (no YAML frontmatter)
`);
        continue;
      }
      if (checkMode) {
        if (content !== canonical) {
          process.stderr.write(`${filePath}: not in canonical format
`);
          hasNonCanonical = true;
        }
      } else {
        if (content !== canonical) {
          writeFileSync3(filePath, canonical, "utf8");
          process.stderr.write(`${filePath}: formatted
`);
        } else {
          process.stdout.write(formatSuccess(filePath, colors2) + "\n");
        }
      }
    }
    if (checkMode && hasNonCanonical) {
      process.exitCode = 1;
    }
  });
}

// src/commands/compile.ts
import { readFileSync as readFileSync4, existsSync } from "fs";
import { parse as parse3, validate as validate2, compileWorkflow } from "@logic-md/core";
function registerCompileCommand(program2, colors2) {
  program2.command("compile").description("Compile a LOGIC.md file to JSON workflow").argument("<file>", "path to .logic.md file").option("--no-color", "disable colored output").action(async (file) => {
    if (!existsSync(file)) {
      process.stderr.write(`error: file not found: ${file}
`);
      process.exit(2);
    }
    const content = readFileSync4(file, "utf8");
    const parsed = parse3(content);
    if (!parsed.ok) {
      for (const err of parsed.errors) {
        process.stderr.write(formatError(file, err, colors2) + "\n");
      }
      process.exitCode = 1;
      return;
    }
    const validated = validate2(content);
    if (!validated.ok) {
      for (const err of validated.errors) {
        process.stderr.write(formatError(file, err, colors2) + "\n");
      }
      process.exitCode = 1;
      return;
    }
    const ctx = {
      currentStep: "",
      previousOutputs: {},
      input: null,
      attemptNumber: 1,
      branchReason: null,
      previousFailureReason: null,
      totalSteps: 0,
      completedSteps: [],
      dagLevels: []
    };
    const compiled = compileWorkflow(validated.data, ctx);
    process.stdout.write(JSON.stringify(compiled, null, 2) + "\n");
  });
}

// src/commands/init.ts
import { fileURLToPath } from "url";
import { dirname as dirname2, join } from "path";
import { readFileSync as readFileSync5, writeFileSync as writeFileSync4, readdirSync } from "fs";
import { createInterface } from "readline/promises";
import { parse as parseYaml3, stringify as stringifyYaml3 } from "yaml";
var __dirname = dirname2(fileURLToPath(import.meta.url));
var TEMPLATES_DIR = join(__dirname, "../templates");
var STRATEGIES = ["cot", "react", "tot", "got", "plan-execute"];
function loadTemplate(name) {
  const templatePath = join(TEMPLATES_DIR, `${name}.logic.md`);
  return readFileSync5(templatePath, "utf8");
}
function listTemplates() {
  return readdirSync(TEMPLATES_DIR).filter((f) => f.endsWith(".logic.md")).map((f) => f.replace(".logic.md", "")).sort();
}
function parseFrontmatter(content) {
  const lines = content.split("\n");
  const start = lines.indexOf("---");
  const end = lines.indexOf("---", start + 1);
  if (start === -1 || end === -1) {
    return { doc: {}, body: content };
  }
  const yamlStr = lines.slice(start + 1, end).join("\n");
  const doc = parseYaml3(yamlStr) ?? {};
  const body = lines.slice(end + 1).join("\n");
  return { doc, body };
}
function reconstructFile(doc, body) {
  const yamlStr = stringifyYaml3(doc, { lineWidth: 0 });
  const agentName = typeof doc["name"] === "string" ? doc["name"] : void 0;
  let updatedBody = body;
  if (agentName) {
    updatedBody = body.replace(/^# .+/m, `# ${agentName}`);
  }
  return `---
${yamlStr}---
${updatedBody}`;
}
function registerInitCommand(program2, _colors) {
  program2.command("init").description("Scaffold a new LOGIC.md file from a template or interactive wizard").option("--template <name>", "use named template non-interactively").option("--output <file>", "write to file instead of stdout").option("--name <name>", "agent name for generated file").option("--list", "list available templates").option("--no-color", "disable colored output").action(async (opts) => {
    if (opts.list) {
      const templates = listTemplates();
      process.stdout.write("Available templates:\n");
      for (const t of templates) {
        process.stdout.write(`  ${t}
`);
      }
      return;
    }
    if (opts.template) {
      const available = listTemplates();
      if (!available.includes(opts.template)) {
        process.stderr.write(`error: unknown template "${opts.template}"
`);
        process.stderr.write(`Available templates: ${available.join(", ")}
`);
        process.exit(2);
      }
      let content = loadTemplate(opts.template);
      if (opts.name) {
        const { doc, body } = parseFrontmatter(content);
        doc["name"] = opts.name;
        content = reconstructFile(doc, body);
      }
      if (opts.output) {
        writeFileSync4(opts.output, content, "utf8");
        process.stderr.write(`Created ${opts.output}
`);
      } else {
        process.stdout.write(content);
      }
      return;
    }
    if (process.stdin.isTTY !== true) {
      process.stderr.write("error: logic-md init requires an interactive terminal\n");
      process.stderr.write("hint: use --template <name> for non-interactive mode\n");
      process.stderr.write("hint: use --list to see available templates\n");
      process.exit(2);
    }
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    try {
      const name = (await rl.question("Agent name [my-agent]: ")).trim() || "my-agent";
      const description = (await rl.question("Description [An AI agent]: ")).trim() || "An AI agent";
      const templateList = listTemplates();
      process.stdout.write("Agent types:\n");
      for (let i = 0; i < templateList.length; i++) {
        process.stdout.write(`  ${i + 1}. ${templateList[i]}
`);
      }
      const templateChoiceRaw = (await rl.question(`Agent type [1]: `)).trim() || "1";
      const templateIndex = parseInt(templateChoiceRaw, 10) - 1;
      const chosenTemplate = templateIndex >= 0 && templateIndex < templateList.length ? templateList[templateIndex] : "minimal";
      const strategyRaw = (await rl.question(`Reasoning strategy (${STRATEGIES.join("|")}) [cot]: `)).trim() || "cot";
      const strategy = STRATEGIES.includes(strategyRaw) ? strategyRaw : (process.stderr.write(`warning: unknown strategy "${strategyRaw}", defaulting to "cot"
`), "cot");
      const addContracts = (await rl.question("Include output contracts? [y/N]: ")).trim().toLowerCase() === "y";
      const addGates = (await rl.question("Include quality gates? [y/N]: ")).trim().toLowerCase() === "y";
      const outputPath = (await rl.question("Output file [./LOGIC.md]: ")).trim() || "./LOGIC.md";
      rl.close();
      let content = loadTemplate(chosenTemplate);
      const { doc, body } = parseFrontmatter(content);
      doc["name"] = name;
      doc["description"] = description;
      if (doc["reasoning"] && typeof doc["reasoning"] === "object") {
        ;
        doc["reasoning"]["strategy"] = strategy;
      } else {
        doc["reasoning"] = { strategy };
      }
      if (!addContracts && "contracts" in doc) {
        delete doc["contracts"];
      }
      if (!addGates && "quality_gates" in doc) {
        delete doc["quality_gates"];
      }
      content = reconstructFile(doc, body);
      const { existsSync: existsSync3 } = await import("fs");
      if (existsSync3(outputPath)) {
        const overwriteRl = createInterface({ input: process.stdin, output: process.stdout });
        const confirm = (await overwriteRl.question(`Overwrite ${outputPath}? [y/N]: `)).trim().toLowerCase();
        overwriteRl.close();
        if (confirm !== "y") {
          process.stderr.write("Aborted.\n");
          return;
        }
      }
      writeFileSync4(outputPath, content, "utf8");
      process.stderr.write(`Created ${outputPath}
`);
    } catch (err) {
      rl.close();
      throw err;
    }
  });
}

// src/commands/test.ts
import { readFileSync as readFileSync6, existsSync as existsSync2 } from "fs";
import { parse as parse4, validate as validate3, resolve, compileStep, estimateTokens, evaluate, ExpressionError } from "@logic-md/core";
var TOKEN_WARNING_THRESHOLD = 4e3;
function checkEdgeContract(fromName, fromSchema, toName, toSchema) {
  if (!fromSchema || !toSchema) {
    return {
      from: fromName,
      to: toName,
      status: "skipped",
      details: "no schema defined"
    };
  }
  const fromProps = fromSchema.properties ?? {};
  const toProps = toSchema.properties ?? {};
  const toKeys = Object.keys(toProps);
  if (toKeys.length === 0) {
    return {
      from: fromName,
      to: toName,
      status: "skipped",
      details: "no schema defined"
    };
  }
  const failures = [];
  for (const key of toKeys) {
    const toType = toProps[key]?.type;
    const fromProp = fromProps[key];
    if (!fromProp) {
      failures.push(`missing: ${fromName} does not output '${key}'`);
    } else {
      const fromType = fromProp.type;
      if (fromType !== toType) {
        failures.push(`type mismatch: ${fromName} outputs ${String(fromType)}, ${toName} expects ${String(toType)}`);
      }
    }
  }
  if (failures.length > 0) {
    return {
      from: fromName,
      to: toName,
      status: "fail",
      details: failures.join("; ")
    };
  }
  return {
    from: fromName,
    to: toName,
    status: "pass",
    details: "all schema properties compatible"
  };
}
function checkContracts(spec) {
  const checks = [];
  const steps = spec.steps ?? {};
  for (const [toName, toStep] of Object.entries(steps)) {
    const needs = toStep.needs ?? [];
    for (const fromName of needs) {
      const fromStep = steps[fromName];
      if (!fromStep) continue;
      const check = checkEdgeContract(
        fromName,
        fromStep.output_schema,
        toName,
        toStep.input_schema
      );
      checks.push(check);
    }
  }
  return checks;
}
function registerTestCommand(program2, colors2) {
  program2.command("test").description("Dry-run a LOGIC.md file and simulate DAG execution").argument("<file>", "path to .logic.md file").option("--step <name>", "simulate a single step by name").option("--input <json>", "provide JSON input for step simulation").option("--json", "output machine-readable JSON TestResult").option("--no-color", "disable colored output").action(async (file, opts) => {
    if (!existsSync2(file)) {
      process.stderr.write(`error: file not found: ${file}
`);
      process.exit(2);
    }
    const content = readFileSync6(file, "utf8");
    const parsed = parse4(content);
    if (!parsed.ok) {
      for (const err of parsed.errors) {
        process.stderr.write(formatError(file, err, colors2) + "\n");
      }
      process.exitCode = 1;
      return;
    }
    const validated = validate3(content);
    if (!validated.ok) {
      for (const err of validated.errors) {
        process.stderr.write(formatError(file, err, colors2) + "\n");
      }
      process.exitCode = 1;
      return;
    }
    const spec = validated.data;
    let parsedInput = null;
    if (opts.input !== void 0) {
      try {
        parsedInput = JSON.parse(opts.input);
      } catch {
        process.stderr.write(`error: --input is not valid JSON: ${opts.input}
`);
        process.exit(2);
      }
    }
    const stepKeys = Object.keys(spec.steps ?? {});
    if (stepKeys.length === 0) {
      if (opts.json) {
        const emptyResult = {
          file,
          valid: true,
          stepCount: 0,
          dagLevels: [],
          steps: [],
          contractIssues: 0
        };
        process.stdout.write(JSON.stringify(emptyResult, null, 2) + "\n");
      } else {
        process.stdout.write(`DAG Execution Plan: ${file}
`);
        process.stdout.write(`  0 steps defined
`);
      }
      return;
    }
    if (opts.step !== void 0) {
      await runSingleStepMode(file, spec, opts.step, parsedInput, opts.json ?? false, colors2);
      return;
    }
    const dag = resolve(spec.steps);
    if (!dag.ok) {
      for (const err of dag.errors) {
        process.stderr.write(`error: ${err.message}
`);
      }
      process.exitCode = 1;
      return;
    }
    const steps = [];
    for (let levelIdx = 0; levelIdx < dag.levels.length; levelIdx++) {
      const level = dag.levels[levelIdx];
      for (const stepName of level) {
        const ctx = {
          currentStep: stepName,
          previousOutputs: {},
          input: parsedInput,
          attemptNumber: 1,
          branchReason: null,
          previousFailureReason: null
        };
        let estimatedTokens = 0;
        let tokenWarning;
        try {
          const compiled = compileStep(spec, stepName, ctx);
          estimatedTokens = estimateTokens(compiled.systemPromptSegment);
          if (estimatedTokens > TOKEN_WARNING_THRESHOLD) {
            tokenWarning = `high token count: ${estimatedTokens} tokens exceeds threshold of ${TOKEN_WARNING_THRESHOLD}`;
          }
        } catch {
          tokenWarning = "compilation failed \u2014 token estimate unavailable";
        }
        steps.push({
          stepName,
          dagLevel: levelIdx,
          parallelGroup: level,
          estimatedTokens,
          tokenWarning,
          contractCompatibility: [],
          branches: void 0
        });
      }
    }
    const allContracts = checkContracts(spec);
    let contractIssues = 0;
    for (const check of allContracts) {
      if (check.status === "fail") contractIssues++;
      const destStep = steps.find((s) => s.stepName === check.to);
      if (destStep) {
        destStep.contractCompatibility.push(check);
      }
    }
    if (parsedInput !== null) {
      for (const stepResult of steps) {
        const step = spec.steps?.[stepResult.stepName];
        if (!step?.branches) continue;
        const branchEvals = [];
        for (const branch of step.branches) {
          if (branch.if !== void 0) {
            const expr = branch.if.replace(/^\{\{\s*/, "").replace(/\s*\}\}$/, "");
            try {
              const result2 = evaluate(expr, parsedInput);
              branchEvals.push({
                stepName: stepResult.stepName,
                branchLabel: branch.then,
                expression: branch.if,
                result: result2
              });
            } catch (e) {
              branchEvals.push({
                stepName: stepResult.stepName,
                branchLabel: branch.then,
                expression: branch.if,
                result: void 0,
                error: e instanceof ExpressionError ? e.message : String(e)
              });
            }
          } else if (branch.default) {
            branchEvals.push({
              stepName: stepResult.stepName,
              branchLabel: branch.then,
              expression: "(default)",
              result: "taken"
            });
          }
        }
        if (branchEvals.length > 0) {
          stepResult.branches = branchEvals;
        }
      }
    }
    const result = {
      file,
      valid: true,
      stepCount: dag.order.length,
      dagLevels: dag.levels,
      steps,
      contractIssues
    };
    if (opts.json) {
      process.stdout.write(JSON.stringify(result, null, 2) + "\n");
      return;
    }
    const filename = file.split("/").pop() ?? file;
    process.stdout.write(`
`);
    process.stdout.write(`DAG Execution Plan: ${colors2.bold ? colors2.bold(filename) : filename}
`);
    process.stdout.write(`  Steps: ${result.stepCount}  Levels: ${dag.levels.length}
`);
    process.stdout.write(`
`);
    for (let levelIdx = 0; levelIdx < dag.levels.length; levelIdx++) {
      const level = dag.levels[levelIdx];
      const levelLabel = level.length > 1 ? "parallel" : "sequential";
      process.stdout.write(`  Level ${levelIdx} (${levelLabel}):
`);
      for (const stepName of level) {
        const stepResult = steps.find((s) => s.stepName === stepName);
        if (!stepResult) continue;
        if (stepResult.tokenWarning) {
          const icon = colors2.yellow("\u26A0");
          process.stdout.write(
            `    ${icon} ${stepName.padEnd(30)} ~${stepResult.estimatedTokens} tokens  ${colors2.yellow(stepResult.tokenWarning)}
`
          );
        } else {
          const icon = colors2.green("\u2713");
          process.stdout.write(
            `    ${icon} ${stepName.padEnd(30)} ~${stepResult.estimatedTokens} tokens
`
          );
        }
      }
    }
    if (allContracts.length > 0) {
      process.stdout.write(`
`);
      process.stdout.write(`  Contract Compatibility:
`);
      for (const check of allContracts) {
        const edgeLabel = `${check.from} -> ${check.to}`;
        if (check.status === "pass") {
          process.stdout.write(
            `    ${edgeLabel.padEnd(40)} output_schema <-> input_schema   ${colors2.green("PASS")}
`
          );
        } else if (check.status === "skipped") {
          process.stdout.write(
            `    ${edgeLabel.padEnd(40)} ${check.details.padEnd(32)} ${colors2.dim("SKIP")}
`
          );
        } else {
          process.stdout.write(
            `    ${edgeLabel.padEnd(40)} ${check.details.padEnd(32)} ${colors2.red("FAIL")}
`
          );
        }
      }
    }
    if (spec.contracts) {
      const inputCount = spec.contracts.inputs?.length ?? 0;
      const outputCount = spec.contracts.outputs?.length ?? 0;
      process.stdout.write(`
`);
      process.stdout.write(`  Agent Boundary Contract:
`);
      process.stdout.write(`    Input fields:  ${inputCount}
`);
      process.stdout.write(`    Output fields: ${outputCount}
`);
    }
    const stepsWithBranches = steps.filter((s) => s.branches && s.branches.length > 0);
    if (stepsWithBranches.length > 0) {
      process.stdout.write(`
`);
      process.stdout.write(`  Branch Conditions (input: ${opts.input ?? "{}"}):
`);
      for (const stepResult of stepsWithBranches) {
        for (const branch of stepResult.branches) {
          const stepLabel = `Step ${branch.stepName}, branch "${branch.branchLabel}":`;
          if (branch.error) {
            process.stdout.write(
              `    ${stepLabel.padEnd(50)} ${branch.expression.padEnd(20)} -> ${colors2.yellow(`error: ${branch.error}`)}
`
            );
          } else if (typeof branch.result === "boolean") {
            const resultStr = branch.result ? colors2.green("true") : colors2.red("false");
            process.stdout.write(
              `    ${stepLabel.padEnd(50)} {{ ${branch.expression} }}${"".padEnd(Math.max(0, 20 - branch.expression.length))} -> ${resultStr}
`
            );
          } else {
            process.stdout.write(
              `    ${stepLabel.padEnd(50)} ${branch.expression.padEnd(20)} -> ${String(branch.result)}
`
            );
          }
        }
      }
    }
    process.stdout.write(`
`);
  });
}
async function runSingleStepMode(file, spec, stepName, parsedInput, jsonMode, colors2) {
  if (!spec.steps?.[stepName]) {
    process.stderr.write(`error: step "${stepName}" not found in ${file}
`);
    process.exit(2);
  }
  const step = spec.steps[stepName];
  const ctx = {
    currentStep: stepName,
    previousOutputs: {},
    input: parsedInput,
    attemptNumber: 1,
    branchReason: null,
    previousFailureReason: null
  };
  let estimatedTokens = 0;
  let tokenWarning;
  try {
    const compiled = compileStep(spec, stepName, ctx);
    estimatedTokens = estimateTokens(compiled.systemPromptSegment);
    if (estimatedTokens > TOKEN_WARNING_THRESHOLD) {
      tokenWarning = `high token count: ${estimatedTokens} tokens exceeds threshold of ${TOKEN_WARNING_THRESHOLD}`;
    }
  } catch {
    tokenWarning = "compilation failed \u2014 token estimate unavailable";
  }
  const allContracts = checkContracts(spec);
  const stepContracts = allContracts.filter((c) => c.from === stepName || c.to === stepName);
  let branchEvals;
  if (parsedInput !== null && step.branches) {
    branchEvals = [];
    for (const branch of step.branches) {
      if (branch.if !== void 0) {
        const expr = branch.if.replace(/^\{\{\s*/, "").replace(/\s*\}\}$/, "");
        try {
          const result2 = evaluate(expr, parsedInput);
          branchEvals.push({
            stepName,
            branchLabel: branch.then,
            expression: branch.if,
            result: result2
          });
        } catch (e) {
          branchEvals.push({
            stepName,
            branchLabel: branch.then,
            expression: branch.if,
            result: void 0,
            error: e instanceof ExpressionError ? e.message : String(e)
          });
        }
      } else if (branch.default) {
        branchEvals.push({
          stepName,
          branchLabel: branch.then,
          expression: "(default)",
          result: "taken"
        });
      }
    }
  }
  const stepResult = {
    stepName,
    dagLevel: 0,
    parallelGroup: [stepName],
    estimatedTokens,
    tokenWarning,
    contractCompatibility: stepContracts,
    branches: branchEvals
  };
  const result = {
    file,
    valid: true,
    stepCount: 1,
    dagLevels: [[stepName]],
    steps: [stepResult],
    contractIssues: stepContracts.filter((c) => c.status === "fail").length
  };
  if (jsonMode) {
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
    return;
  }
  const filename = file.split("/").pop() ?? file;
  process.stdout.write(`
`);
  process.stdout.write(`Step Test: ${colors2.bold ? colors2.bold(stepName) : stepName}  (${filename})
`);
  if (tokenWarning) {
    process.stdout.write(`  Estimated tokens: ~${estimatedTokens}  ${colors2.yellow(tokenWarning)}
`);
  } else {
    process.stdout.write(`  Estimated tokens: ~${estimatedTokens}
`);
  }
  const needs = step.needs ?? [];
  process.stdout.write(`  Dependencies: ${needs.length > 0 ? needs.join(", ") : "none"}
`);
  if (stepContracts.length > 0) {
    process.stdout.write(`
  Contract:
`);
    for (const check of stepContracts) {
      const edgeLabel = `${check.from} -> ${check.to}`;
      if (check.status === "pass") {
        process.stdout.write(`    ${edgeLabel.padEnd(40)} ${colors2.green("PASS")}
`);
      } else if (check.status === "skipped") {
        process.stdout.write(`    ${edgeLabel.padEnd(40)} ${colors2.dim("SKIP")} (${check.details})
`);
      } else {
        process.stdout.write(`    ${edgeLabel.padEnd(40)} ${colors2.red("FAIL")} ${check.details}
`);
      }
    }
  } else {
    process.stdout.write(`  Contract: no edges to check
`);
  }
  if (branchEvals && branchEvals.length > 0) {
    process.stdout.write(`
  Branch Conditions:
`);
    for (const branch of branchEvals) {
      const label = `branch "${branch.branchLabel}":`;
      if (branch.error) {
        process.stdout.write(`    ${label.padEnd(30)} ${colors2.yellow(`error: ${branch.error}`)}
`);
      } else if (typeof branch.result === "boolean") {
        const resultStr = branch.result ? colors2.green("true") : colors2.red("false");
        process.stdout.write(`    ${label.padEnd(30)} {{ ${branch.expression} }} -> ${resultStr}
`);
      } else {
        process.stdout.write(`    ${label.padEnd(30)} ${branch.expression} -> ${String(branch.result)}
`);
      }
    }
  }
  process.stdout.write(`
`);
}

// src/commands/watch.ts
import { readFileSync as readFileSync7, writeFileSync as writeFileSync5 } from "fs";
import { resolve as resolve2 } from "path";
import { watch } from "chokidar";
var LOGIC_FILE_RE = /(\.(logic\.md)$|^LOGIC\.md$)/i;
function clearScreen() {
  if (process.stdout.isTTY) {
    process.stdout.write("\x1B[3J\x1B[2J\x1B[H");
  }
}
function timestamp() {
  return (/* @__PURE__ */ new Date()).toLocaleTimeString("en-US", { hour12: false });
}
function isLogicFile(filePath) {
  const base = filePath.replace(/\\/g, "/").split("/").pop() ?? "";
  return LOGIC_FILE_RE.test(base);
}
async function runValidation(filePath, options, watchedCount, justFormatted, colors2) {
  clearScreen();
  const ts = timestamp();
  process.stderr.write(
    `[${ts}] Watching ${watchedCount} file(s)... (${colors2.bold ? colors2.bold(filePath) : filePath})

`
  );
  let content;
  try {
    content = readFileSync7(filePath, "utf8");
  } catch {
    process.stderr.write(
      formatError(filePath, { message: `Cannot read file: ${filePath}`, path: "" }, colors2) + "\n"
    );
    return;
  }
  if (options.fix) {
    const canonical = toCanonical(content);
    if (canonical !== null && canonical !== content) {
      writeFileSync5(filePath, canonical, "utf8");
      justFormatted.add(filePath);
      setTimeout(() => {
        justFormatted.delete(filePath);
      }, 500);
      content = canonical;
      process.stderr.write(`${filePath}: formatted
`);
    }
  }
  const errors = validateFile(filePath, content);
  if (errors.length > 0) {
    for (const err of errors) {
      process.stderr.write(formatError(filePath, err, colors2) + "\n");
    }
    process.stderr.write(
      `
[${ts}] ${errors.length} error(s), 0 warning(s)
`
    );
    return;
  }
  const { issues } = lintFile(filePath, false);
  if (issues.length > 0) {
    for (const issue of issues) {
      process.stderr.write(formatWarning(filePath, issue, colors2) + "\n");
    }
    process.stderr.write(
      `
[${ts}] 0 error(s), ${issues.length} warning(s)
`
    );
    return;
  }
  process.stdout.write(formatSuccess(filePath, colors2) + "\n");
  process.stderr.write(`
[${ts}] 0 error(s), 0 warning(s)
`);
}
function registerWatchCommand(program2, colors2) {
  program2.command("watch").description("Watch LOGIC.md files and validate on change").argument("<paths...>", "files or directories to watch").option("--fix", "auto-format files on save before validating").option("--no-color", "disable colored output").action((paths, options) => {
    const resolvedPaths = paths.map((p) => resolve2(p));
    const timers = /* @__PURE__ */ new Map();
    const justFormatted = /* @__PURE__ */ new Set();
    const watchedFiles = /* @__PURE__ */ new Set();
    const watcher = watch(resolvedPaths, {
      persistent: true,
      ignoreInitial: false,
      awaitWriteFinish: { stabilityThreshold: 100, pollInterval: 50 }
    });
    function handleFile(filePath) {
      if (!isLogicFile(filePath)) {
        return;
      }
      if (justFormatted.has(filePath)) {
        justFormatted.delete(filePath);
        return;
      }
      const existing = timers.get(filePath);
      if (existing !== void 0) {
        clearTimeout(existing);
      }
      const timer = setTimeout(() => {
        timers.delete(filePath);
        runValidation(filePath, options, watchedFiles.size, justFormatted, colors2).catch(
          (err) => {
            process.stderr.write(`Watch error: ${String(err)}
`);
          }
        );
      }, 150);
      timers.set(filePath, timer);
    }
    watcher.on("add", (filePath) => {
      if (isLogicFile(filePath)) {
        watchedFiles.add(filePath);
      }
      handleFile(filePath);
    });
    watcher.on("change", (filePath) => {
      handleFile(filePath);
    });
    watcher.on("unlink", (filePath) => {
      watchedFiles.delete(filePath);
      const existing = timers.get(filePath);
      if (existing !== void 0) {
        clearTimeout(existing);
        timers.delete(filePath);
      }
    });
    watcher.on("ready", () => {
      process.stderr.write(
        `Watching ${watchedFiles.size} file(s) for changes... (Ctrl+C to stop)
`
      );
    });
    watcher.on("error", (err) => {
      process.stderr.write(`Watcher error: ${err.message}
`);
    });
    process.on("SIGINT", () => {
      watcher.close().then(() => {
        process.exit(0);
      }).catch(() => {
        process.exit(0);
      });
    });
  });
}

// src/commands/diff.ts
import { readFileSync as readFileSync8 } from "fs";
import diff from "microdiff";
import { validate as validate4 } from "@logic-md/core";
function diffNamedArrays(a, b) {
  const aMap = new Map(a.map((item) => [item.name, item]));
  const bMap = new Map(b.map((item) => [item.name, item]));
  const added = [];
  const removed = [];
  const changed = [];
  for (const name of bMap.keys()) {
    if (!aMap.has(name)) {
      added.push(name);
    }
  }
  for (const name of aMap.keys()) {
    if (!bMap.has(name)) {
      removed.push(name);
    }
  }
  for (const name of aMap.keys()) {
    const aItem = aMap.get(name);
    const bItem = bMap.get(name);
    if (!bItem) continue;
    const changes = diff(aItem, bItem);
    if (changes.length > 0) {
      const details = changes.map((c) => {
        const fieldPath = c.path.join(".");
        if (c.type === "REMOVE") {
          return `${fieldPath}: ${JSON.stringify(c.oldValue)} -> (removed)`;
        }
        if (c.type === "CREATE") {
          return `${fieldPath}: (added) -> ${JSON.stringify(c.value)}`;
        }
        return `${fieldPath}: ${JSON.stringify(c.oldValue)} -> ${JSON.stringify(c.value)}`;
      });
      changed.push({ name, details });
    }
  }
  return { added, removed, changed };
}
function diffSpecs(a, b) {
  const sections = [];
  const metadataSection = { label: "Metadata", added: [], removed: [], changed: [] };
  const metadataFields = ["name", "description", "spec_version"];
  for (const field of metadataFields) {
    const aVal = a[field];
    const bVal = b[field];
    if (aVal !== bVal) {
      metadataSection.changed.push({
        name: String(field),
        details: [`${JSON.stringify(aVal)} -> ${JSON.stringify(bVal)}`]
      });
    }
  }
  if (metadataSection.changed.length > 0) sections.push(metadataSection);
  const reasoningSection = { label: "Reasoning", added: [], removed: [], changed: [] };
  const aReasoning = a.reasoning ?? {};
  const bReasoning = b.reasoning ?? {};
  const reasoningChanges = diff(aReasoning, bReasoning);
  const reasoningLabelMap = {
    strategy: "Strategy",
    max_iterations: "Max Iterations",
    temperature: "Temperature",
    thinking_budget: "Thinking Budget"
  };
  if (reasoningChanges.length > 0) {
    const details = reasoningChanges.map((c) => {
      const fieldKey = c.path[0] ? String(c.path[0]) : c.path.join(".");
      const label = reasoningLabelMap[fieldKey] ?? fieldKey;
      if (c.type === "REMOVE") {
        return `${label}: ${JSON.stringify(c.oldValue)} -> (removed)`;
      }
      if (c.type === "CREATE") {
        return `${label}: (added) -> ${JSON.stringify(c.value)}`;
      }
      return `${label}: ${JSON.stringify(c.oldValue)} -> ${JSON.stringify(c.value)}`;
    });
    reasoningSection.changed.push({ name: "reasoning", details });
  }
  if (reasoningSection.changed.length > 0) sections.push(reasoningSection);
  const stepsSection = { label: "Steps", added: [], removed: [], changed: [] };
  const aStepNames = Object.keys(a.steps ?? {});
  const bStepNames = Object.keys(b.steps ?? {});
  const aStepsMap = a.steps ?? {};
  const bStepsMap = b.steps ?? {};
  for (const name of bStepNames) {
    if (!(name in aStepsMap)) stepsSection.added.push(name);
  }
  for (const name of aStepNames) {
    if (!(name in bStepsMap)) stepsSection.removed.push(name);
  }
  for (const name of aStepNames) {
    if (!(name in bStepsMap)) continue;
    const changes = diff(aStepsMap[name], bStepsMap[name]);
    if (changes.length > 0) {
      const stepLabelMap = {
        description: "description",
        instructions: "instructions",
        needs: "needs",
        branches: "branches",
        retry: "retry",
        verification: "verification",
        timeout: "timeout",
        allowed_tools: "allowed_tools",
        denied_tools: "denied_tools",
        execution: "execution",
        parallel_steps: "parallel_steps",
        join: "join",
        confidence: "confidence"
      };
      const details = changes.map((c) => {
        const fieldKey = c.path[0] ? String(c.path[0]) : c.path.join(".");
        const label = stepLabelMap[fieldKey] ?? fieldKey;
        if (c.type === "REMOVE") {
          return `${label}: ${JSON.stringify(c.oldValue)} -> (removed)`;
        }
        if (c.type === "CREATE") {
          return `${label}: (added) -> ${JSON.stringify(c.value)}`;
        }
        return `${label}: ${JSON.stringify(c.oldValue)} -> ${JSON.stringify(c.value)}`;
      });
      stepsSection.changed.push({ name, details });
    }
  }
  if (stepsSection.added.length > 0 || stepsSection.removed.length > 0 || stepsSection.changed.length > 0) {
    sections.push(stepsSection);
  }
  const inputsSection = { label: "Contract Inputs", added: [], removed: [], changed: [] };
  const aInputs = a.contracts?.inputs ?? [];
  const bInputs = b.contracts?.inputs ?? [];
  const inputsDiff = diffNamedArrays(aInputs, bInputs);
  inputsSection.added = inputsDiff.added;
  inputsSection.removed = inputsDiff.removed;
  inputsSection.changed = inputsDiff.changed;
  if (inputsSection.added.length > 0 || inputsSection.removed.length > 0 || inputsSection.changed.length > 0) {
    sections.push(inputsSection);
  }
  const outputsSection = { label: "Contract Outputs", added: [], removed: [], changed: [] };
  const aOutputs = a.contracts?.outputs ?? [];
  const bOutputs = b.contracts?.outputs ?? [];
  const outputsDiff = diffNamedArrays(aOutputs, bOutputs);
  outputsSection.added = outputsDiff.added;
  outputsSection.removed = outputsDiff.removed;
  outputsSection.changed = outputsDiff.changed;
  if (outputsSection.added.length > 0 || outputsSection.removed.length > 0 || outputsSection.changed.length > 0) {
    sections.push(outputsSection);
  }
  const preOutputSection = { label: "Quality Gates (Pre-Output)", added: [], removed: [], changed: [] };
  const aPreOutput = a.quality_gates?.pre_output ?? [];
  const bPreOutput = b.quality_gates?.pre_output ?? [];
  const preOutputDiff = diffNamedArrays(aPreOutput, bPreOutput);
  preOutputSection.added = preOutputDiff.added;
  preOutputSection.removed = preOutputDiff.removed;
  preOutputSection.changed = preOutputDiff.changed;
  if (preOutputSection.added.length > 0 || preOutputSection.removed.length > 0 || preOutputSection.changed.length > 0) {
    sections.push(preOutputSection);
  }
  const postOutputSection = { label: "Quality Gates (Post-Output)", added: [], removed: [], changed: [] };
  const aPostOutput = a.quality_gates?.post_output ?? [];
  const bPostOutput = b.quality_gates?.post_output ?? [];
  const postOutputDiff = diffNamedArrays(aPostOutput, bPostOutput);
  postOutputSection.added = postOutputDiff.added;
  postOutputSection.removed = postOutputDiff.removed;
  postOutputSection.changed = postOutputDiff.changed;
  if (postOutputSection.added.length > 0 || postOutputSection.removed.length > 0 || postOutputSection.changed.length > 0) {
    sections.push(postOutputSection);
  }
  const invariantsSection = { label: "Quality Gates (Invariants)", added: [], removed: [], changed: [] };
  const aInvariants = a.quality_gates?.invariants ?? [];
  const bInvariants = b.quality_gates?.invariants ?? [];
  const invariantsDiff = diffNamedArrays(aInvariants, bInvariants);
  invariantsSection.added = invariantsDiff.added;
  invariantsSection.removed = invariantsDiff.removed;
  invariantsSection.changed = invariantsDiff.changed;
  if (invariantsSection.added.length > 0 || invariantsSection.removed.length > 0 || invariantsSection.changed.length > 0) {
    sections.push(invariantsSection);
  }
  const decisionTreesSection = { label: "Decision Trees", added: [], removed: [], changed: [] };
  const aTreeNames = Object.keys(a.decision_trees ?? {});
  const bTreeNames = Object.keys(b.decision_trees ?? {});
  const aTreesMap = a.decision_trees ?? {};
  const bTreesMap = b.decision_trees ?? {};
  for (const name of bTreeNames) {
    if (!(name in aTreesMap)) decisionTreesSection.added.push(name);
  }
  for (const name of aTreeNames) {
    if (!(name in bTreesMap)) decisionTreesSection.removed.push(name);
  }
  for (const name of aTreeNames) {
    if (!(name in bTreesMap)) continue;
    const changes = diff(aTreesMap[name], bTreesMap[name]);
    if (changes.length > 0) {
      const details = changes.map((c) => {
        const fieldKey = c.path.join(".");
        if (c.type === "REMOVE") {
          return `${fieldKey}: ${JSON.stringify(c.oldValue)} -> (removed)`;
        }
        if (c.type === "CREATE") {
          return `${fieldKey}: (added) -> ${JSON.stringify(c.value)}`;
        }
        return `${fieldKey}: ${JSON.stringify(c.oldValue)} -> ${JSON.stringify(c.value)}`;
      });
      decisionTreesSection.changed.push({ name, details });
    }
  }
  if (decisionTreesSection.added.length > 0 || decisionTreesSection.removed.length > 0 || decisionTreesSection.changed.length > 0) {
    sections.push(decisionTreesSection);
  }
  const fallbackSection = { label: "Fallback", added: [], removed: [], changed: [] };
  const aFallback = a.fallback ?? {};
  const bFallback = b.fallback ?? {};
  const fallbackChanges = diff(aFallback, bFallback);
  if (fallbackChanges.length > 0) {
    const details = fallbackChanges.map((c) => {
      const fieldKey = c.path.join(".");
      if (c.type === "REMOVE") {
        return `${fieldKey}: ${JSON.stringify(c.oldValue)} -> (removed)`;
      }
      if (c.type === "CREATE") {
        return `${fieldKey}: (added) -> ${JSON.stringify(c.value)}`;
      }
      return `${fieldKey}: ${JSON.stringify(c.oldValue)} -> ${JSON.stringify(c.value)}`;
    });
    fallbackSection.changed.push({ name: "fallback", details });
  }
  if (fallbackSection.changed.length > 0) sections.push(fallbackSection);
  const visualSection = { label: "Visual", added: [], removed: [], changed: [] };
  const aVisual = a.visual ?? {};
  const bVisual = b.visual ?? {};
  const visualChanges = diff(aVisual, bVisual);
  if (visualChanges.length > 0) {
    const details = visualChanges.map((c) => {
      const fieldKey = c.path.join(".");
      if (c.type === "REMOVE") {
        return `${fieldKey}: ${JSON.stringify(c.oldValue)} -> (removed)`;
      }
      if (c.type === "CREATE") {
        return `${fieldKey}: (added) -> ${JSON.stringify(c.value)}`;
      }
      return `${fieldKey}: ${JSON.stringify(c.oldValue)} -> ${JSON.stringify(c.value)}`;
    });
    visualSection.changed.push({ name: "visual", details });
  }
  if (visualSection.changed.length > 0) sections.push(visualSection);
  return sections;
}
function formatSections(sections, colors2) {
  const lines = [];
  for (const section of sections) {
    const hasChanges = section.added.length > 0 || section.removed.length > 0 || section.changed.length > 0;
    if (!hasChanges) continue;
    const header = colors2.bold ? colors2.bold(section.label) : section.label;
    lines.push(header);
    for (const name of section.added) {
      const prefix = colors2.green ? colors2.green("  +") : "  +";
      lines.push(`${prefix} added: ${name}`);
    }
    for (const name of section.removed) {
      const prefix = colors2.red ? colors2.red("  -") : "  -";
      lines.push(`${prefix} removed: ${name}`);
    }
    for (const item of section.changed) {
      const prefix = colors2.yellow ? colors2.yellow("  ~") : "  ~";
      lines.push(`${prefix} changed: ${item.name}`);
      for (const detail of item.details) {
        lines.push(`      ${detail}`);
      }
    }
    lines.push("");
  }
  return lines.join("\n");
}
function registerDiffCommand(program2, colors2) {
  program2.command("diff").description("Compare two LOGIC.md files structurally").argument("<file1>", "first LOGIC.md file").argument("<file2>", "second LOGIC.md file").option("--no-color", "disable colored output").action((file1, file2) => {
    let content1;
    try {
      content1 = readFileSync8(file1, "utf8");
    } catch {
      process.stderr.write(`error: cannot read file: ${file1}
`);
      process.exit(2);
    }
    let content2;
    try {
      content2 = readFileSync8(file2, "utf8");
    } catch {
      process.stderr.write(`error: cannot read file: ${file2}
`);
      process.exit(2);
    }
    const result1 = validate4(content1);
    if (!result1.ok) {
      process.stderr.write(`Validation errors in ${file1}:
`);
      for (const err of result1.errors) {
        process.stderr.write(
          formatError(file1, err, colors2) + "\n"
        );
      }
      process.exit(1);
    }
    const result2 = validate4(content2);
    if (!result2.ok) {
      process.stderr.write(`Validation errors in ${file2}:
`);
      for (const err of result2.errors) {
        process.stderr.write(
          formatError(file2, err, colors2) + "\n"
        );
      }
      process.exit(1);
    }
    const specA = result1.data;
    const specB = result2.data;
    const sections = diffSpecs(specA, specB);
    const hasDiffs = sections.some(
      (s) => s.added.length > 0 || s.removed.length > 0 || s.changed.length > 0
    );
    if (!hasDiffs) {
      return;
    }
    const output = formatSections(sections, colors2);
    process.stdout.write(output);
    process.exitCode = 1;
  });
}

// src/cli.ts
var require2 = createRequire(import.meta.url);
var pkg = require2("../package.json");
var VERSION = pkg.version;
var colorEnabled = detectColorSupport();
var colors = makeColors(colorEnabled);
var program = new Command();
program.name("logic-md").description("LOGIC.md authoring CLI").version(VERSION).configureOutput({
  writeErr: (str) => process.stderr.write(str),
  writeOut: (str) => process.stdout.write(str)
}).showHelpAfterError(true).exitOverride((err) => {
  const usageErrorCodes = [
    "commander.unknownCommand",
    "commander.unknownOption",
    "commander.invalidArgument",
    "commander.missingArgument",
    "commander.missingMandatoryOptionValue",
    "commander.optionMissingArgument",
    "commander.excessArguments"
  ];
  if (usageErrorCodes.includes(err.code)) {
    process.exit(2);
  }
  if (err.code === "commander.helpDisplayed" || err.code === "commander.help" || err.code === "commander.version") {
    process.exit(0);
  }
  if (err.code === "commander.error" && typeof err.exitCode === "number") {
    process.exit(err.exitCode);
  }
  process.exit(1);
});
registerValidateCommand(program, colors);
registerLintCommand(program, colors);
registerFmtCommand(program, colors);
registerCompileCommand(program, colors);
registerInitCommand(program, colors);
registerTestCommand(program, colors);
registerWatchCommand(program, colors);
registerDiffCommand(program, colors);
if (process.argv.length <= 2) {
  program.help();
}
program.parseAsync(process.argv);
export {
  program
};
