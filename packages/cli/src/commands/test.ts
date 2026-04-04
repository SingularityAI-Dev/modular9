import { Command } from 'commander'
import { readFileSync, existsSync } from 'node:fs'
import { parse, validate, resolve, compileStep, estimateTokens } from '@logic-md/core'
import type { ExecutionContext, ValidationError } from '@logic-md/core'
import type { Colors } from '../output/color.js'
import { formatError } from '../output/formatter.js'
import type { StepTestResult, TestResult } from '../types.js'

const TOKEN_WARNING_THRESHOLD = 4000

export function registerTestCommand(program: Command, colors: Colors): void {
  program
    .command('test')
    .description('Dry-run a LOGIC.md file and simulate DAG execution')
    .argument('<file>', 'path to .logic.md file')
    .option('--step <name>', 'simulate a single step by name')
    .option('--input <json>', 'provide JSON input for step simulation')
    .option('--json', 'output machine-readable JSON TestResult')
    .option('--no-color', 'disable colored output')
    .action(async (file: string, opts: { step?: string; input?: string; json?: boolean }) => {
      // 1. Check file exists
      if (!existsSync(file)) {
        process.stderr.write(`error: file not found: ${file}\n`)
        process.exit(2)
      }

      // 2. Read file
      const content = readFileSync(file, 'utf8')

      // 3. Parse
      const parsed = parse(content)
      if (!parsed.ok) {
        for (const err of parsed.errors) {
          process.stderr.write(formatError(file, err as unknown as ValidationError, colors) + '\n')
        }
        process.exitCode = 1
        return
      }

      // 4. Validate
      const validated = validate(content)
      if (!validated.ok) {
        for (const err of validated.errors) {
          process.stderr.write(formatError(file, err, colors) + '\n')
        }
        process.exitCode = 1
        return
      }

      const spec = validated.data

      // 5. Handle empty steps
      const stepKeys = Object.keys(spec.steps ?? {})
      if (stepKeys.length === 0) {
        if (opts.json) {
          const emptyResult: TestResult = {
            file,
            valid: true,
            stepCount: 0,
            dagLevels: [],
            steps: [],
            contractIssues: 0,
          }
          process.stdout.write(JSON.stringify(emptyResult, null, 2) + '\n')
        } else {
          process.stdout.write(`DAG Execution Plan: ${file}\n`)
          process.stdout.write(`  0 steps defined\n`)
        }
        return
      }

      // 6. Resolve DAG
      const dag = resolve(spec.steps!)
      if (!dag.ok) {
        for (const err of dag.errors) {
          process.stderr.write(`error: ${err.message}\n`)
        }
        process.exitCode = 1
        return
      }

      // 7. Compile each step and estimate tokens
      const steps: StepTestResult[] = []

      for (let levelIdx = 0; levelIdx < dag.levels.length; levelIdx++) {
        const level = dag.levels[levelIdx]
        for (const stepName of level) {
          const ctx: ExecutionContext = {
            currentStep: stepName,
            previousOutputs: {},
            input: null,
            attemptNumber: 1,
            branchReason: null,
            previousFailureReason: null,
          }

          let estimatedTokens = 0
          let tokenWarning: string | undefined

          try {
            const compiled = compileStep(spec, stepName, ctx)
            estimatedTokens = estimateTokens(compiled.systemPromptSegment)
            if (estimatedTokens > TOKEN_WARNING_THRESHOLD) {
              tokenWarning = `high token count: ${estimatedTokens} tokens exceeds threshold of ${TOKEN_WARNING_THRESHOLD}`
            }
          } catch {
            // If compilation fails for a step, still include it with 0 tokens
            tokenWarning = 'compilation failed — token estimate unavailable'
          }

          steps.push({
            stepName,
            dagLevel: levelIdx,
            parallelGroup: level,
            estimatedTokens,
            tokenWarning,
            contractCompatibility: [],
            branches: undefined,
          })
        }
      }

      // 8. Build TestResult
      const result: TestResult = {
        file,
        valid: true,
        stepCount: dag.order.length,
        dagLevels: dag.levels,
        steps,
        contractIssues: 0,
      }

      // 9. Output
      if (opts.json) {
        process.stdout.write(JSON.stringify(result, null, 2) + '\n')
        return
      }

      // Human-readable output
      const filename = file.split('/').pop() ?? file
      process.stdout.write(`\n`)
      process.stdout.write(`DAG Execution Plan: ${colors.bold ? colors.bold(filename) : filename}\n`)
      process.stdout.write(`  Steps: ${result.stepCount}  Levels: ${dag.levels.length}\n`)
      process.stdout.write(`\n`)

      for (let levelIdx = 0; levelIdx < dag.levels.length; levelIdx++) {
        const level = dag.levels[levelIdx]
        const levelLabel = level.length > 1 ? 'parallel' : 'sequential'
        process.stdout.write(`  Level ${levelIdx} (${levelLabel}):\n`)

        for (const stepName of level) {
          const stepResult = steps.find((s) => s.stepName === stepName)
          if (!stepResult) continue

          if (stepResult.tokenWarning) {
            const icon = colors.yellow('⚠')
            process.stdout.write(
              `    ${icon} ${stepName.padEnd(30)} ~${stepResult.estimatedTokens} tokens  ${colors.yellow(stepResult.tokenWarning)}\n`,
            )
          } else {
            const icon = colors.green('✓')
            process.stdout.write(
              `    ${icon} ${stepName.padEnd(30)} ~${stepResult.estimatedTokens} tokens\n`,
            )
          }
        }
      }

      process.stdout.write(`\n`)
    })
}
