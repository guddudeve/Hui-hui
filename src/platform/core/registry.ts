// ============================================================================
// PLATFORM CORE — generic registry (master-spec §4B "component registry").
// ----------------------------------------------------------------------------
// The ONE mutable name→value map primitive behind the component registry,
// widget manifests and (conceptually) the package registry. Registries make
// the runtime inversion possible: the core never imports a section or widget
// directly — it looks them up here, and modules register themselves at boot.
// ============================================================================

import { NotFoundError } from './errors'

export class Registry<T> {
  private readonly items = new Map<string, T>()
  constructor(
    public readonly name: string,
    private readonly describe: (value: T) => string = () => 'item',
  ) {}

  register(id: string, value: T): this {
    this.items.set(id, value)
    return this
  }

  registerAll(entries: Record<string, T>): this {
    for (const [id, value] of Object.entries(entries)) this.register(id, value)
    return this
  }

  has(id: string): boolean {
    return this.items.has(id)
  }

  /** Throws NotFoundError when absent — use `maybe` for optional lookups. */
  get(id: string): T {
    const value = this.items.get(id)
    if (value === undefined)
      throw new NotFoundError(`${this.name}: no "${id}" registered`, { registry: this.name, id })
    return value
  }

  maybe(id: string): T | undefined {
    return this.items.get(id)
  }

  ids(): string[] {
    return [...this.items.keys()]
  }

  entries(): [string, T][] {
    return [...this.items.entries()]
  }

  size(): number {
    return this.items.size
  }

  toString(): string {
    return `${this.name}(${this.size()}: ${this.ids().map((id) => this.describe(this.items.get(id)!)).join(', ')})`
  }
}
