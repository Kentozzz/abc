"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { User } from "@/lib/users";

const primaryButtonClassName =
  "h-10 w-full rounded-xl bg-indigo-600 text-white hover:bg-indigo-700";

type AuthScreenProps = {
  users: User[];
  onLogin: (id: number) => void;
  /** 失敗したら、画面に表示するメッセージを返す */
  onRegister: (name: string, email: string) => Promise<string | null>;
};

export function AuthScreen({ users, onLogin, onRegister }: AuthScreenProps) {
  const [view, setView] = useState<"login" | "register">("login");

  return (
    <div className="mx-auto w-full max-w-sm py-8">
      <h1 className="mb-6 text-center text-3xl font-bold tracking-tight">
        Todo
      </h1>
      <div className="rounded-2xl border bg-card p-6 text-card-foreground shadow-lg">
        {view === "login" ? (
          <LoginForm
            users={users}
            onLogin={onLogin}
            onShowRegister={() => setView("register")}
          />
        ) : (
          <RegisterForm
            onRegister={onRegister}
            onShowLogin={() => setView("login")}
          />
        )}
      </div>
    </div>
  );
}

function LoginForm({
  users,
  onLogin,
  onShowRegister,
}: {
  users: User[];
  onLogin: (id: number) => void;
  onShowRegister: () => void;
}) {
  const [userId, setUserId] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (userId) onLogin(Number(userId));
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <h2 className="text-lg font-semibold">ログイン</h2>
      <div className="flex flex-col gap-2">
        <Label htmlFor="login-user">ユーザー</Label>
        <select
          id="login-user"
          value={userId}
          onChange={(event) => setUserId(event.target.value)}
          className="h-10 w-full rounded-xl border border-input bg-background px-3 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring md:text-sm"
        >
          <option value="" disabled>
            選択してください
          </option>
          {users.map((user) => (
            <option key={user.id} value={user.id}>
              {user.email ? `${user.name}（${user.email}）` : user.name}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-3">
        <Button
          type="submit"
          disabled={!userId}
          className={primaryButtonClassName}
        >
          ログイン
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-10 w-full rounded-xl"
          onClick={onShowRegister}
        >
          新規登録
        </Button>
      </div>
    </form>
  );
}

function RegisterForm({
  onRegister,
  onShowLogin,
}: {
  onRegister: AuthScreenProps["onRegister"];
  onShowLogin: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("名前を入力してください。");
      return;
    }
    setError(null);
    setIsSubmitting(true);
    const message = await onRegister(trimmedName, email.trim());
    setIsSubmitting(false);
    setError(message);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <h2 className="text-lg font-semibold">新規登録</h2>
      <div className="flex flex-col gap-2">
        <Label htmlFor="register-name">名前</Label>
        <Input
          id="register-name"
          type="text"
          required
          autoComplete="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="h-10 rounded-xl"
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="register-email">メールアドレス</Label>
        <Input
          id="register-email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="h-10 rounded-xl"
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-3">
        <Button
          type="submit"
          disabled={isSubmitting}
          className={primaryButtonClassName}
        >
          {isSubmitting ? "登録中…" : "新規登録"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={isSubmitting}
          className="h-10 w-full rounded-xl"
          onClick={onShowLogin}
        >
          ログイン画面に戻る
        </Button>
      </div>
    </form>
  );
}
