// =============================================================================
// Cycle Path Extraction (DFS with gray/black coloring)
// =============================================================================
function extractCyclePath(cycleMembers, steps) {
    const memberSet = new Set(cycleMembers);
    const gray = new Set();
    const black = new Set();
    let cyclePath = [];
    function dfs(node, path) {
        if (gray.has(node)) {
            const cycleStart = path.indexOf(node);
            cyclePath = [...path.slice(cycleStart), node];
            return true;
        }
        if (black.has(node))
            return false;
        gray.add(node);
        path.push(node);
        for (const dep of (steps[node]?.needs ?? []).slice().sort()) {
            if (memberSet.has(dep) && dfs(dep, path))
                return true;
        }
        gray.delete(node);
        black.add(node);
        path.pop();
        return false;
    }
    for (const member of [...cycleMembers].sort()) {
        if (!black.has(member) && dfs(member, []))
            break;
    }
    return cyclePath.join(" -> ");
}
// =============================================================================
// DAG Resolver
// =============================================================================
export function resolve(steps) {
    const names = Object.keys(steps).sort();
    if (names.length === 0)
        return { ok: true, levels: [], order: [] };
    const errors = [];
    // 1. Validate references, build adjacency
    const inDegree = new Map();
    const dependents = new Map();
    for (const name of names) {
        inDegree.set(name, 0);
        dependents.set(name, []);
    }
    for (const name of names) {
        const needs = steps[name]?.needs ?? [];
        for (const dep of needs) {
            if (dep === name) {
                errors.push({
                    type: "cycle",
                    message: `Step "${name}" depends on itself`,
                    nodes: [name],
                });
                continue;
            }
            if (!inDegree.has(dep)) {
                errors.push({
                    type: "missing_dependency",
                    message: `Step "${name}" depends on "${dep}" which does not exist`,
                    nodes: [name, dep],
                });
                continue;
            }
            inDegree.set(name, (inDegree.get(name) ?? 0) + 1);
            dependents.get(dep).push(name);
        }
    }
    if (errors.length > 0)
        return { ok: false, errors };
    // 2. Kahn's algorithm with depth tracking
    const depth = new Map();
    const queue = [];
    for (const name of names) {
        if (inDegree.get(name) === 0) {
            queue.push(name);
            depth.set(name, 0);
        }
    }
    const sorted = [];
    while (queue.length > 0) {
        queue.sort();
        const current = queue.shift();
        sorted.push(current);
        const d = depth.get(current);
        for (const dep of dependents.get(current).slice().sort()) {
            const newDeg = inDegree.get(dep) - 1;
            inDegree.set(dep, newDeg);
            depth.set(dep, Math.max(depth.get(dep) ?? 0, d + 1));
            if (newDeg === 0)
                queue.push(dep);
        }
    }
    // 3. Cycle detection (remaining nodes after Kahn's)
    if (sorted.length < names.length) {
        const sortedSet = new Set(sorted);
        const cycleMembers = names.filter((n) => !sortedSet.has(n));
        errors.push({
            type: "cycle",
            message: `Circular dependency detected: ${extractCyclePath(cycleMembers, steps)}`,
            nodes: cycleMembers,
        });
    }
    // 4. Unreachable detection (forward BFS from roots)
    const roots = names.filter((n) => !steps[n]?.needs?.length);
    const reachable = new Set();
    const reachQueue = [...roots];
    while (reachQueue.length > 0) {
        const current = reachQueue.shift();
        if (reachable.has(current))
            continue;
        reachable.add(current);
        for (const dep of dependents.get(current) ?? []) {
            reachQueue.push(dep);
        }
    }
    const sortedSet = new Set(sorted);
    const unreachable = sorted.filter((n) => !reachable.has(n) && sortedSet.has(n));
    if (unreachable.length > 0) {
        errors.push({
            type: "unreachable",
            message: `Steps unreachable from any root: ${unreachable.join(", ")}`,
            nodes: unreachable,
        });
    }
    if (errors.length > 0)
        return { ok: false, errors };
    // 5. Group by depth level
    const maxDepth = Math.max(...sorted.map((n) => depth.get(n)), -1);
    const levels = [];
    for (let d = 0; d <= maxDepth; d++) {
        levels.push(sorted.filter((n) => depth.get(n) === d).sort());
    }
    return { ok: true, levels, order: levels.flat() };
}
//# sourceMappingURL=dag.js.map