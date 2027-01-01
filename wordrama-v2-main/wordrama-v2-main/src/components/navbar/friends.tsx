import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/providers/auth-provider";
import { useGetMyFriendRequestsQuery, useGetMyFriendsQuery } from "@/redux/api/friends";

export function FriendsNav() {
  const { isLoading, data: friendRequests, isError: frrIsError } = useGetMyFriendRequestsQuery('received');
  const { isLoading: sentFriendRequestsLoading, data: sentFriendRequests, isError: frsIsError } = useGetMyFriendRequestsQuery('sent');
  const { isLoading: friendsIsLoading, data: friends, isError } = useGetMyFriendsQuery();
  const { role } = useAuth();
  const path = usePathname();
  const pendingReceivedCount = (friendRequests?.data ?? [])
    .filter((request: { status?: string }) =>
      request.status?.toLowerCase() === "pending"
    ).length;

  const pendingSentCount = (sentFriendRequests?.data ?? [])
    .filter((request: { status?: string }) =>
      request.status?.toLowerCase() === "pending"
    ).length;


  if (isLoading || friendsIsLoading) return <div>Loading...</div>;
  return (
    <nav
      className="grid gap-4 text-sm text-text dark:text-darkText text-muted-foreground" x-chunk="dashboard-04-chunk-0"
    >
      <Link
        href="/friends"
        className={path === '/friends' ? 'text-primary font-semibold' : ''}
      >
        Friends { !isError && friends?.count && friends.count > 0 && `(${friends.count})` }
      </Link>
      <Link
        href="/friends/add"
        className={path === '/friends/add' ? 'text-primary font-semibold' : ''}
      >
        Add Friend
      </Link>
      <Link
        href="/friends/requests"
        className={path === '/friends/requests' ? 'text-primary font-semibold' : ''}
      >
        <span className="inline-flex items-center gap-2">
          Friend Requests
          {pendingReceivedCount > 0 && (
            <span
              aria-label={`${pendingReceivedCount} pending friend requests`}
              className="inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold leading-none"
              style={{ backgroundColor: "#dc2626", color: "#ffffff" }}
            >
              {pendingReceivedCount > 9 ? "9+" : pendingReceivedCount}
            </span>
          )}
        </span>
      </Link>
      <Link
        href="/friends/sent-requests"
        className={path === '/friends/sent-requests' ? 'text-primary font-semibold' : ''}
      >
        Sent Requests { !frsIsError && pendingSentCount > 0 && `(${pendingSentCount})` }
      </Link>
    </nav>
  );
}
