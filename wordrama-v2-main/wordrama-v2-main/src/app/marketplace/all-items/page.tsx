"use client"
import React, { useState } from 'react';
import { FilterIcon } from 'lucide-react';
//import { getAppInsights } from '@/utils/appInsights';
import { useAuth } from '@/providers/auth-provider';
import Header from '@/sections/header';
import Loading from '@/sections/loading';
import NavBar from '@/components/navbar/h-nav';
import Footer from "@/sections/footer";
import Product from '@/components/product';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetFooter,
  SheetClose,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { useMarketplaceAccess } from "@/lib/useMarketplaceAccess";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { Separator } from '@/components/ui/separator';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Switch } from '@/components/ui/switch';
import {
    useGetStoreItemsQuery,
    useGetPurchasesQuery,
    useGetMyAccountQuery,
    usePurchaseItemsWithCoinsMutation,
    useCreateItemCheckoutSessionMutation,
  } from '@/redux/api/wordrama';
import { useEffect } from 'react';

const MARKETPLACE_WORD_PACK_SORT_ORDER: { [key: string]: number } = {
  'f8436a71-8395-4cb1-9235-5a0d06d32f01': 3,   // 3 Letter Pack
  'f8436a71-8395-4cb1-9235-5a0d06d32f02': 3.1, // 3 Letter Crazy
  'ba8671aa-7481-43e5-a1ac-f2b73433a315': 4,   // 4 Letter Pack
  '7ed7d3a6-3d07-4603-b9cf-6a6e717b9d1f': 5.5, // 5 Letter Crazy
  'f8436a71-8395-4cb1-9235-5a0d06d32f03': 5.6, // 5 Letter Unhinged (18+)
  'b1b96d0e-5b1a-403e-80be-88f3d2bae873': 11.5, // 11 Letter Extended
  '7f06b10e-d52a-4ae3-b77f-a7e9a7c5e5fb': 12,
  'b8c73f14-79ad-4495-9fd9-a4be65d5fcbc': 13,
  '3159552d-8c96-4bb5-aafa-ebf36aa5a2c2': 14,
  'fef67eba-96db-4f5e-8b25-81487a1dbc9d': 15,
  '1ee2de50-072f-4718-b8ac-7663f3069f2e': 16,
  '80e197a9-0829-4074-8e85-a88e6e8b7ea0': 17,
  '425c96ab-beff-40ef-9774-feb6db135644': 18,
  '1d348c05-c51e-4ea3-a888-d4823436704f': 19,
  '6e66a620-8e17-4f75-aa0b-1c282aafb9d8': 20,
  '72215e5b-6638-4388-84bc-55dcd36c0e05': 21,
  'db526774-11da-47de-b410-5b47a4168db8': 22,
  'ab14511c-f2ac-4b16-a8ef-7cb8ed61a2cc': 23,
  '3d3ff93b-65c1-4d36-902e-3a889c71ac86': 999, // 12 - 23 Bundle
};

const MARKETPLACE_THEME_SORT_ORDER: { [key: string]: number } = {
  'eea2ee39-7ff5-4cfc-906b-608d01555afa': 1,
  'c42e21b8-e3e2-487b-9307-698063f29dcd': 2,
  'db984ab5-f0a9-43a9-9800-702150de76f5': 3,
  '8642cdb8-7f8e-4c58-be01-3f9d5362326d': 4,
  '4085cec0-6c84-4732-b70c-a80938afe0a5': 5,
  'a0144a0f-6867-4140-a520-f64375f35990': 6,
  '91d60b4a-3dfa-4c90-8992-fae1e2bed0c9': 7,
  '7855a094-b1df-49c5-abf0-622e651df69a': 8,
  '49a35b50-db84-4854-847e-e9610874f878': 9,
  'c58ed56e-3891-44c6-b195-b9d1c8bbe980': 10,
  '147ed2fa-7a53-45f1-8721-60e2705dcda2': 11,
  '0f291c62-c811-436d-96cc-cf92a8f240e5': 12,
};

function getMarketplaceSortOrder(item: any): number {
  if (item.type === 'WORDLE_WORD_PACK') {
    return 1000 + (MARKETPLACE_WORD_PACK_SORT_ORDER[item.id] ?? 500);
  }

  if (item.type === 'THEME') {
    return 2000 + (MARKETPLACE_THEME_SORT_ORDER[item.id] ?? 500);
  }

  return 9000;
}

function ShoppingCartIcon(props) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="8" cy="21" r="1" />
      <circle cx="19" cy="21" r="1" />
      <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
    </svg>
  )
}

function Spinner() {
  return (
    <div role="status">
        <svg aria-hidden="true" class="inline w-8 h-8 text-gray-200 animate-spin dark:text-gray-600 fill-gray-600 dark:fill-gray-300" viewBox="0 0 100 101" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M100 50.5908C100 78.2051 77.6142 100.591 50 100.591C22.3858 100.591 0 78.2051 0 50.5908C0 22.9766 22.3858 0.59082 50 0.59082C77.6142 0.59082 100 22.9766 100 50.5908ZM9.08144 50.5908C9.08144 73.1895 27.4013 91.5094 50 91.5094C72.5987 91.5094 90.9186 73.1895 90.9186 50.5908C90.9186 27.9921 72.5987 9.67226 50 9.67226C27.4013 9.67226 9.08144 27.9921 9.08144 50.5908Z" fill="currentColor"/>
            <path d="M93.9676 39.0409C96.393 38.4038 97.8624 35.9116 97.0079 33.5539C95.2932 28.8227 92.871 24.3692 89.8167 20.348C85.8452 15.1192 80.8826 10.7238 75.2124 7.41289C69.5422 4.10194 63.2754 1.94025 56.7698 1.05124C51.7666 0.367541 46.6976 0.446843 41.7345 1.27873C39.2613 1.69328 37.813 4.19778 38.4501 6.62326C39.0873 9.04874 41.5694 10.4717 44.0505 10.1071C47.8511 9.54855 51.7191 9.52689 55.5402 10.0491C60.8642 10.7766 65.9928 12.5457 70.6331 15.2552C75.2735 17.9648 79.3347 21.5619 82.5849 25.841C84.9175 28.9121 86.7997 32.2913 88.1811 35.8758C89.083 38.2158 91.5421 39.6781 93.9676 39.0409Z" fill="currentFill"/>
        </svg>
        <span className="sr-only">Loading...</span>
    </div>
  );
}

function MarketplaceSection({
  title,
  items,
  renderItem,
}: {
  title: string;
  items: any[];
  renderItem: (item: any) => React.ReactNode;
}) {
  if (items.length === 0) return null;

  return (
    <section className="mb-10">
      <h2 className="mb-4 text-3xl font-heading">{title}</h2>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-4">
        {items.map(renderItem)}
      </div>
    </section>
  );
}

export default function AllItemsMarketplacePage() {
  //getAppInsights().trackPageView({ name: 'All Items Marketplace' });
  const [ minCoinPrice, setMinCoinPrice ] = useState(0);
  const [ maxCoinPrice, setMaxCoinPrice ] = useState(1000000);
  const [ gameFilter, setGameFilter ] = useState('WORDLE');
  //ALL
  const [ itemTypeFilter, setItemTypeFilter ] = useState('ALL');
  //ALL
  const [ showPurchased, setShowPurchased ] = useState(true);
  const [ showUnavailable, setShowUnavailable ] = useState(false);
  const [ itemsInCart, addItemToCart ] = useState([] as string[]);
  const [ alertTitle, setAlertTitle ] = useState('');
  const [ alertText, setAlertText ] = useState('');
  const [ isProcessingOrder, setIsProcessingOrder] = useState(false);
  const { data: myAccount, error: myAccountError, isLoadingMyAccount } = useGetMyAccountQuery();
  const { subscriptionKey } = useMarketplaceAccess();
  const { data: storeItems, error: storeItemsError, isLoading: isLoadingStoreItems } = useGetStoreItemsQuery({
    minCoinPrice,
    maxCoinPrice,
    gameFilter,
    itemTypeFilter,
    showPurchased,
    showUnavailable
  });
  const [ purchaseItemsWithCoins ] = usePurchaseItemsWithCoinsMutation();
  const [ createItemCheckoutSession] = useCreateItemCheckoutSessionMutation();
  const handleStripePurchase = async (itemId: string) => {
    try {
      const result = await createItemCheckoutSession({
        itemId,
      }).unwrap();

      if (result?.data?.checkoutUrl) {
        window.location.href = result.data.checkoutUrl;
      }
    } catch (error) {
      console.error('Failed to create Stripe checkout session', error);
    }
  };
  const basketSubTotal = !isLoadingStoreItems && storeItems ? storeItems?.data.filter(item => itemsInCart.includes(item.id)).reduce((acc: number, item: any) => acc + item.coinPrice, 0) : 0
  const hasEnoughCoins = myAccount?.data?.ledger?.coinBalance && myAccount?.data?.ledger?.coinBalance >= basketSubTotal;

  const marketplaceItems = [...(storeItems?.data || [])].sort(
    (a, b) => getMarketplaceSortOrder(a) - getMarketplaceSortOrder(b)
  );

  const themeItems = marketplaceItems.filter((item) => item.type === 'THEME');
  const wordPackItems = marketplaceItems.filter(
    (item) => item.type === 'WORDLE_WORD_PACK' || item.type === 'WORD_PACK'
  );
  const gameModeItems = marketplaceItems.filter((item) => item.type === 'GAME_MODE');
  const otherItems = marketplaceItems.filter(
    (item) =>
      !['THEME', 'WORD_PACK', 'WORDLE_WORD_PACK', 'GAME_MODE'].includes(item.type)
  );

  const renderProduct = (item: any) => {
  const isStripeOnly = item.purchasableWithMoney && !item.purchasableWithCoins;
  const isCashPrice = isStripeOnly;

  return (
    <Product
      key={item.id}
      itemId={item.id}
      name={item.name}
      type={item.type}
      description={item.description}
      price={String(isCashPrice ? item.realPrice : item.coinPrice)}
      isCashPrice={isCashPrice}
      stripeOnly={isStripeOnly}
      isPurchased={item.isPurchased}
      isUnlockedBySubscription={item.isUnlockedBySubscription}
      subItems={[]}
      addItemToCard={() => {
        if (!itemsInCart.includes(item.id)) {
          addItemToCart([...itemsInCart, item.id]);
        }
      }}
      removeItemFromCard={() => {
        addItemToCart(itemsInCart.filter((id) => id !== item.id));
      }}
      isInCart={itemsInCart.includes(item.id)}
      buyWithStripe={() => handleStripePurchase(item.id)}
      hasStripePrice={item.hasStripePrice}
      marketplaceImage={item.marketplaceImage}
    />
  );
};

  async function handleCheckoutWithCoins() {
    const itemsToCheckout = [...itemsInCart];
    setIsProcessingOrder(true);
    const { data: purchased } = await purchaseItemsWithCoins(itemsToCheckout);
    if (purchased?.status === 200 && purchased?.count === itemsToCheckout.length) {
      addItemToCart([]);
      setAlertTitle('Whoo! 🎉');
      setAlertText('Items purchased');
      setIsProcessingOrder(false);
      return;
    }
    setAlertTitle('Oops! 😢');
    setAlertText('Failed to purchase some or all items');
    setIsProcessingOrder(false);
  }

  if (isLoadingStoreItems || isLoadingMyAccount) return <Loading />;

  return (
    <div className="flex min-h-screen w-full flex-col bg-bg text-text dark:bg-darkBg dark:text-darkText">
      <NavBar
        links={[
          { href: "/games", text: "Games" },
          { href: "/leaderboard", text: "Leaderboard" },
          { href: "/marketplace", text: "Marketplace" },
          { href: "/achievements", text: "Achievements" },
          { href: "/teams", text: "Teams" },
        ]}
      />

      <Header
        showLogo={false}
        heroText="Marketplace"
        className="min-h-[10dvh] inset-0 flex w-full flex-col items-center justify-center bg-bg text-text dark:bg-darkBg dark:text-darkText bg-[linear-gradient(to_right,#80808033_1px,transparent_1px),linear-gradient(to_bottom,#80808033_1px,transparent_1px)] bg-[size:70px_70px]"
      />

      <AlertDialog open={!!(alertTitle && alertText)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{alertTitle}</AlertDialogTitle>
            <AlertDialogDescription>{alertText}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction
              onClick={() => {
                setAlertTitle("");
                setAlertText("");
              }}
            >
              Close
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Sheet>
        <SheetTrigger asChild>
          <Button className="fixed right-24 top-20" variant="default">
            <ShoppingCartIcon className="h-6 w-6" />
            {itemsInCart.length > 0 ? `(${itemsInCart.length})` : ""}
          </Button>
        </SheetTrigger>

        <SheetContent className="bg-bg text-text dark:bg-darkBg dark:text-darkText">
          <SheetHeader>
            <SheetTitle>Basket</SheetTitle>
            <SheetDescription>
              {itemsInCart.length === 0 && "Your basket is empty"}
              {itemsInCart.length > 0 &&
                `Basket total: ${basketSubTotal} coins`}
            </SheetDescription>
          </SheetHeader>

          {!isProcessingOrder && !isLoadingStoreItems && itemsInCart.length > 0 && (
            <>
              <Separator className="mt-2" />
              <SheetFooter className="pt-4">
                <Button onClick={() => addItemToCart([])}>
                  Clear basket
                </Button>
                <Button
                  disabled={!hasEnoughCoins}
                  onClick={() => handleCheckoutWithCoins()}
                >
                  {hasEnoughCoins ? "Checkout with Coins" : "Not enough coins"}
                </Button>
              </SheetFooter>
            </>
          )}

          {isProcessingOrder && (
            <div className="flex items-center justify-center">
              <Spinner />
            </div>
          )}

          <div className="grid gap-4 py-4">
            <Separator />
            {!isProcessingOrder &&
              !isLoadingStoreItems &&
              itemsInCart.map((id, index) => {
                const cartItem = storeItems?.data.find((item) => item.id === id);

                return (
                  <div key={index} className="flex items-center justify-between">
                    <div>
                      <h3 className="text-lg font-semibold">
                        {cartItem?.name}
                      </h3>
                      <p className="text-sm">{cartItem?.coinPrice} coins</p>
                    </div>

                    <Button
                      variant="default"
                      onClick={() =>
                        addItemToCart(
                          itemsInCart.filter((currId) => currId !== id)
                        )
                      }
                    >
                      Remove
                    </Button>
                  </div>
                );
              })}
          </div>
        </SheetContent>
      </Sheet>

      <Sheet>
        <SheetTrigger asChild>
          <Button
            className="fixed right-5 top-20"
            variant="default"
            aria-label="Open marketplace filters"
          >
            <FilterIcon className="h-6 w-6" />
          </Button>
        </SheetTrigger>

        <SheetContent className="bg-bg text-text dark:bg-darkBg dark:text-darkText">
          <SheetHeader>
            <SheetTitle>Filter</SheetTitle>
            <SheetDescription />
          </SheetHeader>

          <div className="grid gap-4 py-4">
            <Separator />

            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="gameFilter" className="text-right">
                Games
              </Label>

              <RadioGroup
                defaultValue="WORDLE"
                value={gameFilter}
                onValueChange={(value) => setGameFilter(value)}
              >
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="WORDLE" id="WORDLE" />
                  <Label htmlFor="WORDLE">Wordle</Label>
                </div>
              </RadioGroup>
            </div>

            <Separator />

            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="itemTypeFilter" className="text-right">
                Item Types
              </Label>

              <RadioGroup
                defaultValue="ALL"
                value={itemTypeFilter}
                onValueChange={(value) => setItemTypeFilter(value)}
              >
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="ALL" id="ALL_ITEMS" />
                  <Label htmlFor="ALL_ITEMS">All</Label>
                </div>

                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="WORD_PACK" id="WORD_PACK" />
                  <Label htmlFor="WORD_PACK">Word Packs</Label>
                </div>

                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="THEME" id="THEME" />
                  <Label htmlFor="THEME">Themes</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="GAME_MODE" id="GAME_MODE" />
                  <Label htmlFor="GAME_MODE">Game Modes</Label>
                </div>
              </RadioGroup>
            </div>

            <Separator />

            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="showPurchased" className="text-right">
                Show purchased
              </Label>
              <Switch
                checked={showPurchased}
                onCheckedChange={(checked) => setShowPurchased(checked)}
              />

              <Label htmlFor="showUnavailable" className="text-right">
                Show unavailable
              </Label>
              <Switch
                checked={showUnavailable}
                onCheckedChange={(checked) => setShowUnavailable(checked)}
              />
            </div>

            <Separator />
          </div>
        </SheetContent>
      </Sheet>

      <main className="flex-1 bg-bg text-text dark:bg-darkBg dark:text-darkText">
        <div className="p-8">
          {storeItems?.data.length === 0 && (
            <div className="text-center text-xl">
              No marketplace items found.
              <br />
              Check back soon for new items.
            </div>
          )}
          <MarketplaceSection
            title="Word Packs"
            items={wordPackItems}
            renderItem={renderProduct}
          />
          
          <MarketplaceSection
            title="Premium Themes"
            items={themeItems}
            renderItem={renderProduct}
          />

          <MarketplaceSection
            title="Game Modes"
            items={gameModeItems}
            renderItem={renderProduct}
          />

          <MarketplaceSection
            title="Other Items"
            items={otherItems}
            renderItem={renderProduct}
          />
        </div>
      </main>

      <Footer />
    </div>
  );
}
