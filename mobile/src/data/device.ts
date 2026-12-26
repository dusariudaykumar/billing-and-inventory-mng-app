import { SQLiteStorage } from 'expo-sqlite/kv-store';

// Kept per phone, not per session: signing out or switching store clears `cache`, never this.
export const device = new SQLiteStorage('srd-device.db');
