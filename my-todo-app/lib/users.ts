import { useStoredString } from "@/lib/local-store";
import { createClient } from "@/lib/supabase/client";
import { useLiveQuery } from "@/lib/use-live-query";

export type User = {
  id: number;
  name: string;
  email: string | null;
};

const TABLES = ["users"] as const;
const UNIQUE_VIOLATION = "23505";

function loadUsers() {
  return createClient()
    .from("users")
    .select("id, name, email")
    .order("id")
    .overrideTypes<User[], { merge: false }>();
}

/**
 * ユーザー一覧はDB、ログイン状態はこのブラウザの localStorage に保持する。
 * パスワードによる本人確認はないため、アクセス制限としては使えない。
 */
export function useSession() {
  const {
    data: users,
    loadError,
    reload,
    mutate,
  } = useLiveQuery<User[]>(loadUsers, TABLES);
  const [currentUserId, setCurrentUserId] = useStoredString(
    "todo-app:current-user-id",
  );

  const login = (id: number) => setCurrentUserId(String(id));

  /** 登録してそのままログインする。失敗したら画面に表示するメッセージを返す */
  async function register(name: string, email: string): Promise<string | null> {
    let newId: number | undefined;
    const error = await mutate(async () => {
      const result = await createClient()
        .from("users")
        .insert({ name, email: email.toLowerCase() })
        .select("id")
        .single<{ id: number }>();
      newId = result.data?.id;
      return result;
    });

    if (error?.code === UNIQUE_VIOLATION) {
      return "このメールアドレスはすでに登録されています。";
    }
    if (error || newId === undefined) {
      return "登録できませんでした。通信状況を確認して、もう一度お試しください。";
    }
    login(newId);
    return null;
  }

  return {
    users,
    loadError,
    reload,
    isLoading: currentUserId === undefined || (!users && !loadError),
    currentUser: users?.find((user) => String(user.id) === currentUserId),
    login,
    logout: () => setCurrentUserId(null),
    register,
  };
}
