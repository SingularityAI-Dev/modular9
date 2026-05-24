import { describe, expect, it } from 'vitest'
import { compileStep, type ExecutionContext } from '@logic-md/core'
import { EXAMPLES } from '@/lib/logic/examples'

describe('bundled logic examples', () => {
  for (const example of EXAMPLES) {
    describe(`${example.id} (${example.strategy})`, () => {
      it('parses without error via registry load()', async () => {
        const spec = await example.load()
        expect(spec).toBeTruthy()
        expect(spec.reasoning?.strategy).toBe(example.strategy)
      })

      it('compileStep() produces a non-empty systemPromptSegment', async () => {
        const spec = await example.load()
        const stepName = spec.steps ? Object.keys(spec.steps)[0]! : '__synthetic__'
        if (!spec.steps) {
          spec.steps = {
            [stepName]: {
              description: spec.description ?? spec.name,
              instructions: `Apply ${spec.reasoning!.strategy} reasoning strategy.`,
            },
          }
        }
        const ctx: ExecutionContext = {
          currentStep: stepName,
          previousOutputs: {},
          input: null,
          attemptNumber: 1,
          branchReason: null,
          previousFailureReason: null,
        }
        const compiled = compileStep(spec, stepName, ctx)
        expect(compiled.systemPromptSegment.length).toBeGreaterThan(50)
      })

      it('declares at least one output contract', async () => {
        const spec = await example.load()
        const outputs = spec.contracts?.outputs ?? []
        expect(outputs.length).toBeGreaterThan(0)
      })

      it('snapshot of compiled systemPromptSegment', async () => {
        const spec = await example.load()
        const stepName = spec.steps ? Object.keys(spec.steps)[0]! : '__synthetic__'
        if (!spec.steps) {
          spec.steps = {
            [stepName]: {
              description: spec.description ?? spec.name,
              instructions: `Apply ${spec.reasoning!.strategy} reasoning strategy.`,
            },
          }
        }
        const ctx: ExecutionContext = {
          currentStep: stepName,
          previousOutputs: {},
          input: null,
          attemptNumber: 1,
          branchReason: null,
          previousFailureReason: null,
        }
        const compiled = compileStep(spec, stepName, ctx)
        expect(compiled.systemPromptSegment).toMatchSnapshot()
      })
    })
  }
})
