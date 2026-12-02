'use client';

import Confetti from 'react-confetti';
import Snowflake from '@/components/Snowflake';
import { THEME_IDS } from '@/config/themes';
import { PirateGoldCoins } from './PirateGoldCoins';
import { MatrixCodeRain } from './MatrixCodeRain';
import { LightsaberRain } from './LightsaberRain';
import { AutumnLeaves } from './AutumnLeaves';
import { WinterWonderlandCandyCanes } from './WinterWonderlandCandyCanes';
import { HolidayParticleRain } from './HolidayParticleRain';

type WinCelebrationProps = {
  enabled: boolean;
  visible: boolean;
  themeId?: string;
  christmasEnabled: boolean;
};

export function WinCelebration({
  enabled,
  visible,
  themeId,
  christmasEnabled,
}: WinCelebrationProps) {
  if (!enabled || !visible) return null;

  const snowThemeIds: readonly string[] = [
    THEME_IDS.ICE,
    THEME_IDS.EVERGREEN_NOEL,
  ];

  if (themeId === THEME_IDS.VALENTINES_DAY) {
    return <HolidayParticleRain kind="rose" />;
  }

  if (themeId === THEME_IDS.ST_PATRICKS_DAY) {
    return <HolidayParticleRain kind="shamrock" />;
  }

  if (themeId === THEME_IDS.PIRATE) {
    return <PirateGoldCoins />;
  }

  if (themeId === THEME_IDS.MATRIX) {
    return <MatrixCodeRain />;
  }

  if (themeId === THEME_IDS.EMPIRE) {
    return <LightsaberRain />;
  }

  if (themeId === THEME_IDS.HARVEST_HEARTH) {
    return <AutumnLeaves />;
  }

  if (themeId === THEME_IDS.WINTER_WONDERLAND) {
    return <WinterWonderlandCandyCanes />;
  }

  if (christmasEnabled || (themeId != null && snowThemeIds.includes(themeId))) {
    return <Snowflake instant />;
  }

  return <Confetti className="w-full" />;
}
