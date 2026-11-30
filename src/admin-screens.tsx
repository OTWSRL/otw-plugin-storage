import { FormField, FormTable, Notice } from '@otwdesign/admin-ui'
import type { CheckResult } from './check'
import type { StorageUsage } from './index'
import type { CopyRun } from './schema'
import { formatSize, percentUsed, usageLevel, type MediaUsage } from './usage'

// Storage's screens. The admin entry names them and imports this file when one is opened.

/** The last connection test, as it's kept for the Status screen. */
export interface LastCheck {
  at: string
  results: CheckResult[]
}

/** The storage chosen, as the screens show it. */
export interface ChosenState {
  label: string | null
  problem: string | null
  direct: boolean
  publicUrl: string | null
  warnings: string[]
}

function when(date: Date | string): string {
  return new Date(date).toISOString().replace('T', ' ').slice(0, 16) + ' UTC'
}

/** The space the media library uses, in a sentence, against the limit when there is one. */
export function describeUsage(usage: MediaUsage, limitBytes: number | null): string {
  const files = `${usage.files} ${usage.files === 1 ? 'file' : 'files'}`
  const items = `${usage.items} ${usage.items === 1 ? 'item' : 'items'}`
  const used = formatSize(usage.bytes)
  return limitBytes === null
    ? `${used} in ${files} (${items})`
    : `${used} of ${formatSize(limitBytes)} (${percentUsed(usage.bytes, limitBytes)}%), in ${files} (${items})`
}

/** A run of the copy, in a sentence. */
export function describeRun(run: CopyRun): string {
  const counts = [
    `${run.copied} copied`,
    `${run.skipped} already there`,
    ...(run.missing > 0 ? [`${run.missing} not on the disk`] : []),
    ...(run.failed > 0 ? [`${run.failed} failed`] : []),
  ].join(', ')
  const of = `${Math.min(run.position, run.total)} of ${run.total} items`
  switch (run.status) {
    case 'running':
      return `Copying: ${of} gone through so far (${counts}).`
    case 'done':
      return `Finished ${when(run.finishedAt ?? run.updatedAt)}: ${counts}.`
    case 'cancelled':
      return `Cancelled after ${of} (${counts}).`
    case 'failed':
      return `Stopped: ${run.error ?? 'the storage wasn’t ready'}.`
  }
}

export interface StatusProps {
  state: ChosenState
  /** Whether uploads go to the storage. */
  active: boolean
  /** The size from which browsers send files straight to storage; `null` for never. */
  directFrom: number | null
  last: LastCheck | null
  usage: StorageUsage
  limitTyped: number | null | 'invalid'
  /** When the screen was asked for, in milliseconds since 1970. */
  now: number
  settingsUrl: string
  testUrl: string
}

/** Storage › Status. */
export function StatusPage({
  state,
  active: on,
  directFrom: from,
  last,
  usage,
  limitTyped,
  now,
  settingsUrl,
  testUrl,
}: StatusProps) {
  return (
    <>
      {usageLevel(usage.bytes, usage.limitBytes) === 'over' && (
        <Notice type="error">
          <p>
            The media library is over its storage limit: {describeUsage(usage, usage.limitBytes)}.
            Your provider may refuse new files.
          </p>
        </Notice>
      )}
      {usageLevel(usage.bytes, usage.limitBytes) === 'near' && (
        <Notice type="warning">
          <p>
            The media library is close to its storage limit:{' '}
            {describeUsage(usage, usage.limitBytes)}.
          </p>
        </Notice>
      )}
      {on && state.problem && (
        <Notice type="error">
          <p>
            Uploads are set to go to this storage, but it isn’t ready: {state.problem} Until then,
            uploads fail and stored files don’t show.
          </p>
        </Notice>
      )}
      {state.warnings.map((warning) => (
        <Notice key={warning} type="warning">
          <p>{warning}</p>
        </Notice>
      ))}
      <p>
        Where the media library keeps its files. <a href={settingsUrl}>Settings</a>
      </p>
      <FormTable>
        <FormField label="Uploads are kept">
          {on
            ? `In ${state.label ?? 'the storage chosen'}`
            : 'On the server’s disk: this storage is set up, but not switched on'}
        </FormField>
        <FormField label="Storage">
          {state.problem ? `Not ready: ${state.problem}` : `${state.label}, ready`}
        </FormField>
        <FormField label="Files are served">
          {state.publicUrl
            ? `From its public address: ${state.publicUrl.replace(/…$/, '')}`
            : 'Through this site, at /uploads/'}
        </FormField>
        <FormField
          label="Space used"
          description={
            [
              'What the media library holds, by its own records.',
              // A large library's count is kept a few minutes: say when it's not this moment's.
              now - new Date(usage.countedAt).getTime() > 60_000
                ? `Counted ${when(usage.countedAt)}.`
                : '',
              usage.uncountedOriginals > 0
                ? `Not counted: the untouched ${
                    usage.uncountedOriginals === 1
                      ? 'original of 1 large image'
                      : `originals of ${usage.uncountedOriginals} large images`
                  }.`
                : '',
              limitTyped === 'invalid'
                ? 'The storage limit in Settings isn’t a number of GB, so it isn’t used.'
                : '',
            ]
              .filter(Boolean)
              .join(' ') || undefined
          }
        >
          {describeUsage(usage, usage.limitBytes)}
        </FormField>
        <FormField label="Uploads from the browser">
          {!state.direct || from === null
            ? 'Every file goes through the site'
            : from === 0
              ? 'Every file goes straight to storage'
              : `Files of ${Math.round(from / (1024 * 1024))} MB or more go straight to storage`}
        </FormField>
      </FormTable>

      <h2>Test the connection</h2>
      <p>
        Stores a small file of its own, reads it back, checks that a second one can’t replace it and
        that browsers may send files, then deletes it. Nothing of the site’s is touched.
      </p>
      <form method="post" action={testUrl}>
        <p className="submit">
          <button type="submit" className="button">
            Test the Connection
          </button>
        </p>
      </form>
      {last && (
        <section aria-label="Last test">
          <h3>Last test, {when(last.at)}</h3>
          <ul className="ul-disc">
            {last.results.map((result) => (
              <li key={result.step}>
                <strong>{result.ok ? 'Passed' : 'Failed'}:</strong> {result.step}
                {result.detail ? `. ${result.detail}` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

export interface CopyProps {
  run: CopyRun | null
  state: ChosenState
  active: boolean
  settingsUrl: string
  copyUrl: string
  startUrl: string
  cancelUrl: string
}

/** Tools › Copy Files to Storage. */
export function CopyPage({
  run,
  state,
  active: on,
  settingsUrl,
  copyUrl,
  startUrl,
  cancelUrl,
}: CopyProps) {
  return (
    <>
      <p>
        Copies the uploads on this server’s disk into the storage, for a site that had files before
        it had this plugin. Files the storage already has are left alone, nothing on the disk is
        changed, and it can be run again.
      </p>
      <p>
        Run it on the server that has the files, before switching uploads to the storage: a host
        such as Vercel has no disk to copy from.
      </p>
      {on && (
        <Notice type="info">
          <p>
            Uploads already go to the storage. Files still only on the disk don’t show until they’re
            copied.
          </p>
        </Notice>
      )}
      {state.problem ? (
        <Notice type="warning">
          <p>
            The storage isn’t ready: {state.problem} <a href={settingsUrl}>Settings</a>
          </p>
        </Notice>
      ) : run?.status === 'running' ? (
        <form method="post" action={cancelUrl}>
          <p className="submit">
            <button type="submit" className="button">
              Cancel
            </button>
          </p>
        </form>
      ) : (
        <form method="post" action={startUrl}>
          <p className="submit">
            <button type="submit" className="button button-primary">
              Copy Files to {state.label}
            </button>
          </p>
        </form>
      )}
      {run && (
        <section aria-label="Last run">
          <h2>{run.status === 'running' ? 'Under way' : 'Last run'}</h2>
          <p role="status">{describeRun(run)}</p>
          {run.status === 'running' && (
            <p>
              It goes on in the background. <a href={copyUrl}>Refresh</a> to see how far it has got.
            </p>
          )}
          {run.failed > 0 && run.error && <p>The last failure: {run.error}</p>}
          {run.missingKeys.length > 0 && (
            <>
              <h3>
                Not on the disk
                {run.missing > run.missingKeys.length
                  ? ` (the first ${run.missingKeys.length} of ${run.missing})`
                  : ''}
              </h3>
              <p>The library lists these files, but the disk doesn’t have them.</p>
              <ul className="ul-disc">
                {run.missingKeys.map((key) => (
                  <li key={key}>
                    <code>{key}</code>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </>
  )
}
