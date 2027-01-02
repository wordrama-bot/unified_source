"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import LoginForm from "@/app/login/LoginForm";
import { useAuth } from "@/providers/auth-provider";
import { wordramaApiV3 } from "@/redux/api/wordrama";

type Verification = "checking" | "allowed" | "denied" | "error";

function getStatus(error: unknown) {
  return error && typeof error === "object" && "status" in error
    ? error.status
    : undefined;
}

function AdminLoading() {
  return (
    <main className="mx-auto max-w-7xl px-6 py-10">
      <p role="status" className="text-muted-foreground">
        Checking admin access...
      </p>
    </main>
  );
}

function AdminAccessGate({
  children,
  userId,
}: {
  children: ReactNode;
  userId: string;
}) {
  const { logout } = useAuth();
  const [checkAdmin, result] = wordramaApiV3.useLazyGetAdminMeQuery();
  const [verification, setVerification] = useState<Verification>("checking");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    // Force an actual request. An earlier cached admin response is not enough.
    void checkAdmin(undefined, false)
      .unwrap()
      .then(
        (response) => {
          if (!cancelled) {
            setVerification(
              response?.data?.playerId === userId && response?.data?.role
                ? "allowed"
                : "error"
            );
          }
        },
        (error: unknown) => {
          if (!cancelled) {
            setVerification(getStatus(error) === 403 ? "denied" : "error");
          }
        }
      );

    return () => {
      cancelled = true;
    };
  }, [checkAdmin, userId, attempt]);

  if (verification === "checking") return <AdminLoading />;

  // Also fail closed if a subsequent API refresh rejects access.
  const denied =
    verification === "denied" || getStatus(result.error) === 403;
  const verified =
    verification === "allowed" &&
    !result.isError &&
    (!result.data ||
      (result.data?.data?.playerId === userId && result.data?.data?.role));

  if (!denied && verified) return <>{children}</>;

  return (
    <main className="mx-auto max-w-7xl px-6 py-10">
      <h1 className="text-3xl font-bold">Admin Dashboard</h1>
      <p role="alert" className="mt-4 text-red-500">
        {denied
          ? "You don't have access to the admin dashboard."
          : "Unable to verify admin access. Please try again or sign in again."}
      </p>
      <div className="mt-4 flex flex-wrap gap-4">
        {!denied && (
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => {
              setVerification("checking");
              setAttempt((value) => value + 1);
            }}
          >
            Try again
          </button>
        )}
        <button
          type="button"
          className="font-semibold underline"
          onClick={() => void logout()}
        >
          Sign out
        </button>
      </div>
    </main>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const userId: string | null = user?.id ?? null;
  const previousUserId = useRef(userId);
  const requiresFreshPage = Boolean(userId && previousUserId.current !== userId);

  useEffect(() => {
    if (requiresFreshPage) {
      // A new sign-in gets a fresh Redux store, including all admin API caches.
      window.location.reload();
    } else {
      previousUserId.current = userId;
    }
  }, [requiresFreshPage, userId]);

  if (loading || requiresFreshPage) return <AdminLoading />;
  if (!userId) return <LoginForm admin />;

  // Remount the verification gate whenever the authenticated identity changes.
  return (
    <AdminAccessGate key={userId} userId={userId}>
      {children}
    </AdminAccessGate>
  );
}
