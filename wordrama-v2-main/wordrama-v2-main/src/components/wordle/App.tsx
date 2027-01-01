import './App.css'
import '@/config/themeControls.css'

//import { getAppInsights } from '@/utils/appInsights';
import useSound from 'use-sound';
import { default as GraphemeSplitter } from 'grapheme-splitter'
import { useCallback, useEffect, useRef, useState } from 'react'
import Div100vh from 'react-div-100vh'
import { useDispatch } from 'react-redux';
import { isMobile, isTablet } from 'react-device-detect';
import { wordleWordPackConfig } from '../../lib/config';
import Link from 'next/link';
import { AlertContainer } from './components/alerts/AlertContainer'
import { Grid } from './components/grid/Grid'
import { Keyboard } from './components/keyboard/Keyboard'
import { getAppearanceTheme } from '@/config/themes';
import { getThemePresentation, getThemeControlPresentation } from '@/config/themePresentation';
import { appearanceThemes } from '@/config/themes';
import { KEYBOARD_STYLES, KEYBOARD_STYLE_IDS } from '@/config/keyboardStyles';
import { InfoModal } from './components/modals/InfoModal'
import GameplayHelpMenu from "./components/GameplayHelpMenu";
import Loader, { Loading } from '../../sections/loading';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../ui/tooltip"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '../ui/drawer'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogTrigger,
} from "../ui/alert-dialog"
import { Button } from "../ui/button"
import { Input } from "../ui/input"
import { Label } from "../ui/label"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DISCOURAGE_INAPP_BROWSERS,
  MAX_CHALLENGES,
  REVEAL_TIME_MS,
  WELCOME_INFO_MODAL_MS,
} from './constants/settings'
import {
  CORRECT_WORD_MESSAGE,
  DISCOURAGE_INAPP_BROWSER_TEXT,
  HARD_MODE_ALERT_MESSAGE,
  NOT_ENOUGH_LETTERS_MESSAGE,
  WIN_MESSAGES,
  WORD_NOT_FOUND_MESSAGE,
} from './constants/strings'
import { useAlert } from './context/AlertContext'
import {
  useGetLast30WordlesQuery,
  useLazyGetCompletedWordleInstanceQuery,
  useGetWordleWoTDQuery,
  useGetWordleWordPackQuery,
  useGetWordleSavedStateQuery,
  useUpdateWordleSavedStateMutation,
  useGetUiSavedStateQuery,
  useUpdateUiSavedStateMutation,
  useGetWordleStreakQuery,
  useGetMyWordPacksQuery,
  useGetMyAllTimeWordleStatsByGameModeQuery,
  useGetMyAccountQuery,
  useGetMyEntitlementsQuery,
  useUpdateSettingsMutation,
  useSubmitWordleResultMutation,
} from '../../redux/api/wordrama';

import { checkWordleBoardCompletion } from '../../lib/wordleBoardCompletion';
import {
  getPendingWordleResults,
  getWordleCompletions,
  queueWordleResult,
  removeWordleResult,
  getWordleLocalCheckpoint,
  saveWordleLocalCheckpoint,
  acknowledgeWordleLocalCheckpoint,
  type PendingWordleResult,
} from '@/lib/wordleResultOutbox';

import {
  findFirstUnusedReveal,
  getRandomWord,
  isWinningWord,
  isWordInWordList,
  localeAwareUpperCase,
  unicodeLength,
} from './lib/words'
import { getWordleState } from '../../redux/wordle/helpers';
import { getWordleGameUiState } from '@/redux/ui/helpers';
import {
  setGameMode,
  setGameState,
  setWordLength,
  setWordPack,
  setInitialState,
  resetCustomGame
} from '../../redux/wordle/actions';
import {
  setWordleGameUiState,
  setInitialState as setUiState,
} from '../../redux/ui/actions';
import { GameState } from '../../redux/wordle/types';
import { InitialState as UiState } from '../../redux/ui/types'
import { GamepadIcon, InfoIcon, SettingsIcon, HistoryIcon } from 'lucide-react'
import { wordleDefaultState } from '../../redux/wordle/defaultStates';
import { Switch } from '../ui/switch';
import { Separator } from '../ui/separator';
import { ChartBarIcon } from '@heroicons/react/outline'
import { useTheme } from 'next-themes'
import { useAuth } from '@/providers/auth-provider';
import { showChristmas } from '@/lib/config';
import { WinCelebration } from './components/celebrations/WinCelebration';
import { GameThemeLogo } from './components/GameThemeLogo';

const CLIENT_BUILD =
  process.env.NEXT_PUBLIC_WORDRAMA_BUILD ?? 'local';

const VERSION_CHECK_INTERVAL_MS =
  24 * 60 * 60 * 1000;

const VERSION_CHECK_POLL_MS =
  60 * 60 * 1000;

function guessesArePrefix(
  prefix: string[],
  complete: string[],
) {
  return (
    prefix.length <= complete.length &&
    prefix.every(
      (guess, index) => guess === complete[index],
    )
  );
}

function reconcileSavedStateWithPendingResults(
  savedState: any,
  pendingResults: PendingWordleResult[],
  advanceThroughCompletions = true,
) {
  if (!savedState || pendingResults.length === 0) {
    return savedState;
  }

  const activeMode = savedState.gameMode;
  const activeWordPack = savedState.wordPack;

  const activeGame =
    activeMode === 'CUSTOM'
      ? savedState.custom
      : savedState.modes?.[activeMode]?.[activeWordPack];

  if (!activeGame?.solution) {
    return savedState;
  }

  const activeGuesses = activeGame.guesses || [];

  // Find the first queued completion that proves the
  // server's currently-active game was completed locally.
  const anchorIndex = pendingResults.findIndex(
    (result) => {
      if (
        result.type !== activeMode ||
        result.wordPack !== activeWordPack
      ) {
        return false;
      }

      // Both sides have game-instance IDs: require identity.
      // Two different games may have the same solution.
      // If either record has an instance ID, require both IDs
      // to exist and match. Never fall back to word matching
      // across identified and unidentified games.
      if (
        activeGame.gameInstanceId ||
        result.gameInstanceId
      ) {
        return (
          Boolean(activeGame.gameInstanceId) &&
          activeGame.gameInstanceId === result.gameInstanceId
        );
      }

      // Backward compatibility for older saved games and
      // offline results created before instance IDs existed.
      return (
        result.solution === activeGame.solution &&
        guessesArePrefix(
          activeGuesses,
          result.guesses,
        )
      );
    },
  );

  if (anchorIndex < 0) {
    return savedState;
  }

  // Once we establish continuity with the stale server game,
  // advance through later locally-completed games from the
  // same mode/word pack.
  let latestResult = pendingResults[anchorIndex];

  for (
    let index = anchorIndex + 1;
    advanceThroughCompletions && index < pendingResults.length;
    index += 1
  ) {
    const candidate = pendingResults[index];

    if (
      candidate.type !== activeMode ||
      candidate.wordPack !== activeWordPack
    ) {
      break;
    }

    latestResult = candidate;
  }

  const isGameWon =
    latestResult.guesses.includes(latestResult.solution);

  const reconciledGame = {
    ...activeGame,
    ...(latestResult.gameInstanceId
      ? { gameInstanceId: latestResult.gameInstanceId }
      : {}),
    solution: latestResult.solution,
    guesses: latestResult.guesses,
    isGameInProgress: false,
    isGameWon,
    isGameLost:
      !isGameWon &&
      latestResult.guesses.length >= MAX_CHALLENGES,
    resultSave: false,
  };

  console.info(
    '[wordle] reconciled stale saved state from result outbox',
    {
      previousSolution: activeGame.solution,
      restoredSolution: latestResult.solution,
      restoredResultId: latestResult.resultId,
    },
  );

  if (activeMode === 'CUSTOM') {
    return {
      ...savedState,
      custom: {
        ...savedState.custom,
        ...reconciledGame,
      },
    };
  }

  return {
    ...savedState,
    modes: {
      ...savedState.modes,
      [activeMode]: {
        ...savedState.modes?.[activeMode],
        [activeWordPack]: reconciledGame,
      },
    },
  };
}

// Inactive packs can contain stale boards too. Reconcile every saved slot
// without changing the player's selected mode or word pack.
function reconcileAllWordleBoards(
  savedState: any,
  results: PendingWordleResult[],
  advanceThroughCompletions = true,
) {
  let reconciled = savedState;
  const slots = Object.entries(savedState.modes ?? {}).flatMap(([mode, packs]) =>
    Object.keys(packs as object).map(pack => ({ gameMode: mode, wordPack: pack })),
  );
  if (savedState.gameMode === 'CUSTOM') {
    slots.push({ gameMode: 'CUSTOM', wordPack: savedState.wordPack });
  }
  for (const slot of slots) {
    const candidate = { ...reconciled, ...slot };
    const restored = reconcileSavedStateWithPendingResults(
      candidate, results, advanceThroughCompletions,
    );
    if (restored !== candidate) {
      reconciled = {
        ...restored,
        gameMode: savedState.gameMode,
        wordPack: savedState.wordPack,
      };
    }
  }
  return reconciled;
}

function isWordleStateRevisionConflict(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'status' in error &&
    error.status === 409
  );
}

function getWordleConflictRevision(
  error: unknown,
): number | null {
  if (!isWordleStateRevisionConflict(error)) {
    return null;
  }

  const responseData = (error as {
    data?: {
      data?: {
        currentRevision?: unknown;
      };
    };
  }).data;

  const revision = responseData?.data?.currentRevision;

  return (
    typeof revision === 'number' &&
    Number.isSafeInteger(revision) &&
    revision >= 0
  )
    ? revision
    : null;
}

function getWordleConflictGameState(
  error: unknown,
): any | null {
  if (!isWordleStateRevisionConflict(error)) {
    return null;
  }

  const responseData = (error as {
    data?: {
      data?: {
        currentGameState?: unknown;
      };
    };
  }).data;

  const gameState = responseData?.data?.currentGameState;

  return (
    gameState &&
    typeof gameState === 'object' &&
    !Array.isArray(gameState)
  )
    ? gameState
    : null;
}

function compareWordleGameProgress(
  localGame: any,
  serverGame: any,
): 'local-ahead' | 'server-ahead' | 'same' | 'different' {
  if (
    !localGame?.gameInstanceId ||
    !serverGame?.gameInstanceId ||
    localGame.gameInstanceId !== serverGame.gameInstanceId ||
    localGame.solution !== serverGame.solution
  ) {
    return 'different';
  }

  const localGuesses = localGame.guesses ?? [];
  const serverGuesses = serverGame.guesses ?? [];

  const localCompleted =
    localGame.isGameWon === true ||
    localGame.isGameLost === true;

  const serverCompleted =
    serverGame.isGameWon === true ||
    serverGame.isGameLost === true;

  // A completed game must not be treated as behind
  // an unfinished version of the same game.
  if (
    localCompleted !== serverCompleted
  ) {
    if (
      localCompleted &&
      guessesArePrefix(serverGuesses, localGuesses)
    ) {
      return 'local-ahead';
    }

    if (
      serverCompleted &&
      guessesArePrefix(localGuesses, serverGuesses)
    ) {
      return 'server-ahead';
    }

    return 'different';
  }

  if (
    localGuesses.length === serverGuesses.length &&
    localGuesses.every(
      (guess: string, index: number) =>
        guess === serverGuesses[index],
    )
  ) {
    return 'same';
  }

  if (guessesArePrefix(serverGuesses, localGuesses)) {
    return 'local-ahead';
  }

  if (guessesArePrefix(localGuesses, serverGuesses)) {
    return 'server-ahead';
  }

  return 'different';
}

/** Only the active board may differ; every other saved mode/pack must
 * match the server. This makes a single optimistic retry safe for a
 * same-instance, prefix-extending checkpoint.
 */
function canMergeWordleActiveBoard(localState: any, serverState: any): boolean {
  if (!localState || !serverState) return false;
  if (localState.gameMode !== serverState.gameMode ||
      localState.wordPack !== serverState.wordPack) return false;
  const mode = localState.gameMode;
  const pack = localState.wordPack;
  const localGame = mode === 'CUSTOM'
    ? localState.custom : localState.modes?.[mode]?.[pack];
  const serverGame = mode === 'CUSTOM'
    ? serverState.custom : serverState.modes?.[mode]?.[pack];
  if (serverGame?.isGameWon || serverGame?.isGameLost) return false;
  if (compareWordleGameProgress(localGame, serverGame) !== 'local-ahead') return false;
  const withoutActiveBoard = (state: any) => {
    const copy = JSON.parse(JSON.stringify(state));
    if (mode === 'CUSTOM') delete copy.custom;
    else if (copy.modes?.[mode]) delete copy.modes[mode][pack];
    return copy;
  };
  return JSON.stringify(withoutActiveBoard(localState)) ===
    JSON.stringify(withoutActiveBoard(serverState));
}

function mergeCompletedWordleSession(local: any, remote: any) {
  const mode = local.gameMode;
  const pack = local.wordPack;
  const before = local.modes[mode][pack];
  const after = remote.modes[mode][pack];
  // A checkpoint may lag behind its result. Do not reopen the same finished
  // instance merely because the checkpoint still contains fewer guesses.
  const active = before.gameInstanceId && before.gameInstanceId === after.gameInstanceId
    ? before : after;
  return { ...remote, gameMode: mode, wordPack: pack, wordLength: local.wordLength,
    modes: { ...remote.modes, [mode]: { ...remote.modes[mode], [pack]: active } } };
}

function App(){
  const { user } = useAuth();
  //const appInsights = getAppInsights();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const {
    showError: showErrorAlert,
    showSuccess: showSuccessAlert,
    clearAlert,
  } = useAlert();
  // Redux State
  const dispatch = useDispatch();
  const gameState = getWordleState();
  const liveGameStateRef = useRef(gameState);
  liveGameStateRef.current = gameState;
  const gameUiState = getWordleGameUiState();

  const appearanceTheme = getAppearanceTheme(
    gameUiState?.appearanceThemeId
  );

  const {
    gameSurfaceThemeClasses, gamePanelTextColor, dropdownTextThemeClasses,
    gamePanelBackgroundColor, gamePageBackgroundColor, gameSurfaceBorderColor,
  } = getThemePresentation(appearanceTheme);
  const themeControls = getThemeControlPresentation(appearanceTheme);
  const isNamedAppearance = appearanceTheme.meta.id !== 'theme.default';
  const themeSheetTitleClasses = appearanceTheme.modal.title === 'text-text dark:text-darkText' && isNamedAppearance
    ? appearanceTheme.app.text
    : appearanceTheme.modal.title;
  const gameActionButtonThemeClasses = appearanceTheme.app.actionButton
  const pageBackgroundThemeClasses =
    appearanceTheme.app.background
  const pageTextThemeClasses =
    appearanceTheme.app.text

  const streamerMode = gameUiState.streamerModeEnabled ?? false;
  const gameSoundEnabled = gameUiState.gameSoundEnabled ?? true;
  const {
    data: myAccount,
    isLoading: isLoadingMyAccount,
    refetch: refetchProfile,
  } = useGetMyAccountQuery();
  const { data: myEntitlements } = useGetMyEntitlementsQuery(undefined, { refetchOnMountOrArgChange: true });

  const activeEntitlements = myEntitlements?.data || [];

  function hasActiveEntitlement(entitlementKey: string) {
    return activeEntitlements.some((entitlement: any) => {
      if (entitlement.entitlement_key !== entitlementKey) return false;
      if (entitlement.status !== 'ACTIVE') return false;
      if (entitlement.revoked_at) return false;

      if (
        entitlement.expires_at &&
        new Date(entitlement.expires_at) <= new Date()
      ) {
        return false;
      }

      return true;
    });
  }

  function canUseAppearanceTheme(theme: any) {
    if (theme.meta.availability === 'free') return true;
    if (!theme.meta.entitlementKey) return false;

    return hasActiveEntitlement(theme.meta.entitlementKey);
  }

  function SettingsToggleLabel({
    htmlFor,
    label,
    tooltip,
  }: {
    htmlFor: string;
    label: React.ReactNode;
    tooltip: string;
  }) {
    return (
      <div className="flex items-center gap-2">
        <Label htmlFor={htmlFor} className="leading-tight">
          {label}
        </Label>

        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="inline-flex"
              aria-label="Setting help"
            >
              <InfoIcon className="h-4 w-4 text-muted-foreground transition-colors hover:text-foreground" />
            </button>
          </PopoverTrigger>

          <PopoverContent className="w-64 text-sm">
            {tooltip}
          </PopoverContent>
        </Popover>
      </div>
    );
  }

  const [updateSettings] = useUpdateSettingsMutation();
  const { gameMode, wordLength, wordPack, custom } = gameState;
  const isCustom = gameMode === 'CUSTOM' && custom.solution.length > 0;
  const currentGame = isCustom ? gameState.custom : gameState.modes[gameState.gameMode][gameState.wordPack];

  const solution = isCustom ? gameState.custom.solution : gameState.modes[gameState.gameMode][gameState.wordPack].solution;
  const isBoardLengthValid = !!solution && (isCustom ||
    solution.length === wordleWordPackConfig.solutionLengthByName[wordPack]);
  const guesses = isCustom ? gameState.custom.guesses : gameState.modes[gameState.gameMode][gameState.wordPack].guesses;
  const isGameWon = isCustom ? gameState.custom.isGameWon : gameState.modes[gameState.gameMode][gameState.wordPack].isGameWon;
  const isGameLost = isCustom ? gameState.custom.isGameLost : gameState.modes[gameState.gameMode][gameState.wordPack].isGameLost;
  const isGameInProgress = isCustom ? gameState.custom.isGameInProgress : gameState.modes[gameState.gameMode][gameState.wordPack].isGameInProgress;

  const {
    data: last30Games,
    isLoading: isLoadingLast30Games,
    isError: isErrorLast30Games,
    refetch: refetchLast30,
  } = useGetLast30WordlesQuery(
    {
      gameMode,
      wordPack,
    },
    {
      skip: gameMode === 'CUSTOM',
    },
  );
  const { data: allTimeStats, isLoading: isLoadingAllTimeStats, refetch: refetchStats } = useGetMyAllTimeWordleStatsByGameModeQuery(gameState.gameMode);
  const wordPackAllTimeStatsMap: { [key: string]: string } = {
    FOUR_LETTER: 'fourLetter',
    FIVE_LETTER: 'fiveLetter',
    FIVE_LETTER_CRAZY: 'fiveLetterCrazy',
    SIX_LETTER: 'sixLetter',
    SEVEN_LETTER: 'sevenLetter',
    EIGHT_LETTER: 'eightLetter',
    NINE_LETTER: 'nineLetter',
    TEN_LETTER: 'tenLetter',
    ELEVEN_LETTER: 'elevenLetter',
    ELEVEN_LETTER_EXTENDED: 'elevenLetterExtended',
    TWELVE_LETTER: 'twelveLetter',
    THIRTEEN_LETTER: 'thirteenLetter',
    FOURTEEN_LETTER: 'fourteenLetter',
    FIFTEEN_LETTER: 'fifteenLetter',
    SIXTEEN_LETTER: 'sixteenLetter',
    SEVENTEEN_LETTER: 'seventeenLetter',
    EIGHTEEN_LETTER: 'eighteenLetter',
    NINETEEN_LETTER: 'nineteenLetter',
    TWENTY_LETTER: 'twentyLetter',
    TWENTYONE_LETTER: 'twentyoneLetter',
    TWENTYTWO_LETTER: 'twentytwoLetter',
    TWENTYTHREE_LETTER: 'twentythreeLetter',
  }

  const statsData = allTimeStats?.data ?? {};
  const selectedWordPackStatsKey = wordPackAllTimeStatsMap[wordPack];

  const gamesWon =
    selectedWordPackStatsKey
      ? statsData[`${selectedWordPackStatsKey}GamesWon`] ?? 0
      : statsData.gamesWon ?? 0;

  const gamesLost =
    selectedWordPackStatsKey
      ? statsData[`${selectedWordPackStatsKey}GamesLost`] ?? 0
      : statsData.gamesLost ?? 0;

  const gamesPlayed = gamesWon + gamesLost;

  const { data: myWordPacks, isLoading: isLoadingWordPacks } = useGetMyWordPacksQuery(undefined, { refetchOnMountOrArgChange: true });
  const availableWordPacks = Object.keys(wordleDefaultState)?.filter((wordPack) => myWordPacks?.data.includes(wordPack));

  const [isUiHydrated, setIsUiHydrated] = useState(false);

  // API
  const {
    data: savedState,
    isLoading: isLoadingSavedState,
    isError: isErrorSavedState,
    refetch: refetchSavedState,
  } = useGetWordleSavedStateQuery();
  const { data: uiSavedState, isLoading: isLoadingUiSavedState } = useGetUiSavedStateQuery();
  useEffect(() => {
    if (isUiHydrated) return;
    if (isLoadingUiSavedState) return;
    if (isLoadingMyAccount) return;

    const wordleUi = uiSavedState?.data?.wordleGame;

    const accountAppearanceThemeId =
      myAccount?.data?.playerSettings?.appearanceThemeId;

    const accountKeyboardStyleId =
      myAccount?.data?.playerSettings?.keyboardStyleId;

    if (wordleUi) {
      dispatch(setWordleGameUiState({
        ...gameUiState,
        ...wordleUi,
        ...(accountAppearanceThemeId
          ? { appearanceThemeId: accountAppearanceThemeId }
          : {}),
        ...(accountKeyboardStyleId
          ? { keyboardStyleId: accountKeyboardStyleId }
          : {}),
      }));
    }

    setIsUiHydrated(true);
  }, [
    isUiHydrated,
    isLoadingUiSavedState,
    isLoadingMyAccount,
    uiSavedState,
    myAccount,
    dispatch,
  ]);

  // RTK Query data can belong to the previous argument while a new pack loads.
  // Only currentData is safe for creating or validating the selected pack board.
  const { currentData: wordleWordPack, isLoading: isLoadingWordPack, refetch: refetchWordPack  } = useGetWordleWordPackQuery(gameState.wordPack);
  const { currentData: wordOfTheDay, isLoading: isLoadingWoTD } = useGetWordleWoTDQuery(wordPack);
  const { data: streakData, isLoading: isLoadingStreakData, isError: isErrorStreakData, refetch: refetchStreak } = useGetWordleStreakQuery({ gameMode, wordPack });
  const { currentStreak, bestStreak } =
    (isErrorStreakData ? {
      currentStreak: 0,
      bestStreak: 0
    } : streakData?.data) || {
      currentStreak: 0,
      bestStreak: 0
    };

  const [updateRemoteState] = useUpdateWordleSavedStateMutation();
  const [updateRemoteUiState] = useUpdateUiSavedStateMutation();
  const [submitWordleResult] = useSubmitWordleResultMutation();
  const resultSyncInProgressRef = useRef(false);
  const resultSyncQueueRef =
    useRef<Promise<number>>(Promise.resolve(0));
  const resultSyncRetryTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);
  const resultSyncRetryDelayRef = useRef(5_000);
  const resultFinalizationInProgressRef = useRef(false);
  const pendingReconciledStateRef = useRef<any | null>(null);
  const shouldPersistGameStateRef = useRef(false);
  const localCheckpointRevisionRef = useRef(0);
  const pendingCheckpointRevisionRef = useRef(0);
  const serverStateRevisionRef = useRef(0);
  const gameStateSaveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const [isGameStateHydrated, setIsGameStateHydrated] = useState(false);
  const [getCompletedInstance] = useLazyGetCompletedWordleInstanceQuery();
  const activeBoardRef = useRef({ playerId: user?.id, gameMode, wordPack, board: currentGame as GameState });
  activeBoardRef.current = { playerId: user?.id, gameMode, wordPack, board: currentGame as GameState };
  const boardCheckEpochRef = useRef(0);
  const lastBoardCheckRef = useRef<{ key: string; at: number } | null>(null);
  const pendingBoardCheckRef = useRef<{ key: string; promise: Promise<'ready' | 'completed' | 'retry'> } | null>(null);
  const guessSubmissionInProgressRef = useRef(false);
  // Only populated for an opted-in Infinite replay. Never persisted or shared.
  const pendingLastSolveRef = useRef<{
    gameInstanceId: string;
    playerId?: string;
    wordPack: string;
    guess: string;
  } | null>(null);
  const lastSolveSubmissionInProgressRef = useRef(false);

  // Refresh statistics alone cannot retire a stale board. Verify the exact
  // instance before resuming it; scoped reducer updates reject late responses.
  const verifyActiveWordleBoard = useCallback(async (): Promise<'ready' | 'completed' | 'retry'> => {
    const active = activeBoardRef.current;
    const board = active.board;
    if (!active.playerId || !board.gameInstanceId || !board.solution ||
        board.isGameWon || board.isGameLost) return 'ready';
    const epoch = boardCheckEpochRef.current;
    const key = `${active.playerId}:${active.gameMode}:${active.wordPack}:${board.gameInstanceId}:${epoch}`;
    const last = lastBoardCheckRef.current;
    if (last?.key === key && Date.now() - last.at < 30_000) return 'ready';
    if (pendingBoardCheckRef.current?.key === key) return pendingBoardCheckRef.current.promise;

    const check = (async (): Promise<'ready' | 'completed' | 'retry'> => {
      try {
        const completed = await checkWordleBoardCompletion(
          board, active.gameMode, active.wordPack,
          () => getWordleCompletions(active.playerId!),
          async (id) => {
            if (!navigator.onLine) return null; // Keep offline play available.
            const request = getCompletedInstance(id, false);
            const timeout = window.setTimeout(() => request.abort(), 6_000);
            try {
              const response = await request.unwrap();
              if (!response || !('data' in response)) throw new Error('Missing completion response');
              return response.data;
            } finally { window.clearTimeout(timeout); }
          },
        );
        const latest = activeBoardRef.current;
        if (latest.playerId !== active.playerId || latest.gameMode !== active.gameMode ||
            latest.wordPack !== active.wordPack || latest.board.gameInstanceId !== board.gameInstanceId ||
            boardCheckEpochRef.current !== epoch) return 'retry';
        if (completed) {
          dispatch(setGameState({
            ...board,
            guesses: completed.guesses,
            isGameWon: completed.guesses.includes(completed.solution),
            isGameLost: !completed.guesses.includes(completed.solution),
            isGameInProgress: false,
            resultSave: false,
          }, { gameMode: active.gameMode, wordPack: active.wordPack,
            gameInstanceId: board.gameInstanceId, solution: board.solution }));
          setCurrentGuess('');
          return 'completed';
        }
        // An offline check must not suppress the first check after reconnect.
        if (navigator.onLine) lastBoardCheckRef.current = { key, at: Date.now() };
        return 'ready';
      } catch (error) {
        console.warn('[wordle] background verification failed; keeping local gameplay available', error);
        return 'retry';
      }
    })();
    pendingBoardCheckRef.current = { key, promise: check };
    try { return await check; }
    finally {
      if (pendingBoardCheckRef.current?.promise === check) pendingBoardCheckRef.current = null;
    }
  }, [dispatch, getCompletedInstance]);

  useEffect(() => {
    if (!isGameStateHydrated) return;
    void verifyActiveWordleBoard();
    const resume = () => {
      if (document.visibilityState !== 'visible') return;
      boardCheckEpochRef.current += 1;
      void verifyActiveWordleBoard();
    };
    window.addEventListener('focus', resume);
    window.addEventListener('pageshow', resume);
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      window.removeEventListener('focus', resume);
      window.removeEventListener('pageshow', resume);
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [isGameStateHydrated, user?.id, gameMode, wordPack, (currentGame as GameState).gameInstanceId, verifyActiveWordleBoard]);

  const [playWinSound] = useSound(
    appearanceTheme.audio?.win?.src ?? '/sounds/win.mp3',
    { volume: appearanceTheme.audio?.win?.volume ?? 0.05 },
  );
  const [playLoseSound] = useSound(
    appearanceTheme.audio?.lose?.src ?? '/sounds/lost.mp3',
    { volume: appearanceTheme.audio?.lose?.volume ?? 0.05 },
  );

const activeSolution = isCustom
    ? gameState.custom.solution
    : gameState.modes[gameState.gameMode][gameState.wordPack].solution;

  const isLongWord = activeSolution.length >= 10;

  // Local State
  const [gameLoading, setGameLoading] = useState(true);
  const [pendingLockedTheme, setPendingLockedTheme] = useState<string | null>(null);
  const [requestedLockedTheme, setRequestedLockedTheme] = useState<string | null>(null);
  const [requestedLockedWordPack, setRequestedLockedWordPack] = useState<string | null>(null);
  const [pendingLockedWordPack, setPendingLockedWordPack] = useState<string | null>(null);
  const [isUpdatingRemoteState, setUpdatingRemoteState] = useState(false);
  const [currentRowClass, setCurrentRowClass] = useState('');
  const [isInfoModalOpen, setIsInfoModalOpen] = useState(false)
  const [isStatsModalOpen, setIsStatsModalOpen] = useState(false)
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false)
  const [openSettingsSelect, setOpenSettingsSelect] = useState<string | null>(null)
  const [isRevealing, setIsRevealing] = useState(false);
  const pendingResultSoundRef = useRef<{
    outcome: 'win' | 'lose';
    playerId: typeof activeBoardRef.current.playerId;
    gameMode: typeof gameMode;
    wordPack: typeof wordPack;
    solution: string;
    instanceId: GameState['gameInstanceId'];
  } | null>(null);
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishReveal = useCallback(() => {
    if (revealTimerRef.current !== null) {
      clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    setIsRevealing(false);
  }, []);

  // A previous board's timer must never finish a newer board's reveal.
  useEffect(() => {
    pendingResultSoundRef.current = null;
    finishReveal();
    return () => {
      if (revealTimerRef.current !== null) {
        clearTimeout(revealTimerRef.current);
        revealTimerRef.current = null;
      }
    };
  }, [gameMode, wordPack, solution, (currentGame as GameState).gameInstanceId, finishReveal]);
  // The last tile starts after (length - 1) stagger intervals and
  // has a 350ms CSS animation. Start counting after the row is committed.
  useEffect(() => {
    if (!isRevealing) return;
    const timer = setTimeout(() => {
      revealTimerRef.current = null;
      setIsRevealing(false);
    }, (solution.length - 1) * REVEAL_TIME_MS + 350 + 32);
    revealTimerRef.current = timer;
    return () => {
      clearTimeout(timer);
      if (revealTimerRef.current === timer) revealTimerRef.current = null;
    };
  }, [isRevealing, guesses.length, solution]);
  const [showConfetti, setShowConfetti] = useState(false);
  const [currentGuess, setCurrentGuessState] = useState('');
  const currentGuessRef = useRef('');
  // Input events can arrive before React commits the preceding letter.
  // Keep the input buffer synchronous; render state only paints that buffer.
  const setCurrentGuess = useCallback((guess: string) => {
    currentGuessRef.current = guess;
    setCurrentGuessState(guess);
  }, []);
  const [isRefreshRequired, setIsRefreshRequired] =
    useState(false);
  const checkForStaleBuild = useCallback(async () => {
    if (typeof window === 'undefined') return;

    // Don't run version enforcement during local development.
    if (CLIENT_BUILD === 'local') return;

    const storageKey =
      `wordrama:last-version-check:${CLIENT_BUILD}`;

    try {
      const lastCheck = Number(
        window.localStorage.getItem(storageKey) ?? 0,
      );

      if (
        Number.isFinite(lastCheck) &&
        Date.now() - lastCheck < VERSION_CHECK_INTERVAL_MS
      ) {
        return;
      }

      const response = await fetch(
        `/api/version?t=${Date.now()}`,
        {
          cache: 'no-store',
        },
      );

      if (!response.ok) return;

      const data = (await response.json()) as {
        build?: string;
      };

      window.localStorage.setItem(
        storageKey,
        String(Date.now()),
      );

      if (
        data.build &&
        data.build !== 'unknown' &&
        data.build !== CLIENT_BUILD
      ) {
        setIsRefreshRequired(true);
      }
    } catch (error) {
      console.warn(
        '[wordrama] unable to check client version',
        error,
      );
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (CLIENT_BUILD === 'local') return;

    const checkVersion = () => {
      void checkForStaleBuild();
    };

    checkVersion();

    const intervalId = window.setInterval(
      checkVersion,
      VERSION_CHECK_POLL_MS,
    );

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkVersion();
      }
    };

    document.addEventListener(
      'visibilitychange',
      handleVisibilityChange,
    );

    return () => {
      window.clearInterval(intervalId);

      document.removeEventListener(
        'visibilitychange',
        handleVisibilityChange,
      );
    };
  }, [checkForStaleBuild]);

  useEffect(() => {
    if (!isGameWon && !isGameLost) {
      resultFinalizationInProgressRef.current = false;
    }
  }, [solution, isGameWon, isGameLost]);

  const checkpointRecoveryInProgressRef = useRef(false);
  const recoverPendingWordleCheckpoint = useCallback(async () => {
    if (!user?.id || !isGameStateHydrated) return;
    if (checkpointRecoveryInProgressRef.current) return;
    checkpointRecoveryInProgressRef.current = true;
    try {
      const reconciledState =
        pendingReconciledStateRef.current;

      if (reconciledState) {
        // Queue recovery behind existing checkpoints and prevent
        // later checkpoints from overtaking this request.
        const recoverySave = gameStateSaveQueueRef.current.then(
          async () => {
            // Skip recovery data superseded by newer progress.
            if (
              pendingReconciledStateRef.current !== reconciledState
            ) {
              return;
            }

            const {
              isLoading,
              ...remoteState
            } = reconciledState;

            try {
              const response = await updateRemoteState({
                gameState: remoteState,
                expectedRevision: serverStateRevisionRef.current,
              }).unwrap();

              const confirmedRevision =
                response?.metadata?.stateRevision;

              if (
                !Number.isSafeInteger(confirmedRevision) ||
                confirmedRevision <= serverStateRevisionRef.current
              ) {
                throw new Error(
                  'Wordle recovery save omitted a valid server revision',
                );
              }

              serverStateRevisionRef.current = confirmedRevision;

              // Hydrated unsynchronized checkpoint: acknowledge its own
              // durable revision after the server confirms this state.
              if (pendingCheckpointRevisionRef.current > 0) {
                try {
                  await acknowledgeWordleLocalCheckpoint(
                    user.id,
                    pendingCheckpointRevisionRef.current,
                  );
                } catch (ackError) {
                  console.warn('[wordle] unable to acknowledge recovered checkpoint', ackError);
                }
              }

              if (
                pendingReconciledStateRef.current === reconciledState
              ) {
                pendingReconciledStateRef.current = null;
                pendingCheckpointRevisionRef.current = 0;
              }
            } catch (error) {
              if (isWordleStateRevisionConflict(error)) {
                console.warn(
                  '[wordle] recovery checkpoint conflict; retaining unsynchronized state',
                  {
                    currentServerRevision:
                      getWordleConflictRevision(error),
                  },
                );
              }

              console.warn(
                '[wordle] unable to save reconciled game state; continuing result sync',
                error,
              );
            }
          },
        );

        gameStateSaveQueueRef.current = recoverySave;

        await recoverySave;
      }
    } finally {
      checkpointRecoveryInProgressRef.current = false;
    }
  }, [isGameStateHydrated, updateRemoteState, user?.id]);

  const runPendingWordleResultSync = useCallback(async () => {
    if (!user?.id) return 0;
    if (resultSyncInProgressRef.current) return 0;

    resultSyncInProgressRef.current = true;

    let syncedCount = 0;

    try {
      const pendingResults =
        await getPendingWordleResults(user.id);

      for (const pendingResult of pendingResults) {
        const resultPayload = {
          resultId: pendingResult.resultId,
          allowDeferredRewards: true,
          ...(pendingResult.gameInstanceId
            ? { gameInstanceId: pendingResult.gameInstanceId }
            : {}),
          clientCompletedAt: pendingResult.clientCompletedAt,
          ...(pendingResult.clientBuild
            ? { clientBuild: pendingResult.clientBuild }
            : {}),
          solution: pendingResult.solution,
          guesses: pendingResult.guesses,
          gameWasHardMode: pendingResult.gameWasHardMode,
          type: pendingResult.type,
          wordPack: pendingResult.wordPack,
          ...(pendingResult.shareCode
            ? { shareCode: pendingResult.shareCode }
            : {}),
        };

        try {
          const submission = submitWordleResult(resultPayload);

          const timeoutId = window.setTimeout(() => {
            console.warn(
              '[wordle] result sync request timed out; aborting attempt',
              {
                resultId: pendingResult.resultId,
              },
            );

            submission.abort();
          }, 20_000);

          let response;

          try {
            response = await submission.unwrap();
          } finally {
            window.clearTimeout(timeoutId);
          }

          if (
            response?.data?.resultId !== pendingResult.resultId
          ) {
            console.warn(
              '[wordle] result sync acknowledgement mismatch',
              {
                expectedResultId: pendingResult.resultId,
                acknowledgedResultId: response?.data?.resultId,
              },
            );

            // Never discard the durable local copy unless the
            // server explicitly acknowledges this exact result UUID.
            break;
          }

          // A confirmed duplicate instance is a terminal rejection, not a
          // newly recorded result. Keep the completion journal for recovery.
          if (response?.data?.duplicateInstance) {
            console.warn('[wordle] replay of an already-recorded game rejected', {
              resultId: pendingResult.resultId,
              existingResultId: response.data.existingResultId,
            });
          }
          if (response?.data?.rewardsPending === true) {
            if (response.data.effectsCompleted !== true) {
              throw new Error('Reward retry did not confirm committed game effects');
            }
            // Keep the durable reward retry, but do not block later streaks.
            syncedCount += 1;
            continue;
          }
          await removeWordleResult(pendingResult.resultId);
          syncedCount += 1;
        } catch (error) {
          console.warn(
            '[wordle] pending result sync paused',
            {
              resultId: pendingResult.resultId,
              error,
            },
          );

          // Keep this result and all later results queued.
          // We preserve submission order and retry later.
          break;
        }
      }
    } catch (error) {
      console.error(
        '[wordle] unable to process pending result outbox',
        error,
      );
    } finally {
      resultSyncInProgressRef.current = false;
    }

    return syncedCount;
  }, [submitWordleResult, user?.id]);

  const syncPendingWordleResults = useCallback(() => {
    // Completion journal entries survive result acknowledgement, so board
    // recovery can run independently even before hydration finishes.
    void recoverPendingWordleCheckpoint().catch((error) => {
      console.warn('[wordle] checkpoint recovery paused', error);
    });
    const queuedSync = resultSyncQueueRef.current.then(
      () => runPendingWordleResultSync(),
      () => runPendingWordleResultSync(),
    );

    resultSyncQueueRef.current = queuedSync;

    return queuedSync;
  }, [recoverPendingWordleCheckpoint, runPendingWordleResultSync]);

  const clearPendingWordleResultRetry = useCallback(() => {
    if (resultSyncRetryTimerRef.current !== null) {
      window.clearTimeout(resultSyncRetryTimerRef.current);
      resultSyncRetryTimerRef.current = null;
    }

    resultSyncRetryDelayRef.current = 5_000;
  }, []);

  const schedulePendingWordleResultRetry = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (!user?.id) return;
    if (resultSyncRetryTimerRef.current !== null) return;

    const scheduleRetry = (delayMs: number) => {
      if (resultSyncRetryTimerRef.current !== null) return;

      resultSyncRetryTimerRef.current = window.setTimeout(
        async () => {
          resultSyncRetryTimerRef.current = null;

          if (!navigator.onLine) {
            const nextDelay = Math.min(delayMs * 2, 60_000);
            resultSyncRetryDelayRef.current = nextDelay;
            scheduleRetry(nextDelay);
            return;
          }

          try {
            await syncPendingWordleResults();

            const remainingResults =
              await getPendingWordleResults(user.id);

            if (remainingResults.length === 0) {
              resultSyncRetryDelayRef.current = 5_000;
              return;
            }
          } catch (error) {
            console.warn(
              '[wordle] unable to inspect result outbox during retry',
              error,
            );
          }

          const nextDelay = Math.min(delayMs * 2, 60_000);
          resultSyncRetryDelayRef.current = nextDelay;
          scheduleRetry(nextDelay);
        },
        delayMs,
      );
    };

    scheduleRetry(resultSyncRetryDelayRef.current);
  }, [syncPendingWordleResults, user?.id]);

  const syncPendingWordleResultsAndRefresh =
    useCallback(async (forceRefresh = false) => {
      const syncedCount =
        await syncPendingWordleResults();

      if (user?.id) {
        try {
          const remainingResults =
            await getPendingWordleResults(user.id);

          if (remainingResults.length > 0) {
            schedulePendingWordleResultRetry();
          } else {
            clearPendingWordleResultRetry();
          }
        } catch (error) {
          console.warn(
            '[wordle] unable to inspect pending results after sync',
            error,
          );
        }
      }

      // A successful result submission already invalidates and refreshes
      // the mounted Wordle result-dependent queries.
      if (syncedCount > 0 && !forceRefresh) return;

      if (!forceRefresh) return;

      refetchStats();

      if (gameMode !== 'CUSTOM') {
        refetchLast30();
      }

      refetchStreak();
      refetchProfile();
    }, [
      gameMode,
      user?.id,
      syncPendingWordleResults,
      schedulePendingWordleResultRetry,
      clearPendingWordleResultRetry,
      refetchStats,
      refetchLast30,
      refetchStreak,
      refetchProfile,
    ]);

  useEffect(() => {
    return () => {
      if (resultSyncRetryTimerRef.current !== null) {
        window.clearTimeout(resultSyncRetryTimerRef.current);
        resultSyncRetryTimerRef.current = null;
      }
    };
  }, []);

  // Once the local board is finished, catch up the whole acknowledged
  // session before creating another board. Never rebase unsent progress.
  const refreshCompletedWordleSession = useCallback(async () => {
    if (!user?.id || !isGameStateHydrated || !navigator.onLine) return null;
    const settledQueue = gameStateSaveQueueRef.current;
    await settledQueue;
    if (shouldPersistGameStateRef.current || pendingReconciledStateRef.current) return null;
    const snapshot = liveGameStateRef.current;
    const mode = snapshot.gameMode;
    const pack = snapshot.wordPack;
    const board = mode === 'CUSTOM' ? snapshot.custom : snapshot.modes?.[mode]?.[pack];
    if (mode === 'CUSTOM' || !(board?.isGameWon || board?.isGameLost)) return null;
    try {
      const local = await getWordleLocalCheckpoint(user.id);
      if (local?.pendingRemoteSync) return null;
      const request = refetchSavedState();
      const timer = window.setTimeout(() => request.abort(), 6_000);
      let response;
      try { response = await request.unwrap(); }
      finally { window.clearTimeout(timer); }
      if (activeBoardRef.current.playerId !== user.id || gameStateSaveQueueRef.current !== settledQueue ||
          liveGameStateRef.current !== snapshot || shouldPersistGameStateRef.current ||
          pendingReconciledStateRef.current) return null;
      const revision = response?.metadata?.stateRevision;
      const remote = response?.data;
      if (!Number.isSafeInteger(revision) || revision < serverStateRevisionRef.current ||
          !remote?.modes?.[mode]?.[pack]) return null;
      let merged = mergeCompletedWordleSession(snapshot, remote);
      merged = reconcileAllWordleBoards(merged, await getWordleCompletions(user.id), false);
      if (activeBoardRef.current.playerId !== user.id || gameStateSaveQueueRef.current !== settledQueue ||
          liveGameStateRef.current !== snapshot || shouldPersistGameStateRef.current ||
          pendingReconciledStateRef.current) return null;
      serverStateRevisionRef.current = revision;
      dispatch(setInitialState(merged));
      return merged;
    } catch (error) {
      console.warn('[wordle] unable to refresh completed session; keeping local board', error);
      return null;
    }
  }, [user?.id, isGameStateHydrated, refetchSavedState, dispatch]);

  useEffect(() => {
    if (isGameWon || isGameLost) void refreshCompletedWordleSession();
  }, [gameMode, wordPack, (currentGame as GameState).gameInstanceId,
    isGameWon, isGameLost, refreshCompletedWordleSession]);

  useEffect(() => {
    if (!user?.id) return;

    const syncAndRefresh = async (
      forceRefresh = false,
    ) => {
      if (
        typeof navigator !== 'undefined' &&
        !navigator.onLine
      ) {
        return;
      }

      await syncPendingWordleResultsAndRefresh(
        forceRefresh,
      );
      if (forceRefresh) await refreshCompletedWordleSession();
    };

    // Recover anything left over from a previous session.
    void syncAndRefresh();

    const handleOnline = () => {
      void syncAndRefresh(true);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        return;
      }

      if (document.visibilityState !== 'visible') return;

      // Other tabs may complete several games in well under 30 seconds.
      void syncAndRefresh(true);
    };

    const handleFocus = () => { void syncAndRefresh(true); };

    // Retry even when neither connectivity nor visibility changes fire.
    const watchdog = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncAndRefresh();
      }
    }, 30_000);

    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', handleFocus);
    document.addEventListener(
      'visibilitychange',
      handleVisibilityChange,
    );

    return () => {
      window.clearInterval(watchdog);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener(
        'visibilitychange',
        handleVisibilityChange,
      );
    };
  }, [
    user?.id,
    syncPendingWordleResultsAndRefresh,
    refreshCompletedWordleSession,
  ]);

  const isDaily = gameMode === 'DAILY';
  const isInfinite = gameMode === 'INFINITE';

  // Helper Functions
  function clearCurrentRowClass() {
    return setCurrentRowClass('');
  }

  function handleSwapDeleteAndEnter(swapDeleteAndEnter: boolean) {
    //appInsights.trackEvent({ name: 'swapDeleteAndEnter', properties: { swapDeleteAndEnter: swapDeleteAndEnter.toString(), player: user.id } });
    return dispatch(setWordleGameUiState({ swapDeleteAndEnter }))
  }

  function handleConfettiEnabled(confettiEnabled: boolean) {
    //appInsights.trackEvent({ name: 'confettiEnabled', properties: { confettiEnabled: confettiEnabled.toString(), player: user.id } });
    return dispatch(setWordleGameUiState({ confettiEnabled }))
  }

  function handleSpeedRunEnabled(speedRunModeEnabled: boolean) {
    //appInsights.trackEvent({ name: 'speedRunModeEnabled', properties: { speedRunModeEnabled: speedRunModeEnabled.toString(), player: user.id } });
    return dispatch(setWordleGameUiState({ speedRunModeEnabled }))
  }

  function handleColorblindModeEnabled(colorblindMode: boolean) {
    return dispatch(setWordleGameUiState({ colorblindMode }))
  }

  function enterGameMode(gameMode: string) {
    setShowConfetti(false);
    shouldPersistGameStateRef.current = true;
    //appInsights.trackEvent({ name: 'switchedGameMode', properties: { gameMode, player: user.id } });
    return dispatch(setGameMode(gameMode.toUpperCase()))
  }

  function useWordLength(wordLength: number) {
    setShowConfetti(false);
    return dispatch(setWordLength(wordLength));
  }

  function handleWordPackChange(wordPack: string) {
    setShowConfetti(false);
    shouldPersistGameStateRef.current = true;
    //appInsights.trackEvent({ name: 'switchedWordPack', properties: { wordPack, player: user.id } });
    dispatch(setWordPack(wordPack));
    const wordLength = wordleWordPackConfig.solutionLengthByName[wordPack];
    dispatch(setWordLength(wordLength));
    return;
  }

  function updateGameState(
    updatedState: GameState,
    persistRemote = false,
  ) {
    if (persistRemote) {
      shouldPersistGameStateRef.current = true;
    }

    const target = {
      gameMode,
      wordPack,
      gameInstanceId: currentGame.gameInstanceId,
      solution: currentGame.solution,
    };
    dispatch(setGameState(updatedState, target));

    if (updatedState.resultSave) {
      setTimeout(() => {
        if (updatedState.isGameWon || updatedState.isGameLost) {
          dispatch(setGameState({
            ...updatedState,
            resultSave: false
          }, { ...target, gameInstanceId: updatedState.gameInstanceId, solution: updatedState.solution }));
        }
      }, 500)
    }
  }

  function updateUiState(updatedState: UiState) {
    dispatch(setUiState(updatedState));
  
    const {
      appearanceThemeId,
      keyboardStyleId,
      ...uiStateWithoutTheme
    } = updatedState;

    updateRemoteUiState({
      ...(uiSavedState?.data || {}),
      wordleGame: uiStateWithoutTheme,
    });
  }

  function handleShowCurrentStreak(checked: boolean) {
    dispatch(
      setWordleGameUiState({
        showCurrentStreak: checked,
      })
    );

    const {
      appearanceThemeId,
      keyboardStyleId,
      ...persistedWordleUi
    } = gameUiState;

    updateRemoteUiState({
      ...(uiSavedState?.data || {}),
      wordleGame: {
        ...persistedWordleUi,
        showCurrentStreak: checked,
      },
    });
  }

  async function newInfiniteGame(){
    if (isLoadingWordPack) return;
    if (!wordleWordPack?.data?.wordList?.length) return;
    const selected = activeBoardRef.current;
    void syncPendingWordleResultsAndRefresh(true);
    // Catch-up runs after completion and on resume in the background. Never
    // wait for checkpoint/network recovery to start the player's next round.
    const latest = activeBoardRef.current;
    if (latest.playerId !== selected.playerId || latest.gameMode !== selected.gameMode ||
        latest.wordPack !== selected.wordPack) return;
    const nextBoard = latest.board;
    // Background catch-up may already have restored a newer unfinished board.
    if (!(nextBoard.isGameWon || nextBoard.isGameLost)) return;
    finishReveal();
    setShowConfetti(false);
    setIsStatsModalOpen(false);
    setCurrentRowClass('');
    setCurrentGuess('');

    const validWords = wordleWordPack.data.wordList.filter(
      (word: string) => word.length === wordleWordPackConfig.solutionLengthByName[selected.wordPack],
    );
    if (!validWords.length) return;
    const newSolution: string = getRandomWord(validWords);
    const gameInstanceId = crypto.randomUUID();

    if (selected.gameMode === 'INFINITE' && gameUiState.startWithLastSolve === true &&
        nextBoard.solution.length === newSolution.length &&
        isWordInWordList(nextBoard.solution, wordleWordPack.data.validGuesses || [], selected.gameMode)) {
      pendingLastSolveRef.current = {
        gameInstanceId,
        playerId: selected.playerId,
        wordPack: selected.wordPack,
        guess: nextBoard.solution,
      };
    }

    shouldPersistGameStateRef.current = true;
    dispatch(setGameState(
      {
        gameInstanceId,
        solution: newSolution,
        guesses: [],
        isGameWon: false,
        isGameLost: false,
        isGameInProgress: false,
        resultSave: false,
      },
      { gameMode: selected.gameMode, wordPack: selected.wordPack,
        gameInstanceId: nextBoard.gameInstanceId, solution: nextBoard.solution },
    ));
  }

  // Called when a user presses a key on the virtual or physical keyboard
  function onChar(value: string) {
    if (pendingLastSolveRef.current || lastSolveSubmissionInProgressRef.current) return;
    if (gameLoading || !isBoardLengthValid) return;
    const key = localeAwareUpperCase(value)

    if (!/^[A-Z]$/.test(key)) return

    if (
      unicodeLength(`${currentGuessRef.current}${key}`) <= solution.length &&
      guesses.length < MAX_CHALLENGES &&
      !isGameWon
    ) {
      // Preserve the normal flip sequence until the player starts the next row.
      // Grid flips and keyboard colors share this same reveal flag.
      if (revealTimerRef.current !== null) finishReveal();
      setCurrentGuess(`${currentGuessRef.current}${key}`)
    }
  }

  // Called when a user presses backspace on the virtual or physical keyboard
  function onDelete() {
    if (pendingLastSolveRef.current || lastSolveSubmissionInProgressRef.current) return;
    setCurrentGuess(new GraphemeSplitter().splitGraphemes(currentGuessRef.current).slice(0, -1).join(''))
  }

  // Optional blank entry affects only the in-progress row, never submitted guesses.
  function onSpace() {
    if (!gameUiState.allowBlankSpaces) return;
    if (pendingLastSolveRef.current || lastSolveSubmissionInProgressRef.current) return;
    if (gameLoading || !isBoardLengthValid || isGameWon || isGameLost) return;
    if (guesses.length >= MAX_CHALLENGES) return;
    if (unicodeLength(currentGuessRef.current) >= solution.length) return;
    if (revealTimerRef.current !== null) finishReveal();
    setCurrentGuess(`${currentGuessRef.current} `);
  }

  async function queueCompletedWordleGame(
    completedGuesses: string[],
  ) {
    if (!user?.id) {
      throw new Error('Cannot queue Wordle result without a player');
    }

    const resultId = crypto.randomUUID();
    const clientCompletedAt = new Date().toISOString();

    await queueWordleResult({
      resultId,
      ...(currentGame.gameInstanceId
        ? { gameInstanceId: currentGame.gameInstanceId }
        : {}),
      playerId: user.id,
      clientCompletedAt,
      clientBuild:
        process.env.NEXT_PUBLIC_WORDRAMA_BUILD ?? 'local',
      solution,
      guesses: completedGuesses,
      gameWasHardMode: false,
      type: gameMode,
      wordPack,
      ...(isCustom && gameState.custom.joinCode
        ? { shareCode: gameState.custom.joinCode }
        : {}),
    });

    return resultId;
  }

  // Called when a user presses enter on the virtual or physical keyboard
  async function onEnter() {
    if (pendingLastSolveRef.current || lastSolveSubmissionInProgressRef.current) return;
    if (gameLoading || !isBoardLengthValid) return;
    if (guessSubmissionInProgressRef.current) return;
    guessSubmissionInProgressRef.current = true;
    // Ordinary input is local. A slow/offline completion lookup must never
    // hold Enter; confirmed stale boards are retired by background recovery.
    const guess = currentGuessRef.current;
    try {
      return await submitGuess(guess);
    } finally { guessSubmissionInProgressRef.current = false; }
  }

  async function submitGuess(submittedGuess: string) {
    if (gameLoading || !isBoardLengthValid) return;
    if (isGameWon || isGameLost) {
      if (isCustom) return;
      if (isDaily) {
        setCurrentRowClass('');
        setIsStatsModalOpen(true);
        setShowConfetti(false);
        return;
      }

      if (isInfinite) {
        // Immediately dismiss the previous game's notification.
        clearAlert();

        setCurrentRowClass('');
        setIsStatsModalOpen(false);
        setShowConfetti(false);
        setCurrentGuess('');
        return newInfiniteGame();
      }
    }
    // if (isGameWon || isGameLost) {
    //   if (isCustom && isGameWon) return;
    //   if (isDaily) {
    //     setCurrentRowClass('')
    //     //   updateGameState({
    //     //     ...currentGame,
    //     //     guesses: []
    //     //   })
    //     setIsStatsModalOpen(true)
    //     //setShowConfetti(false)
    //   }
    //   return;
    // }
    if (isStatsModalOpen) return;

    if (unicodeLength(submittedGuess) !== solution.length) {
      setCurrentRowClass('jiggle')
      return showErrorAlert(NOT_ENOUGH_LETTERS_MESSAGE, {
        onClose: clearCurrentRowClass,
      })
    }

    // A blank occupies a position but can never be a submitted letter, including in CUSTOM games.
    if (submittedGuess.includes(' ')) {
      setCurrentRowClass('jiggle')
      return showErrorAlert(NOT_ENOUGH_LETTERS_MESSAGE, {
        onClose: clearCurrentRowClass,
      })
    }

    if (!isWordInWordList(submittedGuess, wordleWordPack?.data?.validGuesses || [], gameMode)) {
      setCurrentRowClass('jiggle')
      return showErrorAlert(WORD_NOT_FOUND_MESSAGE, {
        onClose: clearCurrentRowClass,
      })
    }

    // enforce hard mode - all guesses must contain all previously revealed letters
    /*if (isHardMode) {
      const firstMissingReveal = findFirstUnusedReveal(
        solution,
        submittedGuess,
        guesses
      )
      if (firstMissingReveal) {
        setCurrentRowClass('jiggle')
        return showErrorAlert(firstMissingReveal, {
          onClose: clearCurrentRowClass,
        })
      }
    }
    */

    const winningWord = isWinningWord(solution, submittedGuess)
    if (
      unicodeLength(submittedGuess) === solution.length &&
      guesses.length <= MAX_CHALLENGES &&
      (!isGameWon && !isGameLost)
    ) {

      if (winningWord) {
        if (resultFinalizationInProgressRef.current) return;
        resultFinalizationInProgressRef.current = true;

        const completedGuesses = [
          ...guesses,
          submittedGuess,
        ];

        try {
          await queueCompletedWordleGame(completedGuesses);
        } catch (error) {
          console.error(
            '[wordle] failed to persist completed game locally',
            error,
          );

          resultFinalizationInProgressRef.current = false;

          finishReveal();

          return showErrorAlert(
            'Your game could not be saved safely. Please try again.',
          );
        }

        showSuccessAlert(
          WIN_MESSAGES[Math.floor(Math.random() * WIN_MESSAGES.length)],
          {
            persist: false,
            delayMs: REVEAL_TIME_MS * 5 + 1,
            durationMs: 3000,
          },
        );

        if (gameSoundEnabled) {
          pendingResultSoundRef.current = {
            outcome: 'win', playerId: user?.id, gameMode, wordPack, solution,
            instanceId: (currentGame as GameState).gameInstanceId,
          };
        }

        setIsRevealing(true);
        updateGameState(
          {
            ...currentGame,
            guesses: completedGuesses,
            isGameWon: true,
            resultSave: false,
          },
          true,
        );

        setCurrentGuess('');

        void syncPendingWordleResultsAndRefresh();

        return;
      }

      if (guesses.length === MAX_CHALLENGES - 1) {
        if (resultFinalizationInProgressRef.current) return;
        resultFinalizationInProgressRef.current = true;

        const completedGuesses = [
          ...guesses,
          submittedGuess,
        ];

        try {
          await queueCompletedWordleGame(completedGuesses);
        } catch (error) {
          console.error(
            '[wordle] failed to persist completed game locally',
            error,
          );

          resultFinalizationInProgressRef.current = false;

          finishReveal();

          return showErrorAlert(
            'Your game could not be saved safely. Please try again.',
          );
        }

        if (gameSoundEnabled) {
          pendingResultSoundRef.current = {
            outcome: 'lose', playerId: user?.id, gameMode, wordPack, solution,
            instanceId: (currentGame as GameState).gameInstanceId,
          };
        }

        setIsRevealing(true);
        updateGameState(
          {
            ...currentGame,
            guesses: completedGuesses,
            isGameLost: true,
            resultSave: false,
          },
          true,
        );

        setCurrentGuess('');

        showErrorAlert(CORRECT_WORD_MESSAGE(solution), {
          persist: false,
          delayMs: REVEAL_TIME_MS * 5 + 1,
          durationMs: 3000,
        });

        void syncPendingWordleResultsAndRefresh();

        return;
      }

      setIsRevealing(true);
      updateGameState(
        {
          ...currentGame,
          guesses: [
            ...guesses,
            submittedGuess,
          ],
        },
        true,
      );
      setCurrentGuess('');
    }
  }

  // Replay the previous solution only after React has committed the new board.
  // The ordinary submitGuess path owns the flip animation, colors, and outbox.
  useEffect(() => {
    const pending = pendingLastSolveRef.current;
    if (!pending || gameLoading || !isUiHydrated) return;
    if (gameMode !== 'INFINITE' || wordPack !== pending.wordPack ||
        user?.id !== pending.playerId || gameUiState.startWithLastSolve !== true) {
      pendingLastSolveRef.current = null;
      return;
    }
    if (currentGame.gameInstanceId !== pending.gameInstanceId) return;
    pendingLastSolveRef.current = null;
    if (currentGame.isGameWon || currentGame.isGameLost || currentGame.guesses.length !== 0 ||
        currentGame.solution.length !== pending.guess.length) return;

    lastSolveSubmissionInProgressRef.current = true;
    void (async () => {
      try {
        await submitGuess(pending.guess);
      } finally {
        lastSolveSubmissionInProgressRef.current = false;
      }
    })();
  }, [currentGame.gameInstanceId, gameMode, wordPack, gameLoading, isUiHydrated,
      gameUiState.startWithLastSolve, user?.id]);

  // Persist submitted guesses and explicit mode/pack selections.
  // Typing within the active row remains local-only.
  useEffect(() => {
    if (gameLoading) return;
    if (!shouldPersistGameStateRef.current) return;

    shouldPersistGameStateRef.current = false;

    const {
      isLoading,
      ...newRemoteState
    } = gameState;

    const revision = ++localCheckpointRevisionRef.current;

    gameStateSaveQueueRef.current =
      gameStateSaveQueueRef.current.then(async () => {
        if (!user?.id) return;

        try {
          await saveWordleLocalCheckpoint({
            playerId: user.id,
            revision,
            savedAt: new Date().toISOString(),
            gameState: newRemoteState,
            pendingRemoteSync: true,
          });
        } catch (error) {
          console.error(
            '[wordle] failed to save local checkpoint',
            error,
          );
        }

        try {
          const response = await updateRemoteState({
            gameState: newRemoteState,
            expectedRevision: serverStateRevisionRef.current,
          }).unwrap();

          const confirmedRevision =
            response?.metadata?.stateRevision;

          if (
            !Number.isSafeInteger(confirmedRevision) ||
            confirmedRevision <= serverStateRevisionRef.current
          ) {
            throw new Error(
              'Wordle checkpoint response omitted a valid new server revision',
            );
          }

          serverStateRevisionRef.current = confirmedRevision;

          try {
            await acknowledgeWordleLocalCheckpoint(
              user.id,
              revision,
            );
          } catch (error) {
            console.warn(
              '[wordle] unable to acknowledge local checkpoint',
              error,
            );
          }

          // Only clear the exact checkpoint confirmed by the server.
          // Preserve unrelated hydration recovery and newer progress.
          if (
            pendingCheckpointRevisionRef.current === revision &&
            pendingReconciledStateRef.current === newRemoteState
          ) {
            pendingReconciledStateRef.current = null;
            pendingCheckpointRevisionRef.current = 0;
          }
        } catch (error) {
          if (isWordleStateRevisionConflict(error)) {
            const currentServerRevision =
              getWordleConflictRevision(error);

            const currentServerState =
              getWordleConflictGameState(error);

            const activeMode = newRemoteState.gameMode;
            const activeWordPack = newRemoteState.wordPack;

            const localGame =
              activeMode === 'CUSTOM'
                ? newRemoteState.custom
                : newRemoteState.modes?.[activeMode]?.[activeWordPack];

            const serverGame =
              activeMode === 'CUSTOM'
                ? currentServerState?.custom
                : currentServerState?.modes?.[activeMode]?.[activeWordPack];

            const progressComparison =
              compareWordleGameProgress(localGame, serverGame);

            // A matching active game alone does not prove the entire
            // saved-state snapshot is identical. Other modes and word
            // packs may contain unsynchronized progress.
            const entireStateMatches =
              currentServerState !== null &&
              JSON.stringify(currentServerState) ===
                JSON.stringify(newRemoteState);

            if (
              progressComparison === 'same' &&
              entireStateMatches &&
              currentServerRevision !== null
            ) {
              // The server already has this exact game state.
              // The local checkpoint can be acknowledged safely.
              serverStateRevisionRef.current =
                currentServerRevision;

              try {
                await acknowledgeWordleLocalCheckpoint(
                  user.id,
                  revision,
                );
              } catch (acknowledgementError) {
                console.warn(
                  '[wordle] unable to acknowledge matching checkpoint',
                  acknowledgementError,
                );
              }

              if (
                pendingCheckpointRevisionRef.current === revision &&
                pendingReconciledStateRef.current === newRemoteState
              ) {
                pendingReconciledStateRef.current = null;
                pendingCheckpointRevisionRef.current = 0;
              }

              return;
            }

            // Retry once only if the server has the same game instance
            // and the *only* difference is further local guesses. All
            // other modes/packs must match to prevent lost updates.
            if (
              currentServerRevision !== null &&
              canMergeWordleActiveBoard(newRemoteState, currentServerState)
            ) {
              try {
                const retry = await updateRemoteState({
                  gameState: newRemoteState,
                  expectedRevision: currentServerRevision,
                }).unwrap();
                const retryRevision = retry?.metadata?.stateRevision;
                if (!Number.isSafeInteger(retryRevision) ||
                    retryRevision <= currentServerRevision) {
                  throw new Error('Invalid revision in checkpoint retry');
                }
                serverStateRevisionRef.current = retryRevision;
                await acknowledgeWordleLocalCheckpoint(user.id, revision);
                if (pendingCheckpointRevisionRef.current === revision &&
                    pendingReconciledStateRef.current === newRemoteState) {
                  pendingReconciledStateRef.current = null;
                  pendingCheckpointRevisionRef.current = 0;
                }
                return;
              } catch (retryError) {
                console.warn('[wordle] safe checkpoint retry failed; retaining local progress', retryError);
              }
            }

            console.warn(
              '[wordle] server checkpoint conflict; preserving local game progress',
              {
                localRevision: revision,
                expectedServerRevision: serverStateRevisionRef.current,
                currentServerRevision,
                progressComparison,
                localGameInstanceId: localGame?.gameInstanceId,
                serverGameInstanceId: serverGame?.gameInstanceId,
              },
            );
          }

          // Preserve the newest failed checkpoint in memory.
          if (
            revision >= pendingCheckpointRevisionRef.current
          ) {
            pendingReconciledStateRef.current =
              newRemoteState;
            pendingCheckpointRevisionRef.current =
              revision;
          }

          console.error(
            '[wordle] failed to save game-state checkpoint',
            error,
          );
        }
      });
  }, [
    gameState,
    gameLoading,
    updateRemoteState,
    user?.id,
  ]);

  useEffect(() => {
    if (gameLoading) return;
    if (!isUiHydrated) return;

    updateUiState(gameUiState);
  }, [gameUiState, gameLoading, isUiHydrated]);

  // If game is not loaded, load the initial state from the remote state
  useEffect(() => {
    if (gameState.isLoading === false) return;
    if (isLoadingSavedState) return;
    if (isErrorSavedState) return;
    if (!savedState?.data) return;
    if (!user?.id) return;

    let cancelled = false;

    const hydrateGameState = async () => {
      let initialState = savedState?.data;
      let restoredPendingLocalCheckpoint = false;

      const fetchedServerRevision =
        savedState?.metadata?.stateRevision;

      serverStateRevisionRef.current =
        Number.isSafeInteger(fetchedServerRevision) &&
        fetchedServerRevision >= 0
          ? fetchedServerRevision
          : 0;

      try {
        const localCheckpoint =
          await getWordleLocalCheckpoint(user.id);

        if (localCheckpoint) {
          localCheckpointRevisionRef.current =
            localCheckpoint.revision;

          if (
            localCheckpoint.pendingRemoteSync === true &&
            localCheckpoint.gameState
          ) {
            initialState = localCheckpoint.gameState;
            restoredPendingLocalCheckpoint = true;
            pendingReconciledStateRef.current = localCheckpoint.gameState;
            pendingCheckpointRevisionRef.current = localCheckpoint.revision;

            console.info(
              '[wordle] restoring unsynchronized local checkpoint',
              {
                revision: localCheckpoint.revision,
                savedAt: localCheckpoint.savedAt,
              },
            );
          }
        }
      } catch (error) {
        console.warn(
          '[wordle] unable to read local checkpoint',
          error,
        );
      }

      try {
        const pendingResults =
          await getPendingWordleResults(user.id);

        // Journal entries remain after successful result sync.
        // If journal reading fails, preserve the existing
        // pending-result recovery behavior.
        let completedResults: PendingWordleResult[] = [];

        try {
          completedResults = await getWordleCompletions(user.id);
        } catch (error) {
          console.warn(
            '[wordle] unable to read completion journal; using pending results',
            error,
          );
        }

        // Merge by result UUID so a completion that's still
        // pending is not counted twice.
        const recoveryResults = Array.from(
          new Map(
            [...completedResults, ...pendingResults].map(
              (result) => [result.resultId, result],
            ),
          ).values(),
        ).sort((a, b) =>
          a.queuedAt.localeCompare(b.queuedAt),
        );

        const reconciledState = reconcileAllWordleBoards(
          initialState,
          recoveryResults,
          // A pending local checkpoint may hold a newer unsent board.
          // Only its exact completed instance can be marked finished.
          !restoredPendingLocalCheckpoint,
        );

        if (reconciledState !== initialState) {
          pendingReconciledStateRef.current =
            reconciledState;
        }

        initialState = reconciledState;
      } catch (error) {
        console.error(
          '[wordle] failed to reconcile saved state with result outbox',
          error,
        );
      }

      if (cancelled) return;

      // TODO - Fix types
      // @ts-ignore
      dispatch(setInitialState(initialState));

      setIsGameStateHydrated(true);
    };

    void hydrateGameState();

    return () => {
      cancelled = true;
    };
  }, [
    gameState.isLoading,
    isLoadingSavedState,
    isErrorSavedState,
    savedState,
    user?.id,
    dispatch,
  ]);

  // If the game is loaded and gameMode is daily,
  // load the word of the day
  useEffect(() => {
    if (gameLoading) return;
    if (gameMode !== 'DAILY') return;
    if (!wordOfTheDay?.data?.todaysWord) return;
    if (wordOfTheDay.data.todaysWord.length !== wordleWordPackConfig.solutionLengthByName[wordPack]) return;
    if (solution === wordOfTheDay.data.todaysWord) return;

    const newSolution: string = wordOfTheDay.data.todaysWord;

    setShowConfetti(false);
    setIsStatsModalOpen(false);
    setCurrentRowClass('');
    setCurrentGuess('');

    //appInsights.trackEvent({ name: 'newDailyGame', properties: { wordPack, solution: newSolution, player: user.id } });
    updateGameState({
      solution: newSolution,
      guesses: [],
      isGameWon: false,
      isGameLost: false,
      isGameInProgress: false,
      resultSave: false,
    });
  }, [gameLoading, gameMode, wordPack, wordOfTheDay, solution]);

  useEffect(() => {
    if (gameLoading) return;
    if (gameMode !== 'INFINITE') return;
    const expectedLength = wordleWordPackConfig.solutionLengthByName[wordPack];
    // Older clients could save the previous pack's answer under this pack.
    // Mismatched unfinished boards cannot be played with this pack's dictionary.
    // Replace them without submitting a result; completed games stay visible.
    const repairInvalidBoard = !!solution && solution.length !== expectedLength &&
      !isGameWon && !isGameLost;
    if (solution && !repairInvalidBoard) return;
    if (!wordleWordPack?.data?.wordList?.length) return;

    const validWords = wordleWordPack.data.wordList.filter(
      (word: string) => word.length === expectedLength,
    );
    if (!validWords.length) return;
    const newSolution: string = getRandomWord(validWords);

    if (repairInvalidBoard) {
      setShowConfetti(false);
      setIsStatsModalOpen(false);
      setCurrentRowClass('');
      setCurrentGuess('');
    }

    updateGameState({
      gameInstanceId: crypto.randomUUID(),
      solution: newSolution,
      guesses: [],
      isGameWon: false,
      isGameLost: false,
      isGameInProgress: false,
      resultSave: false
    }, repairInvalidBoard);
  }, [gameLoading, gameMode, wordPack, wordleWordPack, solution,
    guesses.length, isGameWon, isGameLost])

  // Check if all dependencies are ready and set the game to ready
  useEffect(() => {
    if (isCustom) return setGameLoading(false);
    if (gameState.isLoading) return setGameLoading(true);
    if (isLoadingWoTD) return setGameLoading(true);
    if (isLoadingWordPack) return setGameLoading(true);
    if (isLoadingSavedState) return setGameLoading(true);
    return setGameLoading(false);
  }, [isLoadingWoTD, isLoadingWordPack, isLoadingSavedState, gameState])

  // If game was won/lost
  // Show end game modal
  // If game was won show modal and confetti
  useEffect(() => {
    setShowConfetti(isGameWon);

    if (isGameWon || isGameLost) {
      if (isCustom || !gameUiState.speedRunModeEnabled) {
        setIsStatsModalOpen(true);
      } else {
        setIsStatsModalOpen(false);
      }
    }
  }, [
    isGameWon,
    isGameLost,
    isCustom,
    gameUiState.speedRunModeEnabled,
  ]);

  // Only locally submitted results may play audio. Wait for the same
  // reveal gate used by WinCelebration, then consume the event once.
  useEffect(() => {
    const pending = pendingResultSoundRef.current;
    if (!pending) return;
    if (pending.playerId !== user?.id || pending.gameMode !== gameMode ||
        pending.wordPack !== wordPack || pending.solution !== solution ||
        pending.instanceId !== (currentGame as GameState).gameInstanceId) {
      pendingResultSoundRef.current = null;
      return;
    }
    if (isRevealing || !(pending.outcome === 'win' ? isGameWon : isGameLost)) return;
    pendingResultSoundRef.current = null;
    if (!gameSoundEnabled) return;
    if (pending.outcome === 'win') playWinSound();
    else playLoseSound();
  }, [isRevealing, isGameWon, isGameLost, gameSoundEnabled, playWinSound,
    playLoseSound, user?.id, gameMode, wordPack, solution,
    (currentGame as GameState).gameInstanceId]);

  const shouldDeferRefresh =
    !isGameWon &&
    !isGameLost &&
    (
      guesses.length > 0 ||
      currentGuess.length > 0 ||
      isRevealing
    );

  if (gameLoading) return <Loader />;
  return (
    <Div100vh
      className={`w-full !h-auto min-h-screen transition-colors ${pageBackgroundThemeClasses} ${pageTextThemeClasses}`}
    >
      <TooltipProvider>
        <WinCelebration
          enabled={gameUiState.confettiEnabled ?? false}
          visible={showConfetti && isGameWon && !isRevealing}
          themeId={gameUiState.appearanceThemeId}
          christmasEnabled={showChristmas}
        />
        <div className="flex min-h-full flex-col">
          {/* Gameplay Help */}
          <GameplayHelpMenu
            buttonClassName={gameActionButtonThemeClasses}
            panelClassName={appearanceTheme.app.panel}
            titleClassName={appearanceTheme.modal.title}
            backgroundColor={gamePageBackgroundColor}
            textColor={gamePanelTextColor}
            isCustom={isCustom}
          />
          {/*  Game Settings  */}
          <Button className={`absolute top-20 right-4 z-10 ${gameActionButtonThemeClasses}`} variant='default' onClick={e => {
            e.preventDefault();
            setIsSettingsModalOpen(!isSettingsModalOpen)
          }}>
            <SettingsIcon className='w-6 h-6' />
          </Button>

          <Sheet
            open={isSettingsModalOpen}
            onOpenChange={(open) => {
              if (!open) {
                setOpenSettingsSelect(null);
              }
              setIsSettingsModalOpen(open);
            }}
          >
            <SheetContent
              className={`${appearanceTheme.app.panel} overflow-y-auto`}
              style={{ backgroundColor: gamePageBackgroundColor }}
              onCloseAutoFocus={(event) => {
                if (requestedLockedTheme) {
                  event.preventDefault();
                  setPendingLockedTheme(requestedLockedTheme);
                  setRequestedLockedTheme(null);
                } else if (requestedLockedWordPack) {
                  event.preventDefault();
                  setPendingLockedWordPack(requestedLockedWordPack);
                  setRequestedLockedWordPack(null);
                }
              }}
            >
              <SheetHeader>
                <SheetTitle className={themeSheetTitleClasses} themedColor={isNamedAppearance}>
                  Game Settings
                </SheetTitle>
                <SheetDescription className={isNamedAppearance ? appearanceTheme.app.text : undefined} themedColor={isNamedAppearance}>
                  Customise your game
                </SheetDescription>
              </SheetHeader>
              <div className="grid gap-4 py-4">
                <div className="space-y-2">
                  {gameMode !== 'CUSTOM' && (
                    <>
                      <Label htmlFor="gameMode">Game Mode</Label>
                      <Select
                        defaultValue={gameMode}
                        onValueChange={(value) => enterGameMode(value)}
                        open={openSettingsSelect === 'gameMode'}
                        onOpenChange={(open) =>
                          setOpenSettingsSelect((current) =>
                            open ? 'gameMode' : current === 'gameMode' ? null : current
                          )
                        }
                      >
                        <SelectTrigger
                          id="gameMode"
                          className={themeControls.controlBorderClasses}
                          style={{ backgroundColor: themeControls.controlBackgroundColor ?? gamePanelBackgroundColor, borderColor: themeControls.controlBorderColor }}
                        >
                          <SelectValue placeholder="Select a game mode" />
                        </SelectTrigger>
                        <SelectContent
                          className={`${dropdownTextThemeClasses} ${themeControls.controlBorderClasses}`}
                          data-wr-themed-options={themeControls.hoverVars['--wr-option-hover'] ? '' : undefined}
                          style={{
                            backgroundColor: themeControls.controlBackgroundColor ?? gamePanelBackgroundColor,
                          borderColor: themeControls.controlBorderColor,
                            color: gamePanelTextColor,
                            ...themeControls.hoverVars,
                          }}
                        >
                          <SelectGroup>
                            <SelectLabel>Game Mode</SelectLabel>
                            <SelectItem key="gm_daily" value="DAILY">
                              Daily
                            </SelectItem>
                            <SelectItem key="gm_infinite" value="INFINITE">
                              Infinite
                            </SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </>
                  )}
                </div>

                <div className="space-y-2">
                  {gameMode !== 'CUSTOM' && (
                    <>
                      <Label htmlFor="wordPack">Word Pack</Label>
                      <Select
                        value={wordPack}
                        onValueChange={(value) => {
                          if (!myWordPacks?.data?.includes(value)) {
                            setRequestedLockedWordPack(
                              wordleWordPackConfig.friendlyNameByName[
                                value as keyof typeof wordleWordPackConfig.friendlyNameByName
                              ] || value
                            );
                            setOpenSettingsSelect(null);
                            setIsSettingsModalOpen(false);
                            return;
                          }

                          handleWordPackChange(value);
                        }}
                        open={openSettingsSelect === 'wordPack'}
                        onOpenChange={(open) =>
                          setOpenSettingsSelect((current) =>
                            open ? 'wordPack' : current === 'wordPack' ? null : current
                          )
                        }
                      >
                        <SelectTrigger
                          id="wordPack"
                          className={themeControls.controlBorderClasses}
                          style={{ backgroundColor: themeControls.controlBackgroundColor ?? gamePanelBackgroundColor, borderColor: themeControls.controlBorderColor }}
                        >
                          <SelectValue placeholder="Select a word pack" />
                        </SelectTrigger>
                        <SelectContent
                          className={`${dropdownTextThemeClasses} ${themeControls.controlBorderClasses}`}
                          data-wr-themed-options={themeControls.hoverVars['--wr-option-hover'] ? '' : undefined}
                          style={{
                            backgroundColor: themeControls.controlBackgroundColor ?? gamePanelBackgroundColor,
                          borderColor: themeControls.controlBorderColor,
                            color: gamePanelTextColor,
                            ...themeControls.hoverVars,
                          }}
                        >
                          <SelectGroup>
                            <SelectLabel>Word Packs</SelectLabel>

                            {!isLoadingWordPacks &&
                              Array.isArray(myWordPacks?.data) &&
                              Object.keys(wordleDefaultState).map((pack) => {
                                const isOwned = myWordPacks.data.includes(pack);

                                return (
                                  <SelectItem
                                    key={pack}
                                    value={pack}
                                    className={!isOwned ? "opacity-50" : ""}
                                  >
                                    {wordleWordPackConfig.friendlyNameByName[
                                      pack as keyof typeof wordleWordPackConfig.friendlyNameByName
                                    ] || pack}
                                    {!isOwned && " 🔒"}
                                  </SelectItem>
                                );
                              })}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                      <div className="mt-2 space-y-2">
                        <p className="text-xs opacity-75">
                          Looking for more? Discover additional
                          word packs in the Wordrama Marketplace.
                        </p>

                        <Link
                          href="/marketplace/word-packs"
                          className="inline-flex items-center gap-2 text-sm font-semibold underline underline-offset-4 hover:opacity-75"
                        >
                          Browse More Word Packs
                        </Link>
                      </div>
                    </>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="appearanceTheme">Theme</Label>

                  <Select
                    value={gameUiState?.appearanceThemeId || 'theme.default'}
                    open={openSettingsSelect === 'theme'}
                    onOpenChange={(open) =>
                      setOpenSettingsSelect((current) =>
                        open ? 'theme' : current === 'theme' ? null : current
                      )
                    }
                    onValueChange={(value) => {
                      const selectedTheme = appearanceThemes.find(
                        (theme) => theme.meta.id === value
                      );

                      if (!selectedTheme) return;

                      if (!canUseAppearanceTheme(selectedTheme)) {
                        setRequestedLockedTheme(selectedTheme.meta.name);
                        setOpenSettingsSelect(null);
                        setIsSettingsModalOpen(false);
                        return;
                      }

                      dispatch(setWordleGameUiState({ appearanceThemeId: value }));

                      updateSettings({
                        appearanceThemeId: value,
                      });
                    }}
                  >
                    <SelectTrigger
                      id="appearanceTheme"
                      className={themeControls.controlBorderClasses}
                      style={{ backgroundColor: themeControls.controlBackgroundColor ?? gamePanelBackgroundColor, borderColor: themeControls.controlBorderColor }}
                    >
                      <SelectValue placeholder="Select a theme" />
                    </SelectTrigger>

                    <SelectContent
                      className={`${dropdownTextThemeClasses} ${themeControls.controlBorderClasses}`}
                          data-wr-themed-options={themeControls.hoverVars['--wr-option-hover'] ? '' : undefined}
                      style={{
                        backgroundColor: themeControls.controlBackgroundColor ?? gamePanelBackgroundColor,
                          borderColor: themeControls.controlBorderColor,
                        color: gamePanelTextColor,

                        ...themeControls.hoverVars,
                      }}
                    >
                      <SelectGroup>
                        <SelectLabel>Themes</SelectLabel>

                        {appearanceThemes.map((theme) => (
                          <SelectItem
                            key={theme.meta.id}
                            value={theme.meta.id}
                          >
                            {theme.meta.name}
                            {theme.meta.availability !== 'free'
                              ? canUseAppearanceTheme(theme)
                                ? ' ✨'
                                : ' 🔒'
                              : ''}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  <div className="mt-2 space-y-2">
                    <p className="text-xs opacity-75">
                      Want a different look? Browse more themes
                      and see how to unlock them.
                    </p>

                    <Link
                      href="/marketplace/themes"
                      className="inline-flex items-center gap-2 text-sm font-semibold underline underline-offset-4 hover:opacity-75"
                    >
                      Explore Premium Themes
                    </Link>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="keyboardStyle">Keyboard Style</Label>

                  <Select
                    value={gameUiState?.keyboardStyleId || KEYBOARD_STYLE_IDS.FLAT}
                    open={openSettingsSelect === 'keyboardStyle'}
                    onOpenChange={(open) =>
                      setOpenSettingsSelect((current) =>
                        open ? 'keyboardStyle' : current === 'keyboardStyle' ? null : current
                      )
                    }
                    onValueChange={(value) => {
                      dispatch(setWordleGameUiState({ keyboardStyleId: value }));

                      updateSettings({
                        keyboardStyleId: value,
                      });
                    }}
                  >
                    <SelectTrigger
                      id="keyboardStyle"
                      className={themeControls.controlBorderClasses}
                      style={{ backgroundColor: themeControls.controlBackgroundColor ?? gamePanelBackgroundColor, borderColor: themeControls.controlBorderColor }}
                    >
                      <SelectValue placeholder="Select a keyboard style" />
                    </SelectTrigger>

                    <SelectContent
                      className={`${dropdownTextThemeClasses} ${themeControls.controlBorderClasses}`}
                          data-wr-themed-options={themeControls.hoverVars['--wr-option-hover'] ? '' : undefined}
                      style={{
                        backgroundColor: themeControls.controlBackgroundColor ?? gamePanelBackgroundColor,
                          borderColor: themeControls.controlBorderColor,
                        color: gamePanelTextColor,

                        ...themeControls.hoverVars,
                      }}
                    >
                      <SelectGroup>
                        <SelectLabel>Keyboard Style</SelectLabel>

                        {Object.values(KEYBOARD_STYLES).map((keyboardStyle) => (
                          <SelectItem
                            key={keyboardStyle.meta.id}
                            value={keyboardStyle.meta.id}
                          >
                            {keyboardStyle.meta.name}
                            {keyboardStyle.meta.availability !== 'free'
                              ? ' ✨'
                              : ''}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>

                <Separator />

                <div className="grid grid-cols-1 gap-y-6 py-2">
                  <div className="flex items-center justify-between gap-4">
                    <SettingsToggleLabel
                      htmlFor="theme"
                      label={<>Dark<br />Mode</>}
                      tooltip="Switch between light and dark appearance"
                    />

                    <Switch
                      data-wr-theme-switch={themeControls.themedSwitch ? "" : undefined}
                      style={themeControls.switchVars as React.CSSProperties}
                      activeTrackClassName={themeControls.themedSwitch ? appearanceTheme.app.actionButton.split(/\s+/).filter((part) => part.startsWith("bg-")).join(" ") : undefined}
                      id="theme"
                      checked={resolvedTheme === 'dark'}
                      onCheckedChange={(checked) => setTheme(checked ? 'dark' : 'light')}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <SettingsToggleLabel
                      htmlFor="colorblindMode"
                      label={<>Colorblind<br />Mode</>}
                      tooltip="Uses an alternative color palette for improved accessibility"
                    />

                    <Switch
                      data-wr-theme-switch={themeControls.themedSwitch ? "" : undefined}
                      style={themeControls.switchVars as React.CSSProperties}
                      activeTrackClassName={themeControls.themedSwitch ? appearanceTheme.app.actionButton.split(/\s+/).filter((part) => part.startsWith("bg-")).join(" ") : undefined}
                      id="colorblindMode"
                      checked={gameUiState.colorblindMode || false}
                      onCheckedChange={(checked) => handleColorblindModeEnabled(checked)}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <SettingsToggleLabel
                      htmlFor="showCurrentStreak"
                      label={<>Show Current<br />Streak</>}
                      tooltip="Display your current solve streak above the game board for the selected mode and word length"
                    />

                    <Switch
                      data-wr-theme-switch={themeControls.themedSwitch ? "" : undefined}
                      style={themeControls.switchVars as React.CSSProperties}
                      activeTrackClassName={themeControls.themedSwitch ? appearanceTheme.app.actionButton.split(/\s+/).filter((part) => part.startsWith("bg-")).join(" ") : undefined}
                      id="showCurrentStreak"
                      checked={gameUiState.showCurrentStreak ?? false}
                      onCheckedChange={handleShowCurrentStreak}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <SettingsToggleLabel
                      htmlFor="streamerModeEnabled"
                      label={<>Streamer<br />Mode</>}
                      tooltip="Centers post-game stats to better fit livestream layouts"
                    />

                    <Switch
                      data-wr-theme-switch={themeControls.themedSwitch ? "" : undefined}
                      style={themeControls.switchVars as React.CSSProperties}
                      activeTrackClassName={themeControls.themedSwitch ? appearanceTheme.app.actionButton.split(/\s+/).filter((part) => part.startsWith("bg-")).join(" ") : undefined}
                      id="streamerModeEnabled"
                      checked={gameUiState.streamerModeEnabled || false}
                      onCheckedChange={(checked) =>
                        dispatch(setWordleGameUiState({ streamerModeEnabled: checked }))
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <SettingsToggleLabel
                      htmlFor="speedRunModeEnabled"
                      label={<>Speed<br />Run</>}
                      tooltip="Skip the post-game statistics screen for faster play"
                    />

                    <Switch
                      data-wr-theme-switch={themeControls.themedSwitch ? "" : undefined}
                      style={themeControls.switchVars as React.CSSProperties}
                      activeTrackClassName={themeControls.themedSwitch ? appearanceTheme.app.actionButton.split(/\s+/).filter((part) => part.startsWith("bg-")).join(" ") : undefined}
                      id="speedRunModeEnabled"
                      checked={gameUiState.speedRunModeEnabled || false}
                      onCheckedChange={(checked) => handleSpeedRunEnabled(checked)}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <SettingsToggleLabel
                      htmlFor="startWithLastSolve"
                      label={<>Start with<br />Last Solve</>}
                      tooltip="In Infinite mode, automatically use the previous answer as your first guess when starting the next game"
                    />

                    <Switch
                      data-wr-theme-switch={themeControls.themedSwitch ? "" : undefined}
                      style={themeControls.switchVars as React.CSSProperties}
                      activeTrackClassName={themeControls.themedSwitch ? appearanceTheme.app.actionButton.split(/\s+/).filter((part) => part.startsWith("bg-")).join(" ") : undefined}
                      id="startWithLastSolve"
                      checked={gameUiState.startWithLastSolve ?? false}
                      onCheckedChange={(checked) =>
                        dispatch(setWordleGameUiState({ startWithLastSolve: checked }))
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <SettingsToggleLabel
                      htmlFor="allowBlankSpaces"
                      label={<>Allow Blank<br />Spaces</>}
                      tooltip="Press Space to skip a cell while drafting. Fill every cell before submitting."
                    />

                    <Switch
                      data-wr-theme-switch={themeControls.themedSwitch ? "" : undefined}
                      style={themeControls.switchVars as React.CSSProperties}
                      activeTrackClassName={themeControls.themedSwitch ? appearanceTheme.app.actionButton.split(/\s+/).filter((part) => part.startsWith("bg-")).join(" ") : undefined}
                      id="allowBlankSpaces"
                      checked={gameUiState.allowBlankSpaces ?? false}
                      onCheckedChange={(checked) =>
                        dispatch(setWordleGameUiState({ allowBlankSpaces: checked }))
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <SettingsToggleLabel
                      htmlFor="swapDeleteAndEnter"
                      label={<>Swap<br />Keys</>}
                      tooltip="Swap the delete and enter keys on the on-screen keyboard"
                    />

                    <Switch
                      data-wr-theme-switch={themeControls.themedSwitch ? "" : undefined}
                      style={themeControls.switchVars as React.CSSProperties}
                      activeTrackClassName={themeControls.themedSwitch ? appearanceTheme.app.actionButton.split(/\s+/).filter((part) => part.startsWith("bg-")).join(" ") : undefined}
                      id="swapDeleteAndEnter"
                      checked={gameUiState.swapDeleteAndEnter || false}
                      onCheckedChange={(checked) => handleSwapDeleteAndEnter(checked)}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <SettingsToggleLabel
                      htmlFor="confettiEnabled"
                      label={<>Show<br />Confetti</>}
                      tooltip="Enable or disable confetti when you win a game"
                    />

                    <Switch
                      data-wr-theme-switch={themeControls.themedSwitch ? "" : undefined}
                      style={themeControls.switchVars as React.CSSProperties}
                      activeTrackClassName={themeControls.themedSwitch ? appearanceTheme.app.actionButton.split(/\s+/).filter((part) => part.startsWith("bg-")).join(" ") : undefined}
                      id="confettiEnabled"
                      checked={gameUiState.confettiEnabled || false}
                      onCheckedChange={(checked) => handleConfettiEnabled(checked)}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <SettingsToggleLabel
                      htmlFor="gameSoundEnabled"
                      label={<>Game<br />Sound</>}
                      tooltip="Enable or disable Wordrama sound effects"
                    />

                    <Switch
                      data-wr-theme-switch={themeControls.themedSwitch ? "" : undefined}
                      style={themeControls.switchVars as React.CSSProperties}
                      activeTrackClassName={themeControls.themedSwitch ? appearanceTheme.app.actionButton.split(/\s+/).filter((part) => part.startsWith("bg-")).join(" ") : undefined}
                      id="gameSoundEnabled"
                      checked={gameUiState.gameSoundEnabled || false}
                      onCheckedChange={(checked) =>
                        dispatch(setWordleGameUiState({ gameSoundEnabled: checked }))
                      }
                    />
                  </div>
                </div>

                <Separator />
              </div>
            </SheetContent>
          </Sheet>

          {/* Locked Theme Marketplace Confirmation */}
          <AlertDialog
            open={pendingLockedTheme !== null}
            onOpenChange={(open) => {
              if (!open) setPendingLockedTheme(null);
            }}
          >
            <AlertDialogContent
              className={[
                "max-w-md",
                appearanceTheme.app.panel,
              ].join(" ")}
              style={{
                backgroundColor: gamePageBackgroundColor,
                borderColor: gameSurfaceBorderColor,
                color: gamePanelTextColor,
              }}
            >
              <AlertDialogHeader>
                <AlertDialogTitle
                  className={appearanceTheme.modal.title}
                >
                  Unlock {pendingLockedTheme}
                </AlertDialogTitle>

                <AlertDialogDescription
                  className={`${appearanceTheme.app.text} opacity-80`}
                >
                  This theme isn&apos;t currently unlocked on your account.
                  Visit the Wordrama Marketplace to unlock this theme or{" "}
                  <Link
                    href="/subscribe"
                    className="font-semibold underline underline-offset-4 hover:opacity-75"
                  >
                    explore subscription options
                  </Link>
                  .
                </AlertDialogDescription>
              </AlertDialogHeader>

              <AlertDialogFooter className="gap-2 sm:gap-2">
                <AlertDialogCancel
                  className={`${gameActionButtonThemeClasses} mt-0`}
                  onClick={() => setPendingLockedTheme(null)}
                >
                  Keep Playing
                </AlertDialogCancel>

                <AlertDialogAction
                  className={gameActionButtonThemeClasses}
                  onClick={() => {
                    setPendingLockedTheme(null);
                    window.location.assign("/marketplace/themes");
                  }}
                >
                  View in Marketplace
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {/* Locked Word Pack Confirmation */}
          <AlertDialog
            open={pendingLockedWordPack !== null}
            onOpenChange={(open) => {
              if (!open) setPendingLockedWordPack(null);
            }}
          >
            <AlertDialogContent
              className={[
                "max-w-md",
                appearanceTheme.app.panel,
              ].join(" ")}
              style={{
                backgroundColor: gamePageBackgroundColor,
                borderColor: gameSurfaceBorderColor,
                color: gamePanelTextColor,
              }}
            >
              <AlertDialogHeader>
                <AlertDialogTitle className={appearanceTheme.modal.title}>
                  Unlock {pendingLockedWordPack}
                </AlertDialogTitle>

                <AlertDialogDescription
                  className={`${appearanceTheme.app.text} opacity-80`}
                >
                  Want to get this word pack? Visit the Wordrama Marketplace
                  to unlock it or{" "}
                  <Link
                    href="/subscribe"
                    className="font-semibold underline underline-offset-4 hover:opacity-75"
                  >
                    explore subscription options
                  </Link>
                  .
                </AlertDialogDescription>
              </AlertDialogHeader>

              <AlertDialogFooter className="gap-2 sm:gap-2">
                <AlertDialogCancel
                  className={`${gameActionButtonThemeClasses} mt-0`}
                  onClick={() => setPendingLockedWordPack(null)}
                >
                  Keep Playing
                </AlertDialogCancel>

                <AlertDialogAction
                  className={gameActionButtonThemeClasses}
                  onClick={() => {
                    setPendingLockedWordPack(null);
                    window.location.assign("/marketplace/word-packs");
                  }}
                >
                  View in Marketplace
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <Sheet>
            <SheetTrigger asChild>
              <Button variant='default' className={`absolute top-20 left-4 z-10 ${gameActionButtonThemeClasses}`}>
                <HistoryIcon className='w-6 h-6'/>
              </Button>
            </SheetTrigger>
            <SheetContent
              side="left"
              className={`${appearanceTheme.app.panel} overflow-y-auto`}
              style={{ backgroundColor: gamePageBackgroundColor }}
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                if (document.activeElement instanceof HTMLElement) {
                  document.activeElement.blur();
                }
              }}
            >
              <SheetHeader>
                <SheetTitle className={themeSheetTitleClasses} themedColor={isNamedAppearance}>
                  Game History
                </SheetTitle>
                <SheetDescription className={isNamedAppearance ? appearanceTheme.app.text : undefined} themedColor={isNamedAppearance}>
                  {
                    !isErrorLast30Games && isLoadingLast30Games && 'Loading...'
                  }
                  {
                    (isErrorLast30Games && !isLoadingLast30Games) && 'No games to show'
                  }
                  {
                    !isErrorLast30Games && last30Games?.count > 0 && `Your last ${last30Games?.count} games`
                  }
                </SheetDescription>
              </SheetHeader>
              <div className="grid gap-4 py-4">
                <div className={`grid ${wordLength < 7 ? 'grid-cols-3' : wordLength > 14 ? 'grid-cols-1' : 'grid-cols-2' } items-center gap-4`}>
                  { !isErrorLast30Games && isLoadingLast30Games  && (
                    <Loading width={50} height={50} />
                  )}
                  { !isErrorLast30Games && !isLoadingLast30Games && last30Games?.count > 0 && last30Games?.data?.map((game, idx) => (
                    <div key={idx} className="col-span-1">
                      <div className="text-md">
                        {idx + 1}:{' '}
                        <a
                          href={`https://www.dictionary.com/browse/${encodeURIComponent(
                            game.solution.toLowerCase()
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline underline-offset-2"
                          aria-label={`Look up ${game.solution} (opens in a new tab)`}
                        >
                          {game.solution}
                        </a>
                      </div>
                      <div className="text-sm text-gray-400">{ game.gameWasWon ? 'Game Won' : 'Game Lost'}</div>
                    </div>
                  ))}
                </div>
              </div>
            </SheetContent>
          </Sheet>

          <div className="mx-auto flex w-full grow flex-col items-center px-1 pt-20 pb-12 sm:px-6 md:max-w-7xl lg:px-8 short:pt-2 short:pb-8">
            <div
              className={`
                flex
                w-full
                self-center
                flex-col
                rounded-2xl
                px-3
                py-4
                transition-colors
                ${
                  isLongWord
                    ? 'max-w-xl md:w-fit md:max-w-none'
                    : 'max-w-xl'
                }
                ${gameSurfaceThemeClasses}
              `}
            >
              <div className="mb-1 flex flex-col items-center justify-center">
                <GameThemeLogo
                  theme={appearanceTheme}
                  className="w-64 sm:w-72 h-auto max-w-full object-contain"
                />

                {gameUiState.showCurrentStreak && !isCustom && (
                  <div
                    className={`mt-0 mb-2 flex items-center justify-center gap-1 whitespace-nowrap text-xs font-semibold leading-none ${appearanceTheme.app.text}`}
                    aria-live="polite"
                  >
                    <span>
                      {wordleWordPackConfig.friendlyNameByName[
                        wordPack as keyof typeof wordleWordPackConfig.friendlyNameByName
                      ] ?? wordPack.replace(/_/g, ' ')}
                      {' - '}
                    </span>
                    <span>
                      Current Streak:{' '}
                      {isLoadingStreakData || isErrorStreakData
                        ? '—'
                        : currentStreak ?? 0}
                    </span>
                  </div>
                )}
              </div>
              <div className="flex flex-col justify-center pb-6 short:pb-2">
                <Grid
                  solution={isCustom ? gameState.custom.solution : gameState.modes[gameState.gameMode][gameState.wordPack].solution}
                  guesses={isCustom ? gameState.custom.guesses : gameState.modes[gameState.gameMode][gameState.wordPack].guesses || []}
                  currentGuess={currentGuess}
                  isRevealing={isRevealing}
                  currentRowClassName={currentRowClass}
                />
                { isCustom && gameState?.custom?.hint && (
                  <div className="pt-2 pb-6 short:pb-2 text-center text-white">
                    Hint: { gameState.custom.hint }
                  </div>
                )}
              </div>
              <Keyboard
                onChar={onChar}
                onDelete={onDelete}
                onEnter={onEnter}
                onSpace={onSpace}
                allowBlankSpaces={gameUiState.allowBlankSpaces ?? false}
                solution={isCustom ? gameState.custom.solution : gameState.modes[gameState.gameMode][gameState.wordPack].solution}
                guesses={isCustom ? gameState.custom.guesses : gameState.modes[gameState.gameMode][gameState.wordPack].guesses || []}
                isRevealing={isRevealing}
                swapEnterAndDelete={gameUiState?.swapDeleteAndEnter || false}
                showPlayAgainKey={
                  isInfinite &&
                  (isGameWon || isGameLost) &&
                  !isRevealing
                }
              />
            </div>
            <div className='flex justify-center items-center pt-10'>
              { !isCustom && (
                <Button
                  onClick={e => {
                    e.preventDefault();
                    setIsStatsModalOpen(!isStatsModalOpen)
                  }}
                  variant="default"
                  className={`absolute top-20 right-24 z-10 ${gameActionButtonThemeClasses}`}
                >
                  <ChartBarIcon className='w-6 h-6' />
                </Button>
              )}
              <Link href="/games/wordrama/custom">
                <Button
                  variant="default"
                  className={`absolute top-20 left-24 z-10 ${gameActionButtonThemeClasses}`}
                >
                  <GamepadIcon className='w-6 h-6' />
                </Button>
              </Link>
            </div>
            {isCustom && (
              <Button
                className={`absolute top-20 right-52 z-10 ${gameActionButtonThemeClasses}`}
                onClick={() => {
                  setIsStatsModalOpen(false);
                  setShowConfetti(false);
                  setCurrentGuess('');
                  setCurrentRowClass('');
                  dispatch(resetCustomGame());
                }}
              >
                Regular Play
              </Button>
            )}
            {isCustom && !isGameWon && !isGameLost && (
              <Button
                className={`absolute top-20 right-24 z-10 ${gameActionButtonThemeClasses}`}
                onClick={() => {
                  if (!isGameWon && !isGameLost) {
                    updateGameState({
                      ...currentGame,
                      guesses: [...guesses],
                      isGameWon: false,
                      isGameLost: true,
                      resultSave: false,
                    });
                  }

                  setIsStatsModalOpen(true);
                }}
              >
                Give Up?
              </Button>
            )}
            { streamerMode || isCustom ? (
              <AlertDialog open={isStatsModalOpen}>
                <AlertDialogContent
                  className={[
                    'max-w-lg',
                    appearanceTheme.app.gameSurface,
                    appearanceTheme.app.text,
                  ].join(' ')}
                  style={{
                    backgroundColor: gamePageBackgroundColor,
                    borderColor: gameSurfaceBorderColor,
                  }}
                >
                  <AlertDialogHeader>
                    <div className="flex justify-center pb-2">
                      <GameThemeLogo
                        theme={appearanceTheme}
                        className="h-16 w-auto"
                      />
                    </div>
                    <AlertDialogTitle className='text-center'>
                      {isCustom
                        ? 'Custom Game'
                        : gameMode === 'DAILY'
                          ? 'Daily Stats'
                          : gameMode === 'INFINITE'
                            ? 'Infinite Stats'
                            : 'Statistics'}
                    </AlertDialogTitle>
                    {!isCustom && (
                      <p className={`text-sm text-center opacity-75 ${appearanceTheme.app.text}`}>
                        Viewing current mode stats
                      </p>
                    )}
                  </AlertDialogHeader>
                  <AlertDialogDescription
                    className={appearanceTheme.app.text}
                  >
                    { isGameWon && (
                      <div className="text-center text-2xl">
                        You won!
                      </div>
                    )}
                    { isGameLost && (
                      <div className="text-center text-2xl">
                        You lost! - The answer was { solution }
                      </div>
                    )}
                  </AlertDialogDescription>
                  {!isCustom && (
                    <div className="py-4">
                      <dl className="grid grid-cols-3 gap-4">
                        <div
                          className="aspect-square w-full max-w-[120px] mx-auto overflow-hidden rounded-lg shadow flex flex-col items-center justify-center p-2"
                          style={{ backgroundColor: gamePanelBackgroundColor }}
                        >
                          <dd
                            className={`text-2xl sm:text-3xl font-semibold tracking-tight ${appearanceTheme.app.text}`}
                          >
                            {gamesPlayed || 0}
                          </dd>
                          <dt
                            className={`mt-1 text-[9px] sm:text-xs font-medium text-center opacity-80 ${appearanceTheme.app.text}`}
                          >
                            🕹️ Games Played
                          </dt>
                        </div>

                        <div
                          className="aspect-square w-full max-w-[120px] mx-auto overflow-hidden rounded-lg shadow flex flex-col items-center justify-center p-2"
                          style={{ backgroundColor: gamePanelBackgroundColor }}
                        >
                          <dd
                            className={`text-2xl sm:text-3xl font-semibold tracking-tight ${appearanceTheme.app.text}`}
                          >
                            {gamesWon || 0}
                          </dd>
                          <dt
                            className={`mt-1 text-[9px] sm:text-xs font-medium text-center opacity-80 ${appearanceTheme.app.text}`}
                          >
                            🏆 Games Won
                          </dt>
                        </div>

                        <div
                          className="aspect-square w-full max-w-[120px] mx-auto overflow-hidden rounded-lg shadow flex flex-col items-center justify-center p-2"
                          style={{ backgroundColor: gamePanelBackgroundColor }}
                        >
                          <dd
                            className={`text-2xl sm:text-3xl font-semibold tracking-tight ${appearanceTheme.app.text}`}
                          >
                            {currentStreak || 0}
                          </dd>
                          <dt
                            className={`mt-1 text-[9px] sm:text-xs font-medium text-center opacity-80 ${appearanceTheme.app.text}`}
                          >
                            🔥 Current Streak
                          </dt>
                        </div>

                        <div
                          className="aspect-square w-full max-w-[120px] mx-auto overflow-hidden rounded-lg shadow flex flex-col items-center justify-center p-2"
                          style={{ backgroundColor: gamePanelBackgroundColor }}
                        >
                          <dd
                            className={`text-2xl sm:text-3xl font-semibold tracking-tight ${appearanceTheme.app.text}`}
                          >
                            {bestStreak || 0}
                          </dd>
                          <dt
                            className={`mt-1 text-[9px] sm:text-xs font-medium text-center opacity-80 ${appearanceTheme.app.text}`}
                          >
                            💎 Best Streak
                          </dt>
                        </div>

                        <div
                          className="aspect-square w-full max-w-[120px] mx-auto overflow-hidden rounded-lg shadow flex flex-col items-center justify-center p-2"
                          style={{ backgroundColor: gamePanelBackgroundColor }}
                        >
                          <dd
                            className={`text-2xl sm:text-3xl font-semibold tracking-tight ${appearanceTheme.app.text}`}
                          >
                            {Math.floor((gamesWon / gamesPlayed) * 100) || 0}%
                          </dd>
                          <dt
                            className={`mt-1 text-[9px] sm:text-xs font-medium text-center opacity-80 ${appearanceTheme.app.text}`}
                          >
                            📈 % of Wins
                          </dt>
                        </div>
                      </dl>
                    </div>
                  )}
                  <AlertDialogFooter className='grid grid-cols-3 gap-5 max-w-full'>
                    {!isCustom && (<AlertDialogAction
                                      className={appearanceTheme.app.actionButton}
                                      onClick={() => setIsStatsModalOpen(false)}
                                    >
                                      Close
                                    </AlertDialogAction>)}
                    {isCustom && (
                      <Link href='/games/wordrama/custom'>
                        <AlertDialogAction
                          className={`w-32 ${appearanceTheme.app.actionButton}`}
                        >
                          Create custom
                        </AlertDialogAction>
                      </Link>
                    )}
                    {isCustom && (
                      <Link href='/games/wordrama/join'>
                        <AlertDialogAction
                          className={`w-32 ${appearanceTheme.app.actionButton}`}
                        >
                          Play another
                        </AlertDialogAction>
                      </Link>
                    )}

                    {isCustom && (
                      <AlertDialogAction
                        className={`w-32 ${appearanceTheme.app.actionButton}`}
                        onClick={() => {
                          setIsStatsModalOpen(false);
                          setShowConfetti(false);
                          dispatch(resetCustomGame());
                        }}
                      >
                        Play Infinite
                      </AlertDialogAction>
                    )}
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            ) : (
              <Drawer
                open={isStatsModalOpen && !isCustom}
                onOpenChange={setIsStatsModalOpen}
              >
                <DrawerContent
                  className={[
                    streamerMode ? 'h-4/5' : '',
                    appearanceTheme.app.gameSurface,
                    appearanceTheme.app.text,
                  ].join(' ')}
                  style={{
                    backgroundColor: gamePageBackgroundColor,
                    borderColor: gameSurfaceBorderColor,
                  }}
                >
                  <div className="mx-auto w-full max-w-screen-lg">
                    <DrawerHeader className="relative">
                      <button
                        type="button"
                        aria-label="Close stats"
                        onClick={() => setIsStatsModalOpen(false)}
                        className={[
                          'absolute right-4 top-4 rounded px-3 py-1 text-2xl font-bold',
                          'transition-opacity hover:opacity-70',
                          appearanceTheme.modal.icon,
                        ].join(' ')}
                      >
                        ×
                      </button>
                       <div className="flex justify-center pb-2">
                        <GameThemeLogo
                          theme={appearanceTheme}
                          className="h-16 w-auto"
                        />
                      </div>
                      <DrawerTitle
                        className={[
                          'text-center text-4xl',
                          appearanceTheme.modal.title,
                        ].join(' ')}
                      >
                        {gameMode === 'DAILY'
                          ? 'Daily Stats'
                          : gameMode === 'INFINITE'
                          ? 'Infinite Stats'
                          : 'Statistics'}
                      </DrawerTitle>
                      {gameMode !== 'CUSTOM' && (
                        <p
                          className={[
                            'text-sm text-center mb-2 opacity-75',
                            appearanceTheme.app.text,
                          ].join(' ')}
                        >
                          Viewing current mode stats
                        </p>
                      )}
                    </DrawerHeader>
                    <DrawerDescription>
                      { isGameWon && (
                        <div className="text-center text-2xl">
                          You won!
                        </div>
                      )}
                      { isGameLost && (
                        <div className="text-center text-2xl">
                          You lost! - The answer was { solution }
                        </div>
                      )}
                    </DrawerDescription>
                    <DrawerDescription className="text-center text-xl">
                      { isInfinite && 'Swipe down or tap × to close, then type or press Enter to play again' }
                      { isDaily && 'Come back tomorrow to play again or try out infinite mode by clicking the gear to open settings' }
                    </DrawerDescription>
                    {!isCustom && (
                      <div id="fullWidthTabContent" className={`p-4 border-gray-200 dark:border-gray-600 ${streamerMode ? 'ml-64 w-1/2' : ''}`}>
                        <div
                          className={[
                            'p-4 rounded-lg md:p-8',
                            appearanceTheme.app.panel,
                          ].join(' ')}
                          id="stats"
                          role="tabpanel"
                          aria-labelledby="stats-tab"
                        >
                            <dl
                              className={[
                                'grid grid-cols-2 p-4 mx-auto sm:grid-cols-3 sm:p-8',
                                streamerMode
                                  ? 'md:grid-cols-2 gap-8 max-w-md'
                                  : 'xl:grid-cols-5 gap-8 max-w-screen-xl',
                                appearanceTheme.app.text,
                              ].join(' ')}
                            >
                                <div className="flex flex-col items-center justify-center">
                              <dt className="mb-2 text-3xl font-extrabold">{ gamesPlayed || 0}</dt>
                                    <dd className={appearanceTheme.app.text}>🕹️ Games Played</dd>
                                </div>
                                <div className="flex flex-col items-center justify-center">
                                    <dt className="mb-2 text-3xl font-extrabold">{ gamesWon || 0}</dt>
                                    <dd className={appearanceTheme.app.text}>🏆 Games Won</dd>
                                </div>
                                <div className="flex flex-col items-center justify-center">
                                    <dt className="mb-2 text-3xl font-extrabold">{currentStreak || 0}</dt>
                                    <dd className={appearanceTheme.app.text}>🔥 Current Streak</dd>
                                </div>
                                <div className="flex flex-col items-center justify-center">
                                    <dt className="mb-2 text-3xl font-extrabold">{bestStreak || 0}</dt>
                                    <dd className={appearanceTheme.app.text}>💎 Best Streak</dd>
                                </div>
                                <div className="flex flex-col items-center justify-center">
                                    <dt className="mb-2 text-3xl font-extrabold">{ Math.floor((gamesWon / gamesPlayed) * 100) || 0}%</dt>
                                    <dd className={appearanceTheme.app.text}>📈 % of Wins</dd>
                                </div>
                            </dl>
                        </div>
                      </div>
                    )}
                  </div>
                </DrawerContent>
              </Drawer>
            )}
            <InfoModal
              isOpen={isInfoModalOpen}
              handleClose={() => setIsInfoModalOpen(false)}
            />
            <AlertContainer />
          </div>
        </div>
      </TooltipProvider>
      <AlertDialog
        open={
          isRefreshRequired &&
          !shouldDeferRefresh
        }
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Wordrama has been updated
            </AlertDialogTitle>

            <AlertDialogDescription>
              A new version of Wordrama is ready.
              Refresh to continue playing.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogAction
              onClick={() => window.location.reload()}
            >
              Refresh Wordrama
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Div100vh>
  )
}

export default App;
