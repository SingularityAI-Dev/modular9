import { Command } from 'commander'
import { createRequire } from 'node:module'
import { detectColorSupport, makeColors } from './output/color.js'

const require = createRequire(import.meta.url)
const pkg = require('../package.json') as { version: string }
const VERSION = pkg.version

const colorEnabled = detectColorSupport()
const colors = makeColors(colorEnabled)

export const program = new Command()

program
  .name('logic-md')
  .description('LOGIC.md authoring CLI')
  .version(VERSION)
  .configureOutput({
    writeErr: (str) => process.stderr.write(str),
    writeOut: (str) => process.stdout.write(str),
  })
  .showHelpAfterError(true)
  .exitOverride((err) => {
    // Map Commander's usage errors (code 'commander.unknownCommand', etc.) to exit 2
    const usageErrorCodes = [
      'commander.unknownCommand',
      'commander.unknownOption',
      'commander.invalidArgument',
      'commander.missingArgument',
      'commander.missingMandatoryOptionValue',
      'commander.optionMissingArgument',
      'commander.excessArguments',
    ]
    if (usageErrorCodes.includes(err.code)) {
      // Commander already wrote the error message via configureOutput.writeErr
      process.exit(2)
    }
    // For --version and --help, exit cleanly with 0
    if (
      err.code === 'commander.helpDisplayed' ||
      err.code === 'commander.help' ||
      err.code === 'commander.version'
    ) {
      process.exit(0)
    }
    process.exit(1)
  })

program
  .command('validate')
  .description('Validate LOGIC.md files against schema')
  .argument('<files...>', 'file paths or glob patterns')
  .option('--json', 'output machine-readable JSON')
  .option('--fix', 'auto-fix safe issues')
  .option('--no-color', 'disable colored output')
  .action(async () => {
    // Plan 02 implements
  })

program
  .command('lint')
  .description('Lint LOGIC.md files for advisory issues')
  .argument('<files...>', 'file paths or glob patterns')
  .option('--json', 'output machine-readable JSON')
  .option('--fix', 'auto-fix safe issues')
  .option('--no-color', 'disable colored output')
  .action(async () => {
    // Plan 03 implements
  })

// Show help and exit 0 when called with no arguments
if (process.argv.length <= 2) {
  program.help()
}

program.parseAsync(process.argv)
