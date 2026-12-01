export type UpdateCategory =
  | "NEW_FEATURE"
  | "IMPROVEMENT"
  | "BUG_FIX"
  | "ANNOUNCEMENT";

export interface SiteUpdate {
  slug: string;
  date: string;
  title: string;
  summary: string;
  category: UpdateCategory;
  content: string[];
  link?: {
    label: string;
    href: string;
  };
}

export const siteUpdates: SiteUpdate[] = [
    {
    slug: "a-little-holiday-magic",
    date: "2026-12-01",
    title: "A Little Holiday Magic",
    summary:
      "Celebrate your victories with instant snowfall, an exclusive candy cane celebration for Winter Wonderland, and festive word pack updates.",
    category: "IMPROVEMENT",
    content: [
      "The holidays have arrived at Wordrama, and we're making your victories a little more festive!",

      "We've improved our snowflake win celebrations so that snowflakes now instantly fill your screen as soon as your final tile flips. Enjoy falling, spinning snowflakes without having to wait for the celebration to begin.",

      "Winter Wonderland now has its own exclusive win celebration featuring colorful candy canes that instantly fill your screen and gently tumble through the air. Evergreen Noel and Ice will continue to feature our newly improved snowflake celebrations.",

      "We've also sprinkled a little extra holiday cheer into our classic and Crazy five-letter word packs. SANTA is now an accepted guess and solve!",

      "Happy holidays from Wordrama, and happy puzzling!"
    ],
    link: {
      label: "Play Wordrama",
      href: "/"
    }
  },
  {
    slug: "blank-spaces-and-settings-update",
    date: "2026-11-23",
    title: "More Flexibility with Blank Spaces",
    summary:
      "Skip letter positions while drafting guesses with the new optional Allow Blank Spaces setting, plus a refreshed settings layout.",
    category: "NEW_FEATURE",
    content: [
      "Sometimes you know exactly where a letter belongs, even if you haven't figured out the rest of the word. The new Allow Blank Spaces setting lets you press Space to skip a position and keep building your guess.",
      "Turn on Allow Blank Spaces in Game Settings to use it with your keyboard or the on-screen Space key. Empty positions stay blank while you work, and you'll still need to fill every position before you can submit your guess.",
      "This feature is optional and turned off by default, so Wordrama plays exactly as before unless you choose to enable it.",
      "We've also reorganized the Game Settings toggles to make your favorite options easier to find, from Dark Mode and accessibility settings to gameplay preferences, confetti, and sound."
    ]
  },
  {
    slug: "introducing-wordrama-academy",
    date: "2026-11-20",
    title: "Introducing Wordrama Academy & Gameplay Improvements",
    summary:
      "Explore seven new Academy lessons, in-game help, improved Marketplace discovery, and a refreshed subscription experience.",
    category: "NEW_FEATURE",
    content: [
      "We're excited to introduce Wordrama Academy, a new learning destination designed to help players get the most out of Wordrama. Whether you're just getting started or looking to explore more advanced features, Academy offers seven interactive lessons covering gameplay, progression, rewards, word packs, themes, subscriptions, and more.",

      "Alongside Academy, we've launched What's New, a dedicated home for Wordrama announcements, new features, improvements, and bug fixes. You can now find out what's changed without having to leave the website or search through community announcements.",

      "We've also improved the gameplay experience with a new Help menu, more convenient navigation, and better discovery of locked word packs and themes. Players can now explore additional content directly from Game Settings, with helpful links to the Marketplace and subscription options.",

      "Several quality-of-life fixes round out this release, including improved toolbar scrolling behavior, better Game History keyboard focus, and refined streak spacing. We've also refreshed our subscription page to provide clearer descriptions of Free, PLUS, and CREATOR benefits.",

      "Thank you for continuing to support Wordrama and sharing your ideas. Your feedback helps shape what we build next!"
    ],
    link: {
      label: "Explore Wordrama Academy",
      href: "/academy"
    }
  },
  {
    slug: "welcome-to-whats-new",
    date: "2026-11-19",
    title: "Welcome to What's New!",
    summary:
      "Your new home for Wordrama announcements, feature releases, and improvements.",
    category: "ANNOUNCEMENT",
    content: [
      "Welcome to What's New, the place to discover everything changing across Wordrama.",
      "We'll share new game modes, marketplace additions, feature improvements, and other announcements here.",
      "Check back whenever you want to see what's changed since your last visit."
    ]
  }
];

export function getSortedUpdates(): SiteUpdate[] {
  return [...siteUpdates].sort((a, b) =>
    b.date.localeCompare(a.date)
  );
}

export function getUpdateYears(): number[] {
  return [...new Set(
    siteUpdates.map(update => Number(update.date.slice(0, 4)))
  )].sort((a, b) => b - a);
}

export function getUpdatesByYear(year: number): SiteUpdate[] {
  return getSortedUpdates().filter(
    update => Number(update.date.slice(0, 4)) === year
  );
}

export function getUpdateBySlug(
  slug: string
): SiteUpdate | undefined {
  return siteUpdates.find(update => update.slug === slug);
}
