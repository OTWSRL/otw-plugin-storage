import { ActionError, defineAdmin } from '@otwdesign/sdk'
import type { ChosenState, LastCheck } from './admin-screens'
import storage, { internalsOf } from './index'

const MANAGE = 'storage.manage'
/** Where the last connection test's results wait for the Status screen. */
const LAST_CHECK = 'last-check'
const DAY = 24 * 60 * 60

/** The site's own origin, from Settings › General: what a bucket's CORS rules must name. */
function originOf(address: string | undefined): string | null {
  try {
    return address ? new URL(address).origin : null
  } catch {
    return null
  }
}

/**
 * The admin entry: Storage's screens by name, path and menu, and their actions. Next.js loads
 * every route's code when the server starts, the admin's included, so what the screens draw is
 * in a module of its own, imported the first time one of them is opened.
 *
 * A page's `load` imports it and hands the screen on with the data: an `async` component would
 * do too, but React sends such a screen as one more row of the page's data.
 */
export default defineAdmin(storage, (cms) => {
  const service = cms.services.get('storage')
  const { driver, active, directFrom, copy, check } = internalsOf(service)
  const screens = () => import('./admin-screens')
  const chosen = (): ChosenState => {
    const found = driver()
    return typeof found === 'string'
      ? { label: null, problem: found, direct: false, publicUrl: null, warnings: [] }
      : {
          label: found.label,
          problem: found.problem(),
          direct: found.directUploads,
          publicUrl: found.publicUrl('…'),
          warnings: found.warnings?.() ?? [],
        }
  }

  cms.admin.page({
    name: 'status',
    path: '/',
    title: 'Storage',
    capability: MANAGE,
    menu: { label: 'Status', order: 10 },
    load: async () => {
      const [{ StatusPage }, { parseLimit }] = await Promise.all([screens(), import('./usage')])
      return {
        Screen: StatusPage,
        state: chosen(),
        active: active(),
        directFrom: directFrom(),
        last: (await cms.cache.get<LastCheck>(LAST_CHECK, { durable: true })) ?? null,
        usage: await service.usage(),
        limitTyped: parseLimit(cms.settings.get('storage.limit_gb')),
        now: Date.now(),
      }
    },
    component: ({ data: { Screen, ...shown } }) => (
      <Screen
        {...shown}
        settingsUrl={cms.admin.url('/settings')}
        testUrl={cms.admin.actionUrl('test-connection')}
      />
    ),
  })

  cms.admin.action({
    name: 'test-connection',
    capability: MANAGE,
    handler: async () => {
      const results = await check(originOf(cms.settings.get('site.url')))
      const last: LastCheck = { at: new Date().toISOString(), results }
      await cms.cache.set(LAST_CHECK, last, { durable: true, ttlSeconds: 30 * DAY })
      const failed = results.filter((result) => !result.ok)
      if (failed.length > 0) {
        throw new ActionError(
          `${failed.length} of ${results.length} checks failed. ${failed[0]!.step}: ${failed[0]!.detail ?? ''}`,
        )
      }
      return { notice: `The storage passed all ${results.length} checks.` }
    },
  })

  // ── Copying the disk's uploads across ───────────────────────────────────────

  cms.admin.page({
    name: 'copy',
    path: '/copy',
    title: 'Copy Files to Storage',
    capability: MANAGE,
    menu: { label: 'Copy Files to Storage', parent: 'tools', order: 60 },
    load: async () => {
      const [{ CopyPage }, runs] = await Promise.all([screens(), copy()])
      return { Screen: CopyPage, run: await runs.latest(), state: chosen(), active: active() }
    },
    component: ({ data: { Screen, ...shown } }) => (
      <Screen
        {...shown}
        settingsUrl={cms.admin.url('/settings')}
        copyUrl={cms.admin.url('/copy')}
        startUrl={cms.admin.actionUrl('start-copy')}
        cancelUrl={cms.admin.actionUrl('cancel-copy')}
      />
    ),
  })

  cms.admin.action({
    name: 'start-copy',
    capability: MANAGE,
    handler: async () => {
      try {
        await (await copy()).start()
      } catch (error) {
        cms.logger.error('Storage: the copy could not start', { error })
        const why = error instanceof Error ? error.message : 'see the server’s log'
        throw new ActionError(`The copy couldn’t start: ${why}`)
      }
      return { redirect: cms.admin.url('/copy'), notice: 'Copying has begun, in the background.' }
    },
  })

  cms.admin.action({
    name: 'cancel-copy',
    capability: MANAGE,
    handler: async () => {
      await (await copy()).cancel()
      return { redirect: cms.admin.url('/copy'), notice: 'The copy was cancelled.' }
    },
  })

  // ── Settings ────────────────────────────────────────────────────────────────

  cms.admin.settingsPage({
    name: 'settings',
    path: '/settings',
    title: 'Storage Settings',
    capability: MANAGE,
    menu: { label: 'Settings', parent: 'storage', order: 20 },
  })
  cms.admin.settingsSection({
    name: 'where',
    page: 'storage.settings',
    title: 'Where files are kept',
    fields: ['storage.driver', 'storage.active'],
    link: { label: 'Test the Connection', url: cms.admin.url('/') },
  })
  cms.admin.settingsSection({
    name: 's3',
    page: 'storage.settings',
    title: 'The bucket',
    order: 20,
    showWhen: { setting: 'storage.driver', is: 's3' },
    fields: [
      'storage.s3_service',
      'storage.s3_bucket',
      'storage.s3_account',
      'storage.s3_region',
      'storage.s3_endpoint',
      'storage.s3_path_style',
      'storage.s3_no_overwrite',
      'storage.s3_access_key_id',
      'storage.s3_secret_access_key',
      'storage.public_url',
    ],
  })
  cms.admin.settingsSection({
    name: 'blob',
    page: 'storage.settings',
    title: 'The Blob store',
    order: 30,
    showWhen: { setting: 'storage.driver', is: 'vercel-blob' },
    fields: ['storage.blob_access', 'storage.blob_token'],
  })
  cms.admin.settingsSection({
    name: 'files',
    page: 'storage.settings',
    title: 'Files',
    order: 40,
    fields: ['storage.prefix', 'storage.direct_uploads', 'storage.cache', 'storage.limit_gb'],
  })
})
