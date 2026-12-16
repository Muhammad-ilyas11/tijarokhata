/**
 * Service adapter interfaces for TIJAROKHATA.
 *
 * Phase 1 (current): the app runs local-first. `lib/store.tsx` keeps the whole
 * AppState in React state and persists it to IndexedDB (via idb-keyval).
 * The interfaces below describe the seams Phase 2 will implement with Supabase
 * (Auth, Postgres, Storage, Realtime/sync) WITHOUT changing module code.
 *
 * Nothing here imports @supabase/* and there are no keys/URLs in this file.
 * See docs/SUPABASE_PHASE2.md for the connection plan.
 */
import type { AppState, ID, Role, SyncItem } from "@/types";

export interface AuthUser {
  id: ID;
  email: string;
  name: string;
  organizationId: ID;
  role: Role;
}

export interface AuthAdapter {
  /** Current signed-in user, or null when signed out / local-only. */
  currentUser(): Promise<AuthUser | null>;
  signIn(email: string, password: string): Promise<AuthUser>;
  signUp(email: string, password: string, name: string): Promise<AuthUser>;
  signOut(): Promise<void>;
  /** Invite a teammate into the current organization with a role. */
  invite(email: string, role: Role): Promise<void>;
}

export interface DatabaseAdapter {
  /** Load the full local snapshot for an organization (Phase 1: IndexedDB). */
  loadState(organizationId?: ID): Promise<AppState | null>;
  /** Persist the full local snapshot. Phase 2 also enqueues row-level sync. */
  saveState(state: AppState): Promise<void>;
  /** Generic row access used by repositories (Phase 2: PostgREST/RLS-scoped). */
  list<T>(table: string, organizationId: ID): Promise<T[]>;
  get<T>(table: string, id: ID): Promise<T | null>;
  upsert<T extends { id: ID }>(table: string, row: T): Promise<T>;
  remove(table: string, id: ID): Promise<void>;
}

export interface StorageAdapter {
  /** Upload a file (product image, logo, invoice PDF) and return its URL/key. */
  upload(path: string, file: Blob): Promise<string>;
  download(path: string): Promise<Blob>;
  remove(path: string): Promise<void>;
  publicUrl(path: string): string;
}

export interface SyncAdapter {
  /** Queue a local mutation for upload. Phase 1: appends to state.syncQueue. */
  enqueue(item: Omit<SyncItem, "id" | "date" | "status">): Promise<void>;
  pending(): Promise<SyncItem[]>;
  /**
   * Push pending changes and pull remote ones.
   * Phase 1 has no server: implementations must NOT claim a real sync happened.
   */
  syncNow(): Promise<{ pushed: number; pulled: number; conflicts: number }>;
  /** Subscribe to remote changes (Phase 2: Supabase Realtime). Returns unsubscribe. */
  subscribe(onChange: (entity: string) => void): () => void;
}

/**
 * Phase 1 local adapter notes:
 * - Persistence today: `lib/store.tsx` serializes AppState to IndexedDB key
 *   "tijarokhata-state-v1" via idb-keyval on every change; reads it on boot.
 * - There is no auth in Phase 1: a single local "Owner" context is assumed,
 *   employees/roles are records only, and the audit log is local.
 * - Sync queue items are bookkeeping for the future uploader; marking them
 *   "synced" in the UI is an explicitly-labelled local simulation.
 * A concrete LocalIndexedDbAdapter can wrap idb-keyval behind DatabaseAdapter
 * when modules stop using the store directly; it is intentionally not faked here.
 */
export const LOCAL_PHASE1_NOTES = {
  storage: "IndexedDB via idb-keyval (key: tijarokhata-state-v1)",
  auth: "none (single local Owner context)",
  sync: "queue only — no server contacted",
} as const;

const PHASE2 = "Phase 2: Supabase is not connected yet. See docs/SUPABASE_PHASE2.md.";

/**
 * Placeholder for the Phase 2 Supabase implementation.
 * Every method throws — there are deliberately no fake keys, URLs, or
 * @supabase imports until the project is provisioned and env vars are set.
 */
export class SupabaseAdapter implements AuthAdapter, DatabaseAdapter, StorageAdapter, SyncAdapter {
  constructor() {
    // Phase 2 will read NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY
    // from the environment (never hard-coded) and create the client here.
  }
  currentUser(): Promise<AuthUser | null> { throw new Error(PHASE2); }
  signIn(): Promise<AuthUser> { throw new Error(PHASE2); }
  signUp(): Promise<AuthUser> { throw new Error(PHASE2); }
  signOut(): Promise<void> { throw new Error(PHASE2); }
  invite(): Promise<void> { throw new Error(PHASE2); }
  loadState(): Promise<AppState | null> { throw new Error(PHASE2); }
  saveState(): Promise<void> { throw new Error(PHASE2); }
  list<T>(): Promise<T[]> { throw new Error(PHASE2); }
  get<T>(): Promise<T | null> { throw new Error(PHASE2); }
  upsert<T extends { id: ID }>(): Promise<T> { throw new Error(PHASE2); }
  remove(): Promise<void> { throw new Error(PHASE2); }
  upload(): Promise<string> { throw new Error(PHASE2); }
  download(): Promise<Blob> { throw new Error(PHASE2); }
  publicUrl(): string { throw new Error(PHASE2); }
  enqueue(): Promise<void> { throw new Error(PHASE2); }
  pending(): Promise<SyncItem[]> { throw new Error(PHASE2); }
  syncNow(): Promise<{ pushed: number; pulled: number; conflicts: number }> { throw new Error(PHASE2); }
  subscribe(): () => void { throw new Error(PHASE2); }
}
