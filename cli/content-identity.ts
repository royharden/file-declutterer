import { createHash } from 'node:crypto'
import { canonicalJson } from '../src/core/plan.js'
import type { ScanManifest } from '../src/core/types.js'
import { isBlocked, type PlanRow } from '../src/core/validate.js'

// Read-only propose identities. The same folder bytes, metadata and accepted moves
// must print the same plan id and digest on a later process. These ids are not run
// ids: apply still refuses until native mutations are qualified, and it does not
// reuse this helper for journaled work.

export function readOnlyFileMaterial(scan: Pick<ScanManifest, 'root' | 'files'>): string {
  return canonicalJson({
    rootId: scan.root.id,
    files: scan.files.map((file) => ({
      id: file.id,
      relPath: file.relPath,
      size: file.size,
      mtimeMs: file.mtimeMs,
      sha256: file.sha256,
      identity: file.identity,
    })),
  })
}

export function contentId(prefix: string, material: string): string {
  const hex = createHash('sha256').update(material).digest('hex').slice(0, 16)
  return `${prefix}-${hex}`
}

export function heuristicBatchId(scan: Pick<ScanManifest, 'root' | 'files'>): string {
  return contentId('heur', readOnlyFileMaterial(scan))
}

/** Plan and scan ids for the accepted rows after edits and validation. */
export function readOnlyPlanIdentity(scan: Pick<ScanManifest, 'root' | 'files'>, rows: PlanRow[]): { planId: string; scanId: string } {
  const moves = rows
    .filter((row) => row.included && !row.noop && row.destination !== null && !isBlocked(row))
    .map((row) => ({
      fileId: row.fileId,
      source: row.source,
      destination: row.destination,
      size: row.size,
      mtimeMs: row.mtimeMs,
      sha256: row.sha256,
      identity: row.identity,
      provenance: row.provenance,
    }))
  const material = canonicalJson({ files: readOnlyFileMaterial(scan), moves })
  return { planId: contentId('plan', material), scanId: contentId('scan', material) }
}
