import { useCallback, useState } from "react";

import { createClient } from "@/lib/supabase/client";
import { useLiveQuery, type DbError } from "@/lib/use-live-query";

export type Comment = {
  id: number;
  text: string;
  author: { name: string };
};

export type Task = {
  id: number;
  text: string;
  completed: boolean;
  comments: Comment[];
};

const TABLES = ["tasks", "comments"] as const;

/** 指定したユーザーのタスクを、並び順どおりに読み書きする */
export function useTasks(userId: number) {
  const load = useCallback(
    () =>
      createClient()
        .from("tasks")
        .select("id, text, completed, comments(id, text, author:users(name))")
        .eq("user_id", userId)
        .order("position")
        .order("id")
        .order("id", { referencedTable: "comments" })
        .overrideTypes<Task[], { merge: false }>(),
    [userId],
  );
  const { mutate, ...query } = useLiveQuery<Task[]>(load, TABLES);
  const [saveError, setSaveError] = useState<string | null>(null);

  async function save(
    failureMessage: string,
    write: () => PromiseLike<{ error: DbError | null }>,
    optimistic?: (current: Task[]) => Task[],
  ): Promise<boolean> {
    setSaveError(null);
    const error = await mutate(write, optimistic);
    if (error) setSaveError(failureMessage);
    return !error;
  }

  return {
    ...query,
    saveError,

    /** 成功したら true を返す */
    addTask: (text: string) =>
      save("タスクを追加できませんでした。", () =>
        createClient().from("tasks").insert({ user_id: userId, text }),
      ),

    /** 成功したら true を返す */
    addComment: (taskId: number, text: string) =>
      save("コメントを追加できませんでした。", () =>
        createClient()
          .from("comments")
          .insert({ task_id: taskId, user_id: userId, text }),
      ),

    deleteTask: (id: number) =>
      save(
        "タスクを削除できませんでした。",
        () => createClient().from("tasks").delete().eq("id", id),
        (current) => current.filter((task) => task.id !== id),
      ),

    /** タスクの完了状態を変え、全体を next の順に並べる */
    moveTask: (id: number, completed: boolean, next: Task[]) =>
      save(
        "タスクの変更を保存できませんでした。",
        () =>
          createClient().rpc("move_task", {
            p_user_id: userId,
            p_task_id: id,
            p_completed: completed,
            p_ordered_ids: next.map((task) => task.id),
          }),
        () =>
          next.map((task) => (task.id === id ? { ...task, completed } : task)),
      ),
  };
}
