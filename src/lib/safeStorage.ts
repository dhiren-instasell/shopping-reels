// In-memory fallback storage
const memoryStorage: Map<string, string> = new Map();

type StorageType = "local" | "session";

function getStorage(type: StorageType): Storage | null {
  try {
    const storage = type === "local" ? window.localStorage : window.sessionStorage;
    // Test if storage is actually accessible
    const testKey = "__storage_test__";
    storage.setItem(testKey, "1");
    storage.removeItem(testKey);
    return storage;
  } catch {
    return null;
  }
}

export function safeGetItem(key: string, type: StorageType = "local"): string | null {
  const memoryKey = `${type}:${key}`;  
  // Check memory first (may contain updates from when storage was inaccessible)
  if (memoryStorage.has(memoryKey)) {
    return memoryStorage.get(memoryKey) ?? null;
  }
  try {
    const storage = getStorage(type);
    if (storage) {
      return storage.getItem(key);
    }
  } catch (e) {
    console.warn(`[safeStorage] Failed to get "${key}" from ${type}Storage:`, e);
  }
  return null;
}

export function safeSetItem(key: string, value: string, type: StorageType = "local"): boolean {
  const memoryKey = `${type}:${key}`;

  try {
    const storage = getStorage(type);
    if (storage) {
      storage.setItem(key, value);
      // Also keep in memory as backup
      memoryStorage.set(memoryKey, value);
      return true;
    }
  } catch (e) {
    console.warn(`[safeStorage] Failed to set "${key}" in ${type}Storage:`, e);
  }

  // Fallback to memory only
  memoryStorage.set(memoryKey, value);
  return false;
}

export function safeRemoveItem(key: string, type: StorageType = "local"): void {
  const memoryKey = `${type}:${key}`;

  try {
    const storage = getStorage(type);
    if (storage) {
      storage.removeItem(key);
    }
  } catch (e) {
    console.warn(`[safeStorage] Failed to remove "${key}" from ${type}Storage:`, e);
  }

  memoryStorage.delete(memoryKey);
}