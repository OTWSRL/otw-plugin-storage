import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { chooseDriver, type StorageDriver } from '../src/drivers'

// A site imports the plugin's entry when it starts, and its admin entry with the admin's routes.
// Whatever they import comes along. So the S3 client and its signing, the Vercel Blob driver, the
// connection test, the copy, the count of the space used and the admin's screens are imported
// inside functions: each loads the first time it's used. This keeps it so.
const source = (file: string) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')
const imports = (file: string) =>
  [...source(file).matchAll(/^(?:import|export) (type )?[^'"]*? from '([^']+)'/gms)]
    .filter(([, typeOnly]) => !typeOnly)
    .map(([, , from]) => from ?? '')

const ON_FIRST_USE = [
  './s3',
  './sigv4',
  './http',
  './vercel-blob',
  './check',
  './copy',
  './schema',
  './usage',
  './admin-screens',
]

describe('what the plugin loads before it’s used', () => {
  it('its entry: the SDK, the settings’ checks, the driver’s shape, its tables and its error', () => {
    expect(imports('index.tsx')).toEqual([
      '@otwdesign/sdk',
      'drizzle-orm',
      './config',
      './drivers',
      './migrations',
      './error',
    ])
  })

  it('its admin entry: names, paths, menus and actions', () => {
    expect(imports('admin.tsx')).toEqual(['@otwdesign/sdk', './index'])
  })

  it('nothing an entry imports reaches the clients, the tools or the screens', () => {
    const seen = new Set<string>()
    const walk = (file: string) => {
      for (const from of imports(file)) {
        if (!from.startsWith('./') || seen.has(from)) continue
        seen.add(from)
        walk(`${from.slice(2)}.${from === './index' ? 'tsx' : 'ts'}`)
      }
    }
    walk('index.tsx')
    walk('admin.tsx')
    expect([...seen].sort()).toEqual([
      './config',
      './drivers',
      './error',
      './index',
      './migrations',
    ])
    for (const module of ON_FIRST_USE) expect(seen, module).not.toContain(module)
  })

  it('they’re imported inside a function instead', () => {
    const entry = source('index.tsx')
    for (const module of ['./s3', './vercel-blob', './check', './copy', './usage']) {
      expect(entry, module).toContain(`await import('${module}')`)
    }
    expect(source('admin.tsx')).toContain("import('./admin-screens')")
  })
})

describe('the driver chosen', () => {
  const s3 = { id: 's3', label: 'S3' } as StorageDriver

  it('is one the plugin built, or one a plugin added', () => {
    const added = { id: 'other', label: 'Other' } as StorageDriver
    expect(chooseDriver('s3', { s3 }, [])).toBe(s3)
    expect(chooseDriver('plugin', { s3 }, [added])).toBe(added)
    expect(chooseDriver('plugin', { s3 }, [])).toMatch(/No plugin has added/)
    // Vercel Blob's driver is only built for a site that chose it.
    expect(chooseDriver('vercel-blob', { s3 }, [])).toBe('Choose where files are kept.')
  })

  it('is never a name every object has', () => {
    for (const name of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      expect(chooseDriver(name, { s3 }, []), name).toBe('Choose where files are kept.')
    }
  })
})
