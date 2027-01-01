"use client";

import { useEffect, useState } from "react";
import { useToast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { FriendsNav } from "@/components/navbar/friends";
import { useGetMyAccountQuery } from "@/redux/api/wordrama";
import {
  useGetMyFriendsQuery,
  useGetMyFriendRequestsQuery,
  useInviteFriendMutation,
  useSearchFriendPlayersQuery,
} from "@/redux/api/friends";

type SearchPlayer = {
  id: string;
  displayName: string;
  profileImage?: string | null;
};

type FriendRequest = {
  id: string;
  sendingPlayer?: string;
  receivingPlayer?: string;
  status?: string;
};

const isPending = (status?: string) =>
  status?.toLowerCase() === "pending";

export default function AddFriendPage() {
  const { toast } = useToast();

  const [searchText, setSearchText] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedPlayer, setSelectedPlayer] =
    useState<SearchPlayer | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchText.trim());
    }, 300);

    return () => clearTimeout(timer);
  }, [searchText]);

  const { data: me } = useGetMyAccountQuery();
  const { data: friends } = useGetMyFriendsQuery();
  const { data: sentRequests } =
    useGetMyFriendRequestsQuery("sent");
  const { data: receivedRequests } =
    useGetMyFriendRequestsQuery("received");

  const {
    data: searchResponse,
    isFetching,
    isError: searchError,
  } = useSearchFriendPlayersQuery(debouncedSearch, {
    skip:
      debouncedSearch.length < 3 ||
      selectedPlayer !== null,
  });

  const [inviteFriend, { isLoading: isSending }] =
    useInviteFriendMutation();

  const friendIds = new Set<string>(
    (friends?.data ?? [])
      .map((friend: any) => friend.players?.id)
      .filter(Boolean)
  );

  const sentPending = new Set<string>(
    ((sentRequests?.data ?? []) as FriendRequest[])
      .filter((request) => isPending(request.status))
      .map((request) => request.receivingPlayer)
      .filter((id): id is string => Boolean(id))
  );

  const receivedPending = new Set<string>(
    ((receivedRequests?.data ?? []) as FriendRequest[])
      .filter((request) => isPending(request.status))
      .map((request) => request.sendingPlayer)
      .filter((id): id is string => Boolean(id))
  );

  const getPlayerStatus = (playerId: string) => {
    if (playerId === me?.data?.id) return "Your account";
    if (friendIds.has(playerId)) return "Already friends";
    if (sentPending.has(playerId)) return "Request sent";
    if (receivedPending.has(playerId))
      return "Respond to incoming request";
    return null;
  };

  const searchIsCurrent =
    searchText.trim() === debouncedSearch;

  const results: SearchPlayer[] =
    searchIsCurrent && !selectedPlayer
      ? searchResponse?.data ?? []
      : [];

  function handleSearchChange(value: string) {
    setSearchText(value);
    setSelectedPlayer(null);
  }

  async function sendFriendRequest() {
    if (!selectedPlayer || isSending) return;

    const status = getPlayerStatus(selectedPlayer.id);

    if (status) {
      toast({
        title: "Unable to send request",
        description: status,
      });
      return;
    }

    try {
      await inviteFriend(selectedPlayer.id).unwrap();

      toast({
        title: "Success",
        description: "Friend request sent",
      });

      setSelectedPlayer(null);
      setSearchText("");
      setDebouncedSearch("");
    } catch {
      toast({
        title: "Whoops",
        description:
          "Unable to send the friend request. Please try again.",
      });
    }
  }

  const selectedStatus = selectedPlayer
    ? getPlayerStatus(selectedPlayer.id)
    : null;

  return (
    <div className="flex min-h-screen w-full flex-col">
      <main className="flex min-h-[calc(100vh_-_theme(spacing.16))] flex-1 flex-col gap-4 bg-muted/40 p-4 md:gap-8 md:p-10">
        <div className="mx-auto grid w-full max-w-6xl gap-2">
          <h1 className="text-3xl text-text dark:text-darkText font-semibold">
            Add Friend
          </h1>
        </div>

        <div className="mx-auto grid w-full max-w-6xl items-start gap-6 md:grid-cols-[180px_1fr] lg:grid-cols-[250px_1fr]">
          <FriendsNav />

          <Card className="bg-bg dark:bg-darkBg border-border dark:darkBorder shadow-light dark:shadow-dark rounded-base border-2">
            <CardHeader>
              <CardTitle>Invite your friends</CardTitle>
              <CardDescription>
                Search for a player by display name.
              </CardDescription>
            </CardHeader>

            <CardContent>
              <div className="space-y-3">
                <Input
                  placeholder="Search display names"
                  aria-label="Search players by display name"
                  autoComplete="off"
                  value={searchText}
                  onChange={(event) =>
                    handleSearchChange(event.target.value)
                  }
                />

                {selectedPlayer ? (
                  <div className="flex items-center gap-3 rounded-base border border-border dark:border-darkBorder p-3">
                    <Avatar>
                      <AvatarImage
                        src={selectedPlayer.profileImage ?? undefined}
                      />
                      <AvatarFallback>
                        {selectedPlayer.displayName
                          .slice(0, 2)
                          .toUpperCase()}
                      </AvatarFallback>
                    </Avatar>

                    <div className="min-w-0 flex-1">
                      <div className="font-semibold break-words">
                        {selectedPlayer.displayName}
                      </div>
                      <div className="text-sm">
                        {selectedStatus ?? "Ready to invite"}
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setSelectedPlayer(null);
                        setSearchText("");
                        setDebouncedSearch("");
                      }}
                    >
                      Change
                    </Button>
                  </div>
                ) : (
                  <>
                    {searchText.trim().length > 0 &&
                      searchText.trim().length < 3 && (
                        <p className="text-sm">
                          Enter at least 3 characters.
                        </p>
                      )}

                    {searchText.trim().length >= 3 && (
                      <div
                        className="space-y-1"
                        aria-live="polite"
                      >
                        {(!searchIsCurrent || isFetching) && (
                          <p className="text-sm">
                            Searching players...
                          </p>
                        )}

                        {searchIsCurrent &&
                          !isFetching &&
                          searchError && (
                            <p className="text-sm">
                              Unable to search players.
                            </p>
                          )}

                        {searchIsCurrent &&
                          !isFetching &&
                          !searchError &&
                          results.length === 0 && (
                            <p className="text-sm">
                              No matching players found.
                            </p>
                          )}

                        {searchIsCurrent &&
                          !isFetching &&
                          results.map((player) => {
                            const status = getPlayerStatus(
                              player.id
                            );

                            return (
                              <button
                                key={player.id}
                                type="button"
                                disabled={Boolean(status)}
                                onClick={() => {
                                  setSelectedPlayer(player);
                                  setSearchText(
                                    player.displayName
                                  );
                                }}
                                className="flex w-full items-center gap-3 rounded-base border border-border dark:border-darkBorder p-3 text-left hover:underline disabled:opacity-60 disabled:cursor-not-allowed"
                              >
                                <Avatar>
                                  <AvatarImage
                                    src={
                                      player.profileImage ??
                                      undefined
                                    }
                                  />
                                  <AvatarFallback>
                                    {player.displayName
                                      .slice(0, 2)
                                      .toUpperCase()}
                                  </AvatarFallback>
                                </Avatar>

                                <span className="min-w-0 flex-1 break-words">
                                  {player.displayName}
                                </span>

                                {status && (
                                  <span className="text-xs">
                                    {status}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                      </div>
                    )}
                  </>
                )}
              </div>
            </CardContent>

            <CardFooter className="border-t px-6 py-4">
              <Button
                type="button"
                disabled={
                  !selectedPlayer ||
                  Boolean(selectedStatus) ||
                  isSending
                }
                onClick={sendFriendRequest}
              >
                {isSending ? "Sending..." : "Send"}
              </Button>
            </CardFooter>
          </Card>
        </div>
      </main>
    </div>
  );
}