import { useCallback, useSyncExternalStore } from "react";

const listeners = new Set<() => void>();

// localStorage に書き込めない環境（容量超過など）では、メモリ上の値で動作を続ける
const memory = new Map<string, string | null>();

function read(key: string): string | null {
  const stored = memory.get(key);
  if (stored !== undefined) return stored;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    memory.delete(key);
  } catch {
    memory.set(key, value);
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // 他のタブでの変更も反映する
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** localStorage の文字列。サーバー描画とハイドレーション中は undefined（読み込み前）を返す */
export function useStoredString(key: string) {
  const value = useSyncExternalStore<string | null | undefined>(
    subscribe,
    () => read(key),
    () => undefined,
  );
  const setValue = useCallback(
    (next: string | null) => write(key, next),
    [key],
  );
  return [value, setValue] as const;
}
