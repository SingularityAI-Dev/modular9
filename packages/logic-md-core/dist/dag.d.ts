import type { Step } from "./types.js";
export interface DagError {
    type: "cycle" | "unreachable" | "missing_dependency";
    message: string;
    nodes: string[];
}
export interface DagSuccess {
    ok: true;
    /** Steps grouped by depth level (each group can run in parallel) */
    levels: string[][];
    /** Flat topological order (concatenation of levels) */
    order: string[];
}
export interface DagFailure {
    ok: false;
    errors: DagError[];
}
export type DagResult = DagSuccess | DagFailure;
export declare function resolve(steps: Record<string, Step>): DagResult;
//# sourceMappingURL=dag.d.ts.map