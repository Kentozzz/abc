"use client";

import { useState, type FormEvent } from "react";
import {
  closestCenter,
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Plus, Trash2 } from "lucide-react";

import { ErrorMessage, LoadingMessage } from "@/components/status-message";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useTasks, type Comment, type Task } from "@/lib/tasks";
import type { User } from "@/lib/users";
import { cn } from "@/lib/utils";

type ColumnId = "todo" | "done";

const COLUMNS = [
  {
    id: "todo",
    title: "未完了",
    emptyText: "未完了のタスクはありません",
    dot: "bg-indigo-500",
    badge:
      "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300",
    highlight: "border-indigo-400 bg-indigo-50 dark:bg-indigo-500/10",
  },
  {
    id: "done",
    title: "完了済み",
    emptyText: "完了したタスクはまだありません",
    dot: "bg-emerald-500",
    badge:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
    highlight: "border-emerald-400 bg-emerald-50 dark:bg-emerald-500/10",
  },
] as const;

type Column = (typeof COLUMNS)[number];

function columnOf(task: Task): ColumnId {
  return task.completed ? "done" : "todo";
}

/** ドロップ先のID（カラムまたはタスク）から、該当するカラムを求める */
function findColumn(
  tasks: Task[],
  id: UniqueIdentifier | undefined,
): ColumnId | null {
  if (id === "todo" || id === "done") return id;
  const task = tasks.find((item) => item.id === id);
  return task ? columnOf(task) : null;
}

export function TodoApp({ user }: { user: User }) {
  const {
    data,
    loadError,
    realtimeError,
    saveError,
    isSaving,
    reload,
    addTask,
    addComment,
    deleteTask,
    moveTask,
  } = useTasks(user.id);
  const tasks = data ?? [];
  const [text, setText] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [activeId, setActiveId] = useState<UniqueIdentifier | null>(null);
  const [overColumn, setOverColumn] = useState<ColumnId | null>(null);

  const sensors = useSensors(
    // 少し動かすまではドラッグとみなさず、クリック操作を妨げない
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // タッチは長押しで開始し、通常のスクロールを妨げない
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const activeTask = tasks.find((task) => task.id === activeId);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmed = text.trim();
    if (!trimmed || isAdding) return;

    setIsAdding(true);
    // 失敗したときは、入力した内容を残す
    if (await addTask(trimmed)) setText("");
    setIsAdding(false);
  }

  // 移動先カラムの末尾に並ぶよう、全体の最後に移す
  function setCompleted(id: number, completed: boolean) {
    const task = tasks.find((item) => item.id === id);
    if (!task) return;
    const rest = tasks.filter((item) => item.id !== id);
    void moveTask(id, completed, [...rest, task]);
  }

  // ポインター直下のカラムを決め、その中で最も近いタスクをドロップ先にする
  const detectCollision: CollisionDetection = (args) => {
    if (!args.pointerCoordinates) return closestCorners(args);

    const column = pointerWithin(args).find(
      ({ id }) => id === "todo" || id === "done",
    );
    if (!column) return [];

    const nearest = closestCenter({
      ...args,
      droppableContainers: args.droppableContainers.filter(
        ({ id }) => id !== column.id && findColumn(tasks, id) === column.id,
      ),
    });
    return nearest.length > 0 ? nearest : [column];
  };

  function resetDrag() {
    setActiveId(null);
    setOverColumn(null);
  }

  function handleDragOver({ over }: DragOverEvent) {
    setOverColumn(findColumn(tasks, over?.id));
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    resetDrag();
    if (!over || active.id === over.id) return;

    const activeIndex = tasks.findIndex((task) => task.id === active.id);
    const overIndex = tasks.findIndex((task) => task.id === over.id);
    const target = findColumn(tasks, over.id);
    if (activeIndex === -1 || !target) return;

    const task = tasks[activeIndex];

    // 同じカラム内の並べ替え
    if (columnOf(task) === target) {
      if (overIndex !== -1) {
        const next = arrayMove(tasks, activeIndex, overIndex);
        void moveTask(task.id, task.completed, next);
      }
      return;
    }

    // 別カラムへの移動：重なったタスクの上半分なら前、下半分なら後ろに入れる
    const rest = tasks.filter((item) => item.id !== task.id);
    let insertAt = rest.length;
    if (overIndex !== -1) {
      const rect = active.rect.current.translated;
      const isBelow =
        rect !== null &&
        rect.top + rect.height / 2 > over.rect.top + over.rect.height / 2;
      insertAt =
        rest.findIndex((item) => item.id === over.id) + (isBelow ? 1 : 0);
    }
    void moveTask(task.id, target === "done", [
      ...rest.slice(0, insertAt),
      task,
      ...rest.slice(insertAt),
    ]);
  }

  const taskName = (id: UniqueIdentifier) =>
    `「${tasks.find((task) => task.id === id)?.text ?? ""}」`;
  const columnName = (id: UniqueIdentifier | undefined) => {
    const columnId = findColumn(tasks, id);
    return COLUMNS.find((column) => column.id === columnId)?.title;
  };

  const announcements: Announcements = {
    onDragStart: ({ active }) => `${taskName(active.id)}を持ち上げました。`,
    onDragOver: ({ over }) =>
      over ? `${columnName(over.id)}カラムの上にあります。` : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? `${taskName(active.id)}を${columnName(over.id)}カラムに置きました。`
        : `${taskName(active.id)}を元の位置に戻しました。`,
    onDragCancel: ({ active }) =>
      `${taskName(active.id)}の移動をキャンセルしました。`,
  };

  if (!data) {
    return loadError ? (
      <ErrorMessage onRetry={reload}>
        タスクを読み込めませんでした。
      </ErrorMessage>
    ) : (
      <LoadingMessage />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <form
        onSubmit={handleSubmit}
        className="flex gap-2 rounded-2xl border bg-card p-3 shadow-sm"
      >
        <Input
          type="text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          readOnly={isAdding}
          placeholder="新しいタスクを入力"
          aria-label="新しいタスク"
          autoComplete="off"
          className="h-10 rounded-xl"
        />
        <Button
          type="submit"
          disabled={!text.trim() || isAdding}
          className="h-10 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700"
        >
          <Plus />
          {isAdding ? "追加中…" : "追加"}
        </Button>
      </form>

      {saveError && <ErrorMessage>{saveError}</ErrorMessage>}
      {loadError && (
        <ErrorMessage onRetry={reload}>
          最新のタスクを読み込めませんでした。
        </ErrorMessage>
      )}
      {realtimeError && (
        <ErrorMessage onRetry={reload}>
          自動更新に接続できません。他のタブでの変更は、再読み込みすると表示されます。
        </ErrorMessage>
      )}
      <p
        role="status"
        className="h-4 text-right text-xs leading-4 text-muted-foreground"
      >
        {isSaving && "保存中…"}
      </p>

      <DndContext
        id="todo-board"
        sensors={sensors}
        collisionDetection={detectCollision}
        onDragStart={({ active }) => setActiveId(active.id)}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={resetDrag}
        accessibility={{
          announcements,
          screenReaderInstructions: {
            draggable:
              "スペースキーで持ち上げ、矢印キーで移動し、もう一度スペースキーで置きます。Escキーでキャンセルします。",
          },
        }}
      >
        <div className="grid items-start gap-4 md:grid-cols-2 md:gap-6">
          {COLUMNS.map((column) => (
            <BoardColumn
              key={column.id}
              column={column}
              tasks={tasks.filter((task) => columnOf(task) === column.id)}
              highlighted={overColumn === column.id}
              onCompletedChange={setCompleted}
              onDelete={deleteTask}
              onAddComment={addComment}
            />
          ))}
        </div>

        <DragOverlay dropAnimation={null}>
          {activeTask && (
            <div
              className={cn(
                cardClassName,
                "h-full rotate-2 cursor-grabbing overflow-hidden shadow-xl",
              )}
            >
              <div className="py-3.5 pl-9 pr-2">
                <TaskText task={activeTask} />
              </div>
              <div className="border-t p-3">
                <CommentList comments={activeTask.comments} />
              </div>
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

type TaskActions = {
  onCompletedChange: (id: number, completed: boolean) => void;
  onDelete: (id: number) => void;
  onAddComment: (taskId: number, text: string) => Promise<boolean>;
};

function BoardColumn({
  column,
  tasks,
  highlighted,
  ...actions
}: {
  column: Column;
  tasks: Task[];
  highlighted: boolean;
} & TaskActions) {
  const { setNodeRef } = useDroppable({ id: column.id });
  const headingId = `column-${column.id}`;

  return (
    <section
      ref={setNodeRef}
      aria-labelledby={headingId}
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-2xl border bg-slate-100/70 p-3 transition-colors dark:bg-slate-900/60 sm:p-4 md:min-h-80",
        highlighted && column.highlight,
      )}
    >
      <div className="flex items-center gap-2 px-1">
        <span className={cn("size-2.5 rounded-full", column.dot)} />
        <h2 id={headingId} className="font-semibold">
          {column.title}
        </h2>
        <span
          className={cn(
            "ml-auto rounded-full px-2.5 py-0.5 text-xs font-medium",
            column.badge,
          )}
        >
          {tasks.length}件
        </span>
      </div>

      <SortableContext
        items={tasks.map((task) => task.id)}
        strategy={verticalListSortingStrategy}
      >
        {tasks.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 px-4 py-10 text-center text-sm text-muted-foreground dark:border-slate-700">
            {column.emptyText}
          </p>
        ) : (
          <ul aria-labelledby={headingId} className="flex flex-col gap-2.5">
            {tasks.map((task) => (
              <TaskCard key={task.id} task={task} {...actions} />
            ))}
          </ul>
        )}
      </SortableContext>
    </section>
  );
}

const cardClassName =
  "rounded-xl border bg-card text-card-foreground shadow-sm";

function TaskCard({
  task,
  onCompletedChange,
  onDelete,
  onAddComment,
}: { task: Task } & TaskActions) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        cardClassName,
        "hover:shadow-md",
        isDragging && "opacity-40",
      )}
    >
      {/* マウスとタッチはこの行全体、キーボードはつまみのボタンからドラッグできる。
          コメント欄は文字の選択や入力を妨げないよう、対象に含めない */}
      <div
        className="flex cursor-grab touch-manipulation select-none items-start gap-1 p-2"
        {...listeners}
      >
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          aria-label={`「${task.text}」を移動`}
          className="mt-1.5 shrink-0 cursor-grab rounded p-0.5 text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <GripVertical className="size-5" />
        </button>
        <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 py-1.5">
          <Checkbox
            className="mt-1 border-slate-400 data-[state=checked]:border-emerald-500 data-[state=checked]:bg-emerald-500 data-[state=checked]:text-white"
            checked={task.completed}
            onCheckedChange={(checked) =>
              onCompletedChange(task.id, checked === true)
            }
          />
          <TaskText task={task} />
        </label>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="shrink-0 text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400"
          aria-label={`「${task.text}」を削除`}
          onClick={() => onDelete(task.id)}
        >
          <Trash2 />
        </Button>
      </div>
      <div className="flex flex-col gap-2.5 border-t p-3">
        <CommentList comments={task.comments} />
        <CommentForm
          taskText={task.text}
          onAdd={(text) => onAddComment(task.id, text)}
        />
      </div>
    </li>
  );
}

function CommentList({ comments }: { comments: Comment[] }) {
  if (comments.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">コメントはありません</p>
    );
  }

  return (
    <ul aria-label="コメント" className="flex flex-col gap-1.5">
      {comments.map((comment) => (
        <li
          key={comment.id}
          className="rounded-lg bg-slate-100 px-3 py-2 dark:bg-slate-800"
        >
          <p className="break-words text-xs font-semibold text-muted-foreground">
            {comment.author.name}
          </p>
          <p className="break-words text-sm">{comment.text}</p>
        </li>
      ))}
    </ul>
  );
}

function CommentForm({
  taskText,
  onAdd,
}: {
  taskText: string;
  onAdd: (text: string) => Promise<boolean>;
}) {
  const [text, setText] = useState("");
  const [isAdding, setIsAdding] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmed = text.trim();
    if (!trimmed || isAdding) return;

    setIsAdding(true);
    if (await onAdd(trimmed)) setText("");
    setIsAdding(false);
  }

  return (
    <form onSubmit={handleSubmit} className="flex gap-2">
      <Input
        type="text"
        value={text}
        onChange={(event) => setText(event.target.value)}
        readOnly={isAdding}
        placeholder="コメントを入力"
        aria-label={`「${taskText}」へのコメント`}
        autoComplete="off"
        className="h-8 rounded-lg"
      />
      <Button
        type="submit"
        variant="secondary"
        size="sm"
        disabled={!text.trim() || isAdding}
        className="shrink-0 rounded-lg"
      >
        {isAdding ? "追加中…" : "追加"}
      </Button>
    </form>
  );
}

function TaskText({ task }: { task: Task }) {
  return (
    <span
      className={cn(
        "min-w-0 break-words",
        task.completed && "text-muted-foreground line-through",
      )}
    >
      {task.text}
    </span>
  );
}
