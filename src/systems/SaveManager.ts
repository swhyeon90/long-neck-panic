export interface SaveManager {
  getBestHeight(): number;
  saveBestHeight(height: number): void;
}

const BEST_HEIGHT_KEY = 'long-neck-panic:best-height';

export class LocalStorageSaveManager implements SaveManager {
  getBestHeight(): number {
    try {
      const value = window.localStorage.getItem(BEST_HEIGHT_KEY);
      return value ? Number.parseInt(value, 10) || 0 : 0;
    } catch {
      return 0;
    }
  }

  saveBestHeight(height: number): void {
    const normalizedHeight = Math.max(0, Math.floor(height));

    try {
      window.localStorage.setItem(BEST_HEIGHT_KEY, normalizedHeight.toString());
    } catch {
      // Storage can be disabled in private or embedded browser contexts.
    }
  }
}
