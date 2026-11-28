import * as fsp from 'node:fs/promises'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { readOnlyPlanIdentity } from '../../cli/content-identity'
import { FileJournalStore } from '../../cli/state'
import { buildPlan } from '../../src/core/plan'
import { DEFAULT_ROOT_CONFIG } from '../../src/core/scan-policy'
import type { ScanManifest } from '../../src/core/types'
import type { PlanRow } from '../../src/core/validate'

// Drives the shipped private journal store and the read-only plan identity the CLI prints.
// Native mutations stay off: this test never calls apply.

const scan: ScanManifest = {
  schema: 'scan-manifest',
  version: 1,
  scanId: 'ignored-by-identity',
  status: 'complete',
  abortReason: null,
  profile: 'native',
  mode: 'organize',
  policyId: 'policy',
  root: { id: 'r-test', displayHint: 'hint' },
  bounds: { maxFiles: 10, maxBytes: 1000, maxDepth: 4, maxEntries: 10 },
  totals: { eligibleFiles: 1, eligibleBytes: 4, encounteredEntries: 1, skipped: 0, blocked: 0, zeroByte: 0, projectTrees: 0 },
  skipped: [],
  projectRoots: [],
  files: [{
    id: 'f001',
    relPath: 'notes.txt',
    ext: '.txt',
    size: 4,
    mtimeMs: 1_700_000_000_000,
    sha256: 'a'.repeat(64),
    identity: 'vol:1',
    provenance: 'computed-native',
  }],
}

function row(): PlanRow {
  return {
    rowId: 'f001',
    fileId: 'f001',
    source: 'notes.txt',
    size: 4,
    mtimeMs: 1_700_000_000_000,
    sha256: 'a'.repeat(64),
    identity: 'vol:1',
    categoryId: 'documents',
    basename: 'notes',
    destination: '_Organized/Documents/notes.txt',
    provenance: 'heuristic',
    batchId: 'heur-stable',
    confidence: 0.5,
    reason: 'name',
    included: true,
    proposalIssues: [],
    issues: [],
    noop: false,
  }
}

let state = ''

afterEach(async () => {
  if (state) await fsp.rm(state, { recursive: true, force: true })
})

describe('shipped private plan persistence', () => {
  it('writes a plan through FileJournalStore and reads the same text back', async () => {
    state = await fsp.mkdtemp(path.join(os.tmpdir(), 'declutter-persist-'))
    const identity = readOnlyPlanIdentity(scan, [row()])
    const again = readOnlyPlanIdentity(scan, [row()])
    expect(identity).toEqual(again)
    expect(identity.planId.startsWith('plan-')).toBe(true)
    const plan = buildPlan({
      planId: identity.planId,
      kind: 'organize',
      scan: { ...scan, scanId: identity.scanId },
      config: DEFAULT_ROOT_CONFIG,
      rows: [row()],
    })
    const text = JSON.stringify(plan)
    const store = new FileJournalStore(state)
    await store.writePlan(identity.planId, text)
    expect(await store.readPlan(identity.planId)).toBe(text)
    const reloaded = new FileJournalStore(state)
    expect(await reloaded.readPlan(identity.planId)).toBe(text)
    expect(JSON.parse((await reloaded.readPlan(identity.planId))!).digest).toBe(plan.digest)
  })
})
