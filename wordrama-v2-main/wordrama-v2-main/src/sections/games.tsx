import Image from 'next/image';
import Link from 'next/link';
import { Wordle } from '@/components/assets';

export default function Games({
  games = []
}: {
  games: {
    title: string,
    link: string,
    Icon?: () => JSX.Element,
    image?: string,
    text: string
  }[]
}) {
  if (games.length === 0) {
    games = [
      {
        title: 'Wordrama',
        link: '/games/wordrama',
        image: '/images/games/wordrama.png',
        Icon: Wordle,
        text: '5-11 letter Daily and Infinite Wordle modes. Additional word packs are available in the Marketplace.',
      },
      {
        title: 'Wordrama Custom',
        link: '/games/wordrama/custom',
        image: '/images/games/wordrama-custom.png',
        Icon: Wordle,
        text: 'Create a custom Wordle game and share its code with friends.',
      },
      {
        title: 'Wordrama Duel',
        link: '/games/duel',
        image: '/images/games/wordrama-duel.png',
        Icon: Wordle,
        text: 'Host a two-player Wordrama showdown. $19.99 lifetime unlock or included with CREATOR.',
      },
    ];
  }
  return (
    <section className="border-t-border dark:border-t-darkBorder dark:bg-darkBg border-t-2 bg-bg py-20 font-base lg:py-[50px]">
      <div className="mx-auto grid w-container max-w-full grid-cols-1 gap-5 px-5 sm:grid-cols-2 lg:grid-cols-3">
        { games.map(({ title, text, link, Icon, image }, gameIdx) => {
          return (
            <Link href={link || '/'} key={gameIdx}>
              <div
                className={`border-2 border-border dark:border-darkBorder dark:bg-darkBg shadow-light dark:shadow-dark flex flex-col gap-3 rounded-base bg-bg p-5 ${link && 'hover:translate-x-boxShadowX hover:translate-y-boxShadowY hover:shadow-none dark:hover:shadow-none dark:bg-darkBg shadow-light dark:shadow-dark flex flex-col gap-3 rounded-base bg-bg p-5'}`}>
                  {image ? (
                    <Image
                      src={image}
                      alt={`${title} game`}
                      width={128}
                      height={128}
                      className="h-32 w-32 rounded-base object-cover"
                    />
                  ) : Icon ? (
                    <Icon />
                  ) : null}
                <h4 className="mt-2 text-xl font-heading">
                  { title }
                </h4>
                <p>{ text }</p>
              </div>
            </Link>
          )
        }) }
      </div>
    </section>
  )
}
