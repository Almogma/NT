/** The parts of Cloudflare's runtime that the bot uses. */
interface D1Result<T> {
  results: T[];
  meta: { changes: number };
}
interface D1PreparedStatement {
  bind(...values: (string | number | null)[]): D1PreparedStatement;
  run<T = unknown>(): Promise<D1Result<T>>;
  all<T = unknown>(): Promise<D1Result<T>>;
  first<T = unknown>(): Promise<T | null>;
}
interface D1Database {
  prepare(sql: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
}
interface ScheduledController {
  scheduledTime: number;
}
interface RequestInit {
  cf?: { cacheTtl?: number; cacheEverything?: boolean };
}
/** For the tests, where Node's own SQLite stands in for D1. */
declare module "node:sqlite" {
  export type SQLInputValue = string | number | null;
  export class DatabaseSync {
    constructor(path: string);
    exec(sql: string): void;
    prepare(sql: string): { all(...values: SQLInputValue[]): unknown[]; get(...values: SQLInputValue[]): unknown };
  }
}
