/**
 * scripts/perf/seed-stress-canvas.ts
 *
 * Generates a stress-test canvas with 30 specialist nodes and 50 edges.
 * Outputs the ReactFlow JSON to stdout (pipe or redirect as needed).
 *
 * Usage:
 *   npx tsx scripts/perf/seed-stress-canvas.ts
 *   npx tsx scripts/perf/seed-stress-canvas.ts | node -e "const d=JSON.parse(require('fs').readFileSync('/dev/stdin','utf8')); console.log('nodes:', d.nodes.length, 'edges:', d.edges.length)"
 *
 * Optional --save flag:
 *   npx tsx scripts/perf/seed-stress-canvas.ts --save
 *   Saves the canvas to the database for the first user found (requires DATABASE_URL in env).
 */

// Node layout constants
const COLS = 6
const ROW_HEIGHT = 200
const COL_WIDTH = 300

// Generate 30 specialist nodes in a 6-column x 5-row grid
function generateNodes() {
  const nodes = []

  for (let i = 0; i < 30; i++) {
    const col = i % COLS
    const row = Math.floor(i / COLS)

    nodes.push({
      id: `stress-node-${i}`,
      type: 'specialist',
      position: {
        x: col * COL_WIDTH,
        y: row * ROW_HEIGHT,
      },
      data: {
        pluginId: 'marketing',
        skillId: 'content-drafting',
        modelId: 'gpt-4o-mini',
        label: `Node ${i}`,
        // SpecialistNodeData compatible fields
        pluginName: 'Marketing',
        pluginColor: '#6366f1',
        pluginIcon: 'megaphone',
        skills: ['content-drafting', 'seo-copy', 'email-sequence'],
        selectedSkill: 'content-drafting',
        selectedModel: 'gpt-4o-mini',
        status: 'idle',
      },
    })
  }

  return nodes
}

// Generate 50 edges:
// - First 29: chain 0->1->2->...->29
// - Remaining 21: random non-duplicate cross-connections between non-adjacent nodes
function generateEdges() {
  const edges = []
  const edgeSet = new Set<string>()

  // Chain edges: 0->1, 1->2, ..., 28->29
  for (let i = 0; i < 29; i++) {
    const source = `stress-node-${i}`
    const target = `stress-node-${i + 1}`
    const id = `e${i}-${i + 1}`

    edges.push({
      id,
      source,
      target,
      type: 'default',
      sourceHandle: 'out',
      targetHandle: 'in',
    })

    edgeSet.add(`${i}-${i + 1}`)
  }

  // Cross-connection edges: random non-adjacent, non-duplicate pairs
  // Use a deterministic seed-like approach for reproducibility
  const crossPairs: [number, number][] = [
    [0, 5],
    [1, 8],
    [2, 10],
    [3, 12],
    [4, 15],
    [5, 18],
    [6, 20],
    [7, 22],
    [8, 25],
    [9, 27],
    [10, 28],
    [11, 29],
    [0, 15],
    [2, 20],
    [4, 25],
    [6, 28],
    [3, 18],
    [7, 24],
    [1, 22],
    [13, 29],
    [16, 29],
  ]

  for (const [from, to] of crossPairs) {
    const key = `${from}-${to}`
    if (edgeSet.has(key)) continue // skip duplicates
    edgeSet.add(key)

    edges.push({
      id: `e${from}-${to}`,
      source: `stress-node-${from}`,
      target: `stress-node-${to}`,
      type: 'default',
      sourceHandle: 'out',
      targetHandle: 'in',
    })
  }

  return edges
}

async function saveToDatabase(nodes: ReturnType<typeof generateNodes>, edges: ReturnType<typeof generateEdges>) {
  // Dynamic import to allow running without DB in default (stdout) mode
  const { db } = await import('../../src/lib/db/index.js')
  const { workflows } = await import('../../src/lib/db/schema.js')
  const { eq } = await import('drizzle-orm')

  // Find first user in the database
  const { users } = await import('../../src/lib/db/schema.js')
  const allUsers = await db.select({ id: users.id, email: users.email }).from(users).limit(1)

  if (allUsers.length === 0) {
    console.error('[seed-stress-canvas] No users found in database. Create a user first.')
    process.exit(1)
  }

  const userId = allUsers[0].id
  const canvas = { nodes, edges, viewport: { x: 0, y: 0, zoom: 0.5 } }

  const [saved] = await db
    .insert(workflows)
    .values({
      userId,
      name: 'Stress Test Canvas (30 nodes / 50 edges)',
      canvas: canvas as unknown as typeof workflows.$inferInsert['canvas'],
    })
    .returning({ id: workflows.id })

  console.error(`[seed-stress-canvas] Saved workflow id=${saved.id} for user=${allUsers[0].email}`)
  console.error(`[seed-stress-canvas] Open: /canvas to load the workflow (select from sidebar)`)
}

async function main() {
  const nodes = generateNodes()
  const edges = generateEdges()

  const output = {
    nodes,
    edges,
    viewport: { x: 0, y: 0, zoom: 0.5 },
  }

  const shouldSave = process.argv.includes('--save')

  if (shouldSave) {
    await saveToDatabase(nodes, edges)
  } else {
    // Default: output JSON to stdout for piping/inspection
    process.stdout.write(JSON.stringify(output, null, 2))
    process.stdout.write('\n')
  }
}

main().catch((err) => {
  console.error('[seed-stress-canvas] Error:', err)
  process.exit(1)
})
