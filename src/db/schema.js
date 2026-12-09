export const DB_NAME = 'flow_boards_db_v1'
export const DB_VERSION = 1

export const STORES = {
  PROFILE: 'member_profile',
  BOARDS: 'boards_data',
  AUTOMATIONS: 'automations_rules',
  FOCUS: 'focus_sessions',
  SYNC_QUEUE: 'offline_sync_queue'
}

export const SCHEMA = [
  { name: STORES.PROFILE, keyPath: 'id' },
  { name: STORES.BOARDS, keyPath: 'id' },
  { name: STORES.AUTOMATIONS, keyPath: 'id' },
  { name: STORES.FOCUS, keyPath: 'id', autoIncrement: true },
  { name: STORES.SYNC_QUEUE, keyPath: 'id', autoIncrement: true }
]
