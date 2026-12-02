import type { AppState } from '../state/types.js'

export const ROOM_CODE_REGEX = /^[A-Z2-9]{6}$/
export const ROOM_STORAGE_KEY = 'smashqueue:room:v1'

export interface SyncRoomRecord {
  code: string
  revision: number
  updated_at: number
  state: AppState
}

export type SyncRoomGetResponse =
  | {
      unchanged: true
      code: string
      revision: number
      updated_at: number
    }
  | ({
      unchanged: false
    } & SyncRoomRecord)

export type SyncStatus = 'local' | 'connected' | 'syncing' | 'offline' | 'error'

export function normalizeRoomCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
}
