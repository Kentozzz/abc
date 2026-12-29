-- Todoアプリのデータベース定義
-- Supabase の SQL Editor に貼り付けて、一度だけ実行する。
-- 途中でエラーになった場合は、すべて取り消される。
--
-- 注意：学習用の設定。本人確認をしないため、プロジェクトのURLと公開キーを
-- 知っている人は、全員分のデータを読み書きできる。このまま公開しないこと。

begin;

-- ---------------------------------------------------------------- テーブル

create table public.users (
  id bigint generated always as identity primary key,
  name text not null check (btrim(name) <> ''),
  -- 初期ユーザーは null。登録時はアプリ側で小文字にそろえる
  email text unique check (email = lower(email)),
  created_at timestamptz not null default now()
);

create table public.tasks (
  id bigint generated always as identity primary key,
  user_id bigint not null references public.users (id) on delete cascade,
  text text not null check (btrim(text) <> ''),
  completed boolean not null default false,
  -- 並び順（小さいほど上）。初期値は現在時刻のミリ秒で、必ず末尾に並ぶ。
  -- 並べ替えると move_task が 1, 2, 3... と振り直す
  position bigint not null
    default (extract(epoch from clock_timestamp()) * 1000)::bigint,
  created_at timestamptz not null default now()
);

create table public.comments (
  id bigint generated always as identity primary key,
  task_id bigint not null references public.tasks (id) on delete cascade,
  -- 投稿者
  user_id bigint not null references public.users (id) on delete cascade,
  text text not null check (btrim(text) <> ''),
  created_at timestamptz not null default now()
);

create index tasks_user_id_position_idx on public.tasks (user_id, position);
create index comments_task_id_idx on public.comments (task_id);
create index comments_user_id_idx on public.comments (user_id);

-- ---------------------------------------------------------------- 関数

-- タスクの完了状態と、そのユーザーのタスク全体の並び順をまとめて更新する
create function public.move_task(
  p_user_id bigint,
  p_task_id bigint,
  p_completed boolean,
  p_ordered_ids bigint[]
)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.tasks as t
  set
    position = o.position,
    completed = case when t.id = p_task_id then p_completed else t.completed end
  from unnest(p_ordered_ids) with ordinality as o (id, position)
  where t.id = o.id
    and t.user_id = p_user_id
    -- 変化のない行は更新せず、余分な Realtime 通知を出さない
    and (
      t.position <> o.position
      or (t.id = p_task_id and t.completed <> p_completed)
    );
$$;

-- ---------------------------------------------------------------- 権限

-- アプリが使う操作だけを許可する。
-- コメントはタスクの削除に連動して消えるため、delete の許可は不要
grant select, insert on public.users to anon, authenticated;
grant select, insert, update, delete on public.tasks to anon, authenticated;
grant select, insert on public.comments to anon, authenticated;
grant execute on function
  public.move_task(bigint, bigint, boolean, bigint[]) to anon, authenticated;

-- ---------------------------------------------------------------- RLS

alter table public.users enable row level security;
alter table public.tasks enable row level security;
alter table public.comments enable row level security;

-- ログイン機能がブラウザ内だけのもので、DBは利用者を区別できない。
-- そのため行による制限はかけず、操作の種類だけを制限する
create policy "users_select" on public.users
  for select to anon, authenticated using (true);
create policy "users_insert" on public.users
  for insert to anon, authenticated with check (true);

create policy "tasks_select" on public.tasks
  for select to anon, authenticated using (true);
create policy "tasks_insert" on public.tasks
  for insert to anon, authenticated with check (true);
create policy "tasks_update" on public.tasks
  for update to anon, authenticated using (true) with check (true);
create policy "tasks_delete" on public.tasks
  for delete to anon, authenticated using (true);

create policy "comments_select" on public.comments
  for select to anon, authenticated using (true);
create policy "comments_insert" on public.comments
  for insert to anon, authenticated with check (true);

-- ---------------------------------------------------------------- Realtime

alter publication supabase_realtime
  add table public.users, public.tasks, public.comments;

-- ---------------------------------------------------------------- 初期ユーザー

insert into public.users (name)
values ('田中太郎'), ('佐藤花子'), ('山田次郎');

commit;
