"use client";

import { LogOut } from "lucide-react";

import { AuthScreen } from "@/components/auth-screen";
import { ErrorMessage, LoadingMessage } from "@/components/status-message";
import { TodoApp } from "@/components/todo-app";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/users";
import { hasEnvVars } from "@/lib/utils";

export function TodoHome() {
  if (!hasEnvVars) {
    return (
      <ErrorMessage>
        Supabaseの接続情報がありません。.env.local
        を設定して、開発サーバーを再起動してください。
      </ErrorMessage>
    );
  }
  return <Session />;
}

function Session() {
  const {
    isLoading,
    loadError,
    reload,
    users,
    currentUser,
    login,
    logout,
    register,
  } = useSession();

  if (isLoading) return <LoadingMessage />;

  if (!currentUser) {
    return (
      <>
        {loadError && (
          <ErrorMessage onRetry={reload}>
            ユーザー一覧を読み込めませんでした。
          </ErrorMessage>
        )}
        {users && (
          <AuthScreen users={users} onLogin={login} onRegister={register} />
        )}
      </>
    );
  }

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h1 className="text-3xl font-bold tracking-tight">Todo</h1>
        <div className="flex min-w-0 items-center gap-3">
          <p className="min-w-0 break-words text-sm font-medium">
            ようこそ、{currentUser.name}さん
          </p>
          <Button
            type="button"
            variant="outline"
            className="shrink-0 rounded-xl"
            onClick={logout}
          >
            <LogOut />
            ログアウト
          </Button>
        </div>
      </header>
      {/* ユーザーが変わったら、入力途中の内容なども含めて作り直す */}
      <TodoApp key={currentUser.id} user={currentUser} />
    </>
  );
}
