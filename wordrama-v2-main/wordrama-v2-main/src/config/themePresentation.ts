import type { AppearanceTheme } from './themes';

/**
 * Regular Wordrama's established presentation rules, shared without changing
 * its theme palette or how any Tailwind color is interpreted.
 *
 * Intentionally returns undefined for named Tailwind backgrounds in places
 * where the original regular-game implementation returned undefined; the
 * existing Tailwind classes still apply their light/dark styling.
 */
export function getThemePresentation(theme: AppearanceTheme) {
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
    gameSurfaceThemeClasses,
    gamePanelTextColor,
    dropdownTextThemeClasses,
    gamePanelBackgroundColor,
    gamePageBackgroundColor,
    gameSurfaceBorderColor,
  };
}

/**
 * Theme-aware settings interactions. These are intentionally derived from the
 * EXISTING surfaces, not an independent palette or a theme-ID lookup table.
 * For the default light/dark appearance, keep the existing Radix hover rules.
 */
/**
 * Return only the base background tokens from an action button, preserving the
 * original Tailwind utilities (including gradient base utilities). This does
 * not invent or resolve colors and works equally for named and arbitrary bg.
 * Hover/active utilities are intentionally excluded: they are not the on-state.
 */
export function getThemeActionBackgroundClasses(theme: AppearanceTheme): string {
  return theme.app.actionButton
    .split(/\s+/)
    .filter((part) => part.startsWith('bg-'))
    .join(' ');
}

/**
 * Settings color contract for new themes:
 * A = the page's BASE color (not its entire gradient), B = gameSurface base.
 * Existing themes use a bg-[#hex] token for B, and either bg-[#hex] or a
 * radial/linear gradient with a hex first stop for A. Gradient themes may
 * include a solid fallback. Defaults keep their light/dark Tailwind tokens.
 * This contract is tested rather than silently guessing unrecognized colors.
 */
export function getThemeControlPresentation(theme: AppearanceTheme) {
  const { gamePageBackgroundColor, gamePanelBackgroundColor, gameSurfaceBorderColor } =
    getThemePresentation(theme);
  const isNamedTheme = theme.meta.id !== 'theme.default';
  // Color A (page) and B (game surface) come directly from the existing theme.
  // No derived shades, theme-ID special cases, or contrast fallbacks.
  const panelBackgroundColor = isNamedTheme ? gamePageBackgroundColor : undefined;
  const controlBackgroundColor = isNamedTheme ? gamePanelBackgroundColor : undefined;
  // The existing gameSurface border classes are the source of control borders.
  // Retain named Tailwind colors; let Default keep the stock Radix borders.
  const controlBorderClasses = isNamedTheme
    ? theme.app.gameSurface.split(/\s+/)
        .filter((part) => /^border-(?:\[[^\]]+\]|[a-z]+-\d{2,3})$/.test(part))
        .join(' ')
    : '';
  // A dropdown menu uses the EXISTING game-surface (B) background utilities,
  // including gradient/image utilities when a theme defines them. Keep the
  // inline controlBackgroundColor as the base color for solid surfaces.
  // This is a theme-derived contract, not a per-theme override.
  const menuSurfaceClasses = theme.app.gameSurface
    .split(/\s+/)
    .filter((part) => part.startsWith('bg-') || part.startsWith('dark:bg-'))
    .join(' ');
  // Default uses its established light/dark Radix utility colors. Named
  // themes use their existing gameSurface B and border tokens instead;
  // mixing generic slate border/background utilities masks those tokens.
  const controlFallbackClasses = isNamedTheme
    ? ''
    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950';
  const hoverVars = panelBackgroundColor ? { '--wr-option-hover': panelBackgroundColor } : {};
  const switchVars = panelBackgroundColor && controlBackgroundColor
    ? {
        '--wr-toggle-checked': panelBackgroundColor,
        '--wr-toggle-unchecked': panelBackgroundColor,
      }
    : {};
  return {
    panelBackgroundColor,
    controlBackgroundColor,
    controlBorderColor: isNamedTheme ? gameSurfaceBorderColor : undefined,
    controlBorderClasses,
    controlFallbackClasses,
    menuSurfaceClasses,
    optionClassName: '', // option hover is controlled by the shared menu CSS
    hoverVars,
    switchVars,
    themedSwitch: Boolean(panelBackgroundColor && controlBackgroundColor),
    activeTrackClassName: getThemeActionBackgroundClasses(theme),
  };
}
