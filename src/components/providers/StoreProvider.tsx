"use client";

import { useEffect, useState } from "react";
import { Provider } from "react-redux";
import { makeStore, type AppStore } from "@/store/store";
import { setAuthUser } from "@/store/globeSlice";
import {
  createSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import type { AuthUserSummary } from "@/types/geoorbit";

interface StoreProviderProps {
  children: React.ReactNode;
  initialUser?: AuthUserSummary | null;
}

export function StoreProvider({
  children,
  initialUser = null,
}: StoreProviderProps) {
  const [store] = useState<AppStore>(() => {
    const created = makeStore();
    created.dispatch(setAuthUser(initialUser));
    return created;
  });

  useEffect(() => {
    store.dispatch(setAuthUser(initialUser));
  }, [initialUser, store]);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      return;
    }

    const supabase = createSupabaseBrowserClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session?.user) {
        if (event === "SIGNED_OUT") {
          store.dispatch(setAuthUser(null));
        }
        return;
      }

      const u = session.user;
      store.dispatch(
        setAuthUser({
          id: u.id,
          email: u.email ?? "",
          username:
            (u.user_metadata?.username as string | undefined) ||
            (u.user_metadata?.user_name as string | undefined) ||
            (u.user_metadata?.full_name as string | undefined) ||
            u.email?.split("@")[0] ||
            "Explorer",
          avatarUrl: (u.user_metadata?.avatar_url as string | undefined) ?? null,
        })
      );
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [store]);

  return <Provider store={store}>{children}</Provider>;
}
