import { readFileSync } from "node:fs";
import { dirname, normalize, resolve } from "node:path";
import { parse } from "./parser.js";
export function resolveImports(spec, basedir) {
    return resolveImportsRecursive(spec, basedir, new Set(), []);
}
function resolveImportsRecursive(spec, basedir, visited, chain) {
    if (!spec.imports?.length) {
        return { ok: true, data: spec };
    }
    // Check for duplicate `as` namespaces
    const namespaces = spec.imports.map((imp) => imp.as);
    const seen = new Set();
    for (const ns of namespaces) {
        if (seen.has(ns)) {
            return {
                ok: false,
                errors: [
                    {
                        type: "merge_error",
                        message: `Duplicate namespace "${ns}" in imports`,
                        chain,
                    },
                ],
            };
        }
        seen.add(ns);
    }
    // Process imports in order (first = lowest precedence)
    let accumulated = { spec_version: "1.0", name: "" };
    for (const imp of spec.imports) {
        const absPath = normalize(resolve(basedir, imp.ref));
        // Circular detection
        if (visited.has(absPath)) {
            return {
                ok: false,
                errors: [
                    {
                        type: "circular_import",
                        message: `Circular import detected: ${[...chain, absPath].join(" -> ")}`,
                        chain: [...chain, absPath],
                    },
                ],
            };
        }
        // Read file
        let content;
        try {
            content = readFileSync(absPath, "utf-8");
        }
        catch {
            return {
                ok: false,
                errors: [
                    {
                        type: "file_not_found",
                        message: `Import file not found: ${absPath}`,
                        chain: [...chain, absPath],
                    },
                ],
            };
        }
        // Parse
        const parseResult = parse(content);
        if (!parseResult.ok) {
            return {
                ok: false,
                errors: [
                    {
                        type: "parse_error",
                        message: `Failed to parse import ${absPath}: ${parseResult.errors[0].message}`,
                        chain: [...chain, absPath],
                    },
                ],
            };
        }
        // Add to visited before recursing
        visited.add(absPath);
        // Recurse for transitive imports
        const resolved = resolveImportsRecursive(parseResult.data, dirname(absPath), visited, [
            ...chain,
            absPath,
        ]);
        if (!resolved.ok) {
            return resolved;
        }
        // Namespace and merge
        const namespaced = namespaceSpec(resolved.data, imp.as);
        accumulated = mergeSpecs(accumulated, namespaced);
    }
    // Apply local spec on top (local wins)
    const local = stripImports(spec);
    const merged = mergeSpecs(accumulated, local);
    return { ok: true, data: merged };
}
function stripImports(spec) {
    const { imports: _, ...rest } = spec;
    return rest;
}
function namespaceSpec(spec, ns) {
    const result = { ...spec };
    // Namespace steps
    if (spec.steps) {
        const namespacedSteps = {};
        for (const [key, step] of Object.entries(spec.steps)) {
            const newKey = `${ns}.${key}`;
            const namespacedStep = { ...step };
            // Namespace needs references
            if (namespacedStep.needs) {
                namespacedStep.needs = namespacedStep.needs.map((need) => `${ns}.${need}`);
            }
            // Namespace parallel_steps references
            if (namespacedStep.parallel_steps) {
                namespacedStep.parallel_steps = namespacedStep.parallel_steps.map((s) => `${ns}.${s}`);
            }
            // Namespace branch then references
            if (namespacedStep.branches) {
                namespacedStep.branches = namespacedStep.branches.map((branch) => ({
                    ...branch,
                    then: branch.then ? `${ns}.${branch.then}` : branch.then,
                }));
            }
            namespacedSteps[newKey] = namespacedStep;
        }
        result.steps = namespacedSteps;
    }
    // Namespace decision_trees
    if (spec.decision_trees) {
        const namespacedTrees = {};
        for (const [key, tree] of Object.entries(spec.decision_trees)) {
            namespacedTrees[`${ns}.${key}`] = tree;
        }
        result.decision_trees = namespacedTrees;
    }
    return result;
}
function mergeSpecs(base, override) {
    const result = {
        spec_version: override.spec_version || base.spec_version,
        name: override.name || base.name,
    };
    if (override.description ?? base.description) {
        result.description = override.description ?? base.description;
    }
    // Merge reasoning (shallow merge, override wins)
    if (base.reasoning || override.reasoning) {
        result.reasoning = { ...base.reasoning, ...override.reasoning };
    }
    // Merge steps (record merge)
    if (base.steps || override.steps) {
        result.steps = { ...base.steps, ...override.steps };
    }
    // Merge contracts (shallow merge)
    if (base.contracts || override.contracts) {
        result.contracts = { ...base.contracts, ...override.contracts };
    }
    // Merge quality_gates (shallow merge)
    if (base.quality_gates || override.quality_gates) {
        result.quality_gates = {
            ...base.quality_gates,
            ...override.quality_gates,
        };
    }
    // Merge decision_trees (record merge)
    if (base.decision_trees || override.decision_trees) {
        result.decision_trees = { ...base.decision_trees, ...override.decision_trees };
    }
    // Merge fallback (override wins entirely)
    if (override.fallback ?? base.fallback) {
        result.fallback = override.fallback ?? base.fallback;
    }
    // Merge metadata (shallow merge)
    if (base.metadata || override.metadata) {
        result.metadata = { ...base.metadata, ...override.metadata };
    }
    return result;
}
//# sourceMappingURL=imports.js.map