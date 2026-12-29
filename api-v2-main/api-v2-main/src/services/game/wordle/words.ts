import { selectDailySolution } from './daily-selection';
import * as changeKeys from 'change-case/keys';
import moment from 'moment';
import { db } from '../../../models';

import { getPlayerEntitlements } from '../../marketplaceV2/entitlements';
import { PLANNED_WORD_PACKS } from '../../marketplaceV2/plannedWordPackPolicy';

import THREE_LETTER from '../../../utils/wordPacks/THREE_LETTER';
import THREE_LETTER_CRAZY from '../../../utils/wordPacks/THREE_LETTER_CRAZY';
import FOUR_LETTER from '../../../utils/wordPacks/FOUR_LETTER';
import FIVE_LETTER from '../../../utils/wordPacks/FIVE_LETTER';
import FIVE_LETTER_CRAZY from '../../../utils/wordPacks/FIVE_LETTER_CRAZY';
import FIVE_LETTER_UNHINGED from '../../../utils/wordPacks/FIVE_LETTER_UNHINGED';
import SIX_LETTER from '../../../utils/wordPacks/SIX_LETTER';
import SEVEN_LETTER from '../../../utils/wordPacks/SEVEN_LETTER';
import EIGHT_LETTER from '../../../utils/wordPacks/EIGHT_LETTER';
import NINE_LETTER from '../../../utils/wordPacks/NINE_LETTER';
import TEN_LETTER from '../../../utils/wordPacks/TEN_LETTER';
import ELEVEN_LETTER from '../../../utils/wordPacks/ELEVEN_LETTER';
import ELEVEN_LETTER_EXTENDED from '../../../utils/wordPacks/ELEVEN_LETTER_EXTENDED';
import TWELVE_LETTER from '../../../utils/wordPacks/TWELVE_LETTER';
import THIRTEEN_LETTER from '../../../utils/wordPacks/THIRTEEN_LETTER';
import FOURTEEN_LETTER from '../../../utils/wordPacks/FOURTEEN_LETTER';
import FIFTEEN_LETTER from '../../../utils/wordPacks/FIFTEEN_LETTER';
import SIXTEEN_LETTER from '../../../utils/wordPacks/SIXTEEN_LETTER';
import SEVENTEEN_LETTER from '../../../utils/wordPacks/SEVENTEEN_LETTER';
import EIGHTEEN_LETTER from '../../../utils/wordPacks/EIGHTEEN_LETTER';
import NINETEEN_LETTER from '../../../utils/wordPacks/NINETEEN_LETTER';
import TWENTY_LETTER from '../../../utils/wordPacks/TWENTY_LETTER';
import TWENTYONE_LETTER from '../../../utils/wordPacks/TWENTYONE_LETTER';
import TWENTYTWO_LETTER from '../../../utils/wordPacks/TWENTYTWO_LETTER';
import TWENTYTHREE_LETTER from '../../../utils/wordPacks/TWENTYTHREE_LETTER';
import CUSTOM from '../../../utils/wordPacks/CUSTOM';

type WordPacks = {
  [key: string]: {
    WORD_LIST: string[];
    WORD_LIST_LENGTH: number;
    VALID_GUESSES: string[];
    VALID_GUESSES_LENGTH: number;
    DAILY_WORD_LIST: string[];
    DAILY_WORD_LIST_LENGTH: number;
  };
};

const MARKETPLACE_ENTITLEMENT_WORDPACK_MAP: { [key: string]: string } = {
  'WORD_PACK:THREE_LETTER': 'THREE_LETTER',
  'WORD_PACK:THREE_LETTER_CRAZY': 'THREE_LETTER_CRAZY',
  'WORD_PACK:FIVE_LETTER_UNHINGED': 'FIVE_LETTER_UNHINGED',
  'WORD_PACK:FOUR_LETTER': 'FOUR_LETTER',
  'WORD_PACK:FIVE_LETTER_CRAZY': 'FIVE_LETTER_CRAZY',
  'WORD_PACK:ELEVEN_LETTER_EXPANSION': 'ELEVEN_LETTER_EXTENDED',
  'WORD_PACK:TWELVE_LETTER': 'TWELVE_LETTER',
  'WORD_PACK:THIRTEEN_LETTER': 'THIRTEEN_LETTER',
  'WORD_PACK:FOURTEEN_LETTER': 'FOURTEEN_LETTER',
  'WORD_PACK:FIFTEEN_LETTER': 'FIFTEEN_LETTER',
  'WORD_PACK:SIXTEEN_LETTER': 'SIXTEEN_LETTER',
  'WORD_PACK:SEVENTEEN_LETTER': 'SEVENTEEN_LETTER',
  'WORD_PACK:EIGHTEEN_LETTER': 'EIGHTEEN_LETTER',
  'WORD_PACK:NINETEEN_LETTER': 'NINETEEN_LETTER',
  'WORD_PACK:TWENTY_LETTER': 'TWENTY_LETTER',
  'WORD_PACK:TWENTYONE_LETTER': 'TWENTYONE_LETTER',
  'WORD_PACK:TWENTYTWO_LETTER': 'TWENTYTWO_LETTER',
  'WORD_PACK:TWENTYTHREE_LETTER': 'TWENTYTHREE_LETTER',
};

const MEGA_PACK_WORDPACKS = [
  'TWELVE_LETTER',
  'THIRTEEN_LETTER',
  'FOURTEEN_LETTER',
  'FIFTEEN_LETTER',
  'SIXTEEN_LETTER',
  'SEVENTEEN_LETTER',
  'EIGHTEEN_LETTER',
  'NINETEEN_LETTER',
  'TWENTY_LETTER',
  'TWENTYONE_LETTER',
  'TWENTYTWO_LETTER',
  'TWENTYTHREE_LETTER',
];

const wordPacks: WordPacks = {
  THREE_LETTER,
  THREE_LETTER_CRAZY,
  FOUR_LETTER,
  FIVE_LETTER,
  FIVE_LETTER_CRAZY,
  FIVE_LETTER_UNHINGED,
  SIX_LETTER,
  SEVEN_LETTER,
  EIGHT_LETTER,
  NINE_LETTER,
  TEN_LETTER,
  ELEVEN_LETTER,
  ELEVEN_LETTER_EXTENDED,
  TWELVE_LETTER,
  THIRTEEN_LETTER,
  FOURTEEN_LETTER,
  FIFTEEN_LETTER,
  SIXTEEN_LETTER,
  SEVENTEEN_LETTER,
  EIGHTEEN_LETTER,
  NINETEEN_LETTER,
  TWENTY_LETTER,
  TWENTYONE_LETTER,
  TWENTYTWO_LETTER,
  TWENTYTHREE_LETTER,
  CUSTOM,
};

const wordPackItemIdMap: { [key: string]: string } = {
  TWELVE_LETTER: '7f06b10e-d52a-4ae3-b77f-a7e9a7c5e5fb',
  THIRTEEN_LETTER: 'b8c73f14-79ad-4495-9fd9-a4be65d5fcbc',
  FOURTEEN_LETTER: '3159552d-8c96-4bb5-aafa-ebf36aa5a2c2',
  FIFTEEN_LETTER: 'fef67eba-96db-4f5e-8b25-81487a1dbc9d',
  SIXTEEN_LETTER: '1ee2de50-072f-4718-b8ac-7663f3069f2e',
  SEVENTEEN_LETTER: '80e197a9-0829-4074-8e85-a88e6e8b7ea0',
  EIGHTEEN_LETTER: '425c96ab-beff-40ef-9774-feb6db135644',
  NINETEEN_LETTER: '1d348c05-c51e-4ea3-a888-d4823436704f',
  TWENTY_LETTER: '6e66a620-8e17-4f75-aa0b-1c282aafb9d8',
  TWENTYONE_LETTER: '72215e5b-6638-4388-84bc-55dcd36c0e05',
  TWENTYTWO_LETTER: 'db526774-11da-47de-b410-5b47a4168db8',
  TWENTYTHREE_LETTER: 'ab14511c-f2ac-4b16-a8ef-7cb8ed61a2cc',
  ELEVEN_LETTER_EXTENDED: 'b1b96d0e-5b1a-403e-80be-88f3d2bae873',
};

const itemIdWordPackMap: { [key: string]: string } = {
  'b1b96d0e-5b1a-403e-80be-88f3d2bae873': 'ELEVEN_LETTER_EXTENDED',
  '7f06b10e-d52a-4ae3-b77f-a7e9a7c5e5fb': 'TWELVE_LETTER',
  'b8c73f14-79ad-4495-9fd9-a4be65d5fcbc': 'THIRTEEN_LETTER',
  '3159552d-8c96-4bb5-aafa-ebf36aa5a2c2': 'FOURTEEN_LETTER',
  'fef67eba-96db-4f5e-8b25-81487a1dbc9d': 'FIFTEEN_LETTER',
  '1ee2de50-072f-4718-b8ac-7663f3069f2e': 'SIXTEEN_LETTER',
  '80e197a9-0829-4074-8e85-a88e6e8b7ea0': 'SEVENTEEN_LETTER',
  '425c96ab-beff-40ef-9774-feb6db135644': 'EIGHTEEN_LETTER',
  '1d348c05-c51e-4ea3-a888-d4823436704f': 'NINETEEN_LETTER',
  '6e66a620-8e17-4f75-aa0b-1c282aafb9d8': 'TWENTY_LETTER',
  '72215e5b-6638-4388-84bc-55dcd36c0e05': 'TWENTYONE_LETTER',
  'db526774-11da-47de-b410-5b47a4168db8': 'TWENTYTWO_LETTER',
  'ab14511c-f2ac-4b16-a8ef-7cb8ed61a2cc': 'TWENTYTHREE_LETTER',
};

const FREE_WORDPACKS = [
  'FIVE_LETTER',
  'SIX_LETTER',
  'SEVEN_LETTER',
  'EIGHT_LETTER',
  'NINE_LETTER',
  'TEN_LETTER',
  'ELEVEN_LETTER',
];

const WORDPACK_ORDER = [
  'THREE_LETTER',
  'THREE_LETTER_CRAZY',
  'FOUR_LETTER',
  'FIVE_LETTER',
  'FIVE_LETTER_CRAZY',
  'FIVE_LETTER_UNHINGED',
  'SIX_LETTER',
  'SEVEN_LETTER',
  'EIGHT_LETTER',
  'NINE_LETTER',
  'TEN_LETTER',
  'ELEVEN_LETTER',
  'ELEVEN_LETTER_EXTENDED',
  'TWELVE_LETTER',
  'THIRTEEN_LETTER',
  'FOURTEEN_LETTER',
  'FIFTEEN_LETTER',
  'SIXTEEN_LETTER',
  'SEVENTEEN_LETTER',
  'EIGHTEEN_LETTER',
  'NINETEEN_LETTER',
  'TWENTY_LETTER',
  'TWENTYONE_LETTER',
  'TWENTYTWO_LETTER',
  'TWENTYTHREE_LETTER',
];

function sortWordPacks(wordPacks: string[]): string[] {
  const planned = PLANNED_WORD_PACKS as Record<string, { enabled: boolean }>;
  return Array.from(new Set(wordPacks)).filter(pack => !planned[pack] || planned[pack].enabled).sort(
    (a, b) => WORDPACK_ORDER.indexOf(a) - WORDPACK_ORDER.indexOf(b),
  );
}

async function getMarketplaceV2WordPacks(userId: string): Promise<string[]> {
  try {
    const entitlements = await getPlayerEntitlements(userId);

    const packs = entitlements.flatMap((entitlement: any) => {
      if (
        entitlement.entitlement_key ===
        'WORD_PACK:TWELVE_TO_TWENTYTHREE_LETTER'
      ) {
        return MEGA_PACK_WORDPACKS;
      }

      const pack =
        MARKETPLACE_ENTITLEMENT_WORDPACK_MAP[entitlement.entitlement_key];

      return pack ? [pack] : [];
    });

    return sortWordPacks(packs);
  } catch (error) {
    console.error('Error fetching Marketplace V2 entitlements', error);
    return [];
  }
}

async function getPurchasedWordPacks(userId: string): Promise<string[]> {
  const playersPacks: string[] = [...FREE_WORDPACKS];

  const marketplaceV2Packs = await getMarketplaceV2WordPacks(userId);
  playersPacks.push(...marketplaceV2Packs);

  const { data, error } = await db
    .from('_purchased_items')
    .select('item_id')
    .eq('player_id', userId);

  if (error) {
    console.error('Error fetching legacy purchased items', error);
    return sortWordPacks(playersPacks);
  }

  const purchasedWordPacks = (data ?? []).reduce(
    (acc: string[], curr: { item_id: string }) => [...acc, curr.item_id],
    [],
  );

  if (purchasedWordPacks.includes('ba8671aa-7481-43e5-a1ac-f2b73433a315')) {
    playersPacks.push('FOUR_LETTER');
  }

  if (purchasedWordPacks.includes('3d3ff93b-65c1-4d36-902e-3a889c71ac86')) {
    playersPacks.push(...MEGA_PACK_WORDPACKS);
  }

  Object.keys(itemIdWordPackMap).forEach((itemId) => {
    if (purchasedWordPacks.includes(itemId)) {
      playersPacks.push(itemIdWordPackMap[itemId]);
    }
  });

  return sortWordPacks(playersPacks);
}

async function checkIfUserHasAccessToWordPack(
  userId: string,
  wordPack: string,
): Promise<boolean> {
  const planned = PLANNED_WORD_PACKS as Record<string, { enabled: boolean }>;
  if (planned[wordPack] && !planned[wordPack].enabled) return false;
  if (FREE_WORDPACKS.includes(wordPack)) return true;

  const accessibleWordPacks = await getPurchasedWordPacks(userId);

  return accessibleWordPacks.includes(wordPack);
}

async function getWordPack(wordPack: string) {
  return changeKeys.camelCase(wordPacks[wordPack], 10);
}

function getDaysSinceStart(
  year: number = 2024,
  month: number = 8,
  day: number = 14,
) {
  return moment.utc().diff(moment.utc([year, month - 1, day]), 'days');
}

const DAILY_RANDOMIZATION_START_DATE = '2026-12-30';

const DAILY_RANDOMIZATION_START_INDEX = moment
  .utc(DAILY_RANDOMIZATION_START_DATE, 'YYYY-MM-DD', true)
  .diff(moment.utc([2024, 7, 14]), 'days');

const dailySelectionCache = new Map<string, string>();
let dailyCacheIndex: number | undefined;

function getDailyWordForIndex(
  wordPack: string,
  dayIndex: number,
): string {
  const pack = wordPacks[wordPack];

  // Preserve the original Daily schedule before cutover.
  if (dayIndex < DAILY_RANDOMIZATION_START_INDEX) {
    const dailyList = pack.DAILY_WORD_LIST;

    if (!dailyList.length) return '';

    return (
      dailyList[dayIndex % dailyList.length] || ''
    ).toUpperCase();
  }

  const cacheKey = wordPack + ':' + dayIndex;
  const cachedWord = dailySelectionCache.get(cacheKey);

  if (cachedWord !== undefined) return cachedWord;

  const selectedWord = selectDailySolution(
    wordPack,
    dayIndex,
    pack.WORD_LIST,
  );

  dailySelectionCache.set(cacheKey, selectedWord);

  return selectedWord;
}

async function getTodaysWord(wordPack: string) {
  const todaysIndex = getDaysSinceStart();

  // Keep only the current day's lookup cache.
  if (dailyCacheIndex !== todaysIndex) {
    dailySelectionCache.clear();
    dailyCacheIndex = todaysIndex;
  }

  return changeKeys.camelCase(
    {
      wordPack,
      todaysIndex,
      todaysWord: getDailyWordForIndex(wordPack, todaysIndex),
      yesterdaysIndex: todaysIndex - 1,
      yesterdaysWord: getDailyWordForIndex(wordPack, todaysIndex - 1),
    },
    10,
  );
}

export default {
  getPurchasedWordPacks,
  getWordPack,
  getTodaysWord,
  checkIfUserHasAccessToWordPack,
};
