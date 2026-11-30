/** What went wrong talking to a storage service, in words an administrator can act on. */
export class StorageError extends Error {
  /**
   * `auth`: the keys, or what they may do. `unavailable`: the service is down or too busy.
   * `network` and `timeout`: it couldn't be reached. `rejected`: it refused the request.
   */
  readonly code: 'auth' | 'unavailable' | 'network' | 'timeout' | 'rejected'
  /** The HTTP status, when the service answered. */
  readonly status: number | null
  /** The service's own error code, such as `SignatureDoesNotMatch`. */
  readonly reason: string | null

  constructor(
    code: StorageError['code'],
    message: string,
    details: { status?: number; reason?: string | null } = {},
  ) {
    super(message)
    this.name = 'StorageError'
    this.code = code
    this.status = details.status ?? null
    this.reason = details.reason ?? null
  }

  /** Whether trying again later could work. */
  get retryable(): boolean {
    return this.code !== 'auth' && this.code !== 'rejected'
  }
}
