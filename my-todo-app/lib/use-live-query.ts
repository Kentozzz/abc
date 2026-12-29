import { useCallback, useEffect, useRef, useState } from "react";

import { createClient } from "@/lib/supabase/client";

export type DbError = { message: string; code?: string };

type LoadResult<T> = { data: T | null; error: DbError | null };

// 同じ名前のチャンネルを使い回さないための連番
let channelCount = 0;

/**
 * DBからデータを読み込み、対象テーブルが変更されるたびに読み直す。
 * load と tables は、再描画のたびに変わらない値を渡すこと。
 */
export function useLiveQuery<T>(
  load: () => PromiseLike<LoadResult<T>>,
  tables: readonly string[],
) {
  const [data, setData] = useState<T>();
  const [loadError, setLoadError] = useState(false);
  const [realtimeError, setRealtimeError] = useState(false);
  const [savingCount, setSavingCount] = useState(0);

  const latestLoad = useRef(0);
  const pendingWrites = useRef(0);
  const writeQueue = useRef<Promise<unknown>>(Promise.resolve());
  const confirmedData = useRef<T | undefined>(undefined);

  const reload = useCallback(async () => {
    // 書き込み中は古い内容で画面を上書きしない（完了後に必ず読み直す）
    if (pendingWrites.current > 0) return;

    const loadId = ++latestLoad.current;
    let result: LoadResult<T>;
    try {
      result = await load();
    } catch (error) {
      result = { data: null, error: { message: String(error) } };
    }
    // より新しい読み込みや書き込みが始まっていたら、この結果は使わない
    if (loadId !== latestLoad.current) return;

    if (result.error || result.data === null) {
      console.error("データの読み込みに失敗しました", result.error);
      setLoadError(true);
      return;
    }
    confirmedData.current = result.data;
    setData(result.data);
    setLoadError(false);
  }, [load]);

  /**
   * DBに書き込み、最新の内容を読み直す。失敗したらエラーを返す。
   * optimistic を渡すと、書き込みを待たずに画面へ反映し、失敗したら元に戻す。
   */
  const mutate = useCallback(
    async (
      write: () => PromiseLike<{ error: DbError | null }>,
      optimistic?: (current: T) => T,
    ): Promise<DbError | null> => {
      pendingWrites.current++;
      latestLoad.current++;
      setSavingCount((count) => count + 1);
      if (optimistic) {
        setData((current) =>
          current === undefined ? current : optimistic(current),
        );
      }

      // 続けて操作しても、操作した順にDBへ届くようにする
      const result = writeQueue.current.then(write).then(
        ({ error }) => error,
        (error: unknown): DbError => ({ message: String(error) }),
      );
      writeQueue.current = result;
      const error = await result;

      pendingWrites.current--;
      setSavingCount((count) => count - 1);
      if (error) {
        console.error("データの保存に失敗しました", error);
        setData(confirmedData.current);
      }
      await reload();
      return error;
    },
    [reload],
  );

  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;

    // 一度に多数の行が変わっても、読み直しは1回にまとめる
    function scheduleReload() {
      clearTimeout(timer);
      timer = setTimeout(reload, 100);
    }

    const channel = supabase.channel(`live-query-${++channelCount}`);
    for (const table of tables) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        scheduleReload,
      );
    }
    channel
      .on("system", {}, (payload) => {
        if (payload.extension !== "postgres_changes") return;
        setRealtimeError(payload.status !== "ok");
        // 接続前や切断中の変更を取りこぼさないよう、つながった時点で読み直す
        if (payload.status === "ok") scheduleReload();
      })
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setRealtimeError(true);
        }
      });

    void reload();

    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [reload, tables]);

  return {
    data,
    loadError,
    realtimeError,
    isSaving: savingCount > 0,
    reload,
    mutate,
  };
}
