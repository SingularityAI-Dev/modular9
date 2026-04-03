import type { LogicSpec } from "./types.js";
export interface ImportError {
    type: "file_not_found" | "parse_error" | "circular_import" | "merge_error";
    message: string;
    chain: string[];
}
export interface ImportSuccess {
    ok: true;
    data: LogicSpec;
}
export interface ImportFailure {
    ok: false;
    errors: ImportError[];
}
export type ImportResult = ImportSuccess | ImportFailure;
export declare function resolveImports(spec: LogicSpec, basedir: string): ImportResult;
//# sourceMappingURL=imports.d.ts.map