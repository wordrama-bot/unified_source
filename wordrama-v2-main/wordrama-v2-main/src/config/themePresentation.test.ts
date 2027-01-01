import { describe, expect, test } from 'bun:test';
import { appearanceThemes } from './themes';
import { getThemePresentation, getThemeControlPresentation } from './themePresentation';

// Independent reference implementation copied from regular Wordrama before
// extraction. Deliberately not imported from the shared resolver.
function originalPresentation(theme: (typeof appearanceThemes)[number]) {
  const gameSurfaceThemeClasses = theme.app.gameSurface;
  const gamePanelTextColor = theme.app.panel.match(
    /(?:^|\s)text-\[(#[0-9a-fA-F]{3,8})\]/
  )?.[1];
  const dropdownTextThemeClasses = theme.app.panel
    .split(/\s+/)
    .filter((className) => className.startsWith('text-'))
    .join(' ');
  const gamePanelBackgroundColor = (() => {
    const backgroundClass = theme.app.gameSurface
      .split(/\s+/)
      .find((className) => /^bg-\[#[0-9a-fA-F]{3,8}\]$/.test(className));
    return backgroundClass ? backgroundClass.slice(4, -1) : undefined;
  })();
  const gamePageBackgroundColor = (() => {
    const background = theme.app.background;
    const solidColor = background.match(/bg-\[(#[0-9a-fA-F]{3,8})\]/);
    if (solidColor) return solidColor[1];
    const gradientColor = background.match(
      /(?:radial|linear)-gradient\([^,]+,(#[0-9a-fA-F]{3,8})_/
    );
    return gradientColor?.[1];
  })();
  const gameSurfaceBorderColor = (() => {
    const borderClass = theme.app.gameSurface
      .split(/\s+/)
      .find((className) => /^border-\[#[0-9a-fA-F]{3,8}\]$/.test(className));
    if (borderClass) return borderClass.slice(8, -1);
    const namedColors: Record<string, string> = {
      'border-red-500': '#ef4444',
      'border-orange-500': '#f97316',
      'border-yellow-500': '#eab308',
      'border-purple-500': '#a855f7',
      'border-blue-500': '#3b82f6',
      'border-cyan-500': '#06b6d4',
      'border-green-500': '#22c55e',
      'border-pink-500': '#ec4899',
    };
    const namedBorder = theme.app.gameSurface
      .split(/\s+/)
      .find((className) => namedColors[className]);
    return namedBorder ? namedColors[namedBorder] : undefined;
  })();
  return {
    gameSurfaceThemeClasses, gamePanelTextColor, dropdownTextThemeClasses,
    gamePanelBackgroundColor, gamePageBackgroundColor, gameSurfaceBorderColor,
  };
}

describe('shared theme presentation keeps regular Wordrama visual rules', () => {
  test('every configured theme preserves the exact existing derived styles', () => {
    expect(appearanceThemes.length).toBe(22);
    for (const theme of appearanceThemes) {
      expect(getThemePresentation(theme)).toEqual(originalPresentation(theme));
    }
  });
  test('default light and dark Tailwind classes remain unchanged', () => {
    const theme = appearanceThemes.find(item => item.meta.id === 'theme.default');
    expect(theme).toBeDefined();
    expect(theme!.app.panel).toContain('dark:');
    expect(getThemePresentation(theme!).gamePanelBackgroundColor).toBeUndefined();
  });
});

describe('shared theme control A/B rules', () => {
  test('every theme uses its existing page for panel/hover and game surface for controls', () => {
    for (const theme of appearanceThemes) {
      const resolved = getThemeControlPresentation(theme);
      const original = getThemePresentation(theme);
      if (theme.meta.id === 'theme.default') {
        expect(resolved.hoverVars).toEqual({});
        expect(resolved.switchVars).toEqual({});
        expect(resolved.panelBackgroundColor).toBeUndefined();
        expect(resolved.controlBackgroundColor).toBeUndefined();
      } else {
        expect(resolved.panelBackgroundColor).toBe(original.gamePageBackgroundColor);
        expect(resolved.controlBackgroundColor).toBe(original.gamePanelBackgroundColor);
        expect(resolved.hoverVars['--wr-option-hover']).toBe(original.gamePageBackgroundColor);
        if (original.gamePageBackgroundColor && original.gamePanelBackgroundColor) {
          expect(resolved.switchVars['--wr-toggle-checked']).toBe(original.gamePageBackgroundColor);
          expect(resolved.switchVars['--wr-toggle-unchecked']).toBe(original.gamePageBackgroundColor);
        }
      }
    }
  });
  test('Rose Gold uses exact existing A and B without blending', () => {
    const theme = appearanceThemes.find(t => t.meta.id === 'theme.rose-gold')!;
    const result = getThemeControlPresentation(theme);
    expect(result.panelBackgroundColor).toBe('#9B5C68');
    expect(result.controlBackgroundColor).toBe('#D4B3B3');
    expect(result.hoverVars['--wr-option-hover']).toBe('#9B5C68');
  });
  test('Midnight and Matrix have no special contrast exceptions', () => {
    for (const id of ['theme.midnight', 'theme.matrix']) {
      const theme = appearanceThemes.find(t => t.meta.id === id)!;
      const result = getThemeControlPresentation(theme);
      expect(result.hoverVars['--wr-option-hover']).toBe(result.panelBackgroundColor);
    }
  });
});
