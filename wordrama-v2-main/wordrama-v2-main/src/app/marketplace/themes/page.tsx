  "use client"
  import { useState } from 'react';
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
  import { useMarketplaceAccess } from "@/lib/useMarketplaceAccess";

  // 2026 Fall/Winter Holiday Collection
  // Stripe-only purchases, independent of subscriptions.
  const HOLIDAY_BUNDLE_ID =
    'd9730def-c114-405d-9395-9dd1345de763';

  const HOLIDAY_THEME_IDS = [
    '1372a7b8-9445-437d-8852-1f4bcb7366c9', // Haunted Hollow
    'a5b473b5-5c42-4073-aa8f-f17c762f37db', // Pumpkin Fright
    '43af0984-2268-4ab6-93e3-7e5299d63657', // Harvest Hearth
    '8ceef83c-50aa-44af-bc4f-8769e681d0e7', // Evergreen Noel
    '92627593-4806-40fd-a664-37bf93912e95', // Winter Wonderland
    'b42950a2-c2ce-4a75-9fcf-110335c464af', // Festival of Lights
    'f13e3c3d-6b78-48c0-91ab-da28e1d27314', // Umoja
  ];

  const HOLIDAY_PRODUCT_IDS = new Set([
    HOLIDAY_BUNDLE_ID,
    ...HOLIDAY_THEME_IDS,
  ]);

  const MARKETPLACE_THEME_SORT_ORDER: { [key: string]: number } = {
    'eea2ee39-7ff5-4cfc-906b-608d01555afa': 1, // Cyberpunk
    'c42e21b8-e3e2-487b-9307-698063f29dcd': 2, // Miami Vice
    'db984ab5-f0a9-43a9-9800-702150de76f5': 3, // Galaxy
    '8642cdb8-7f8e-4c58-be01-3f9d5362326d': 4, // Ice
    '4085cec0-6c84-4732-b70c-a80938afe0a5': 5, // Lava
    'a0144a0f-6867-4140-a520-f64375f35990': 6, // Forest
    '91d60b4a-3dfa-4c90-8992-fae1e2bed0c9': 7, // Cabin
    '7855a094-b1df-49c5-abf0-622e651df69a': 8, // Pirate
    '49a35b50-db84-4854-847e-e9610874f878': 9, // Arcade
    'c58ed56e-3891-44c6-b195-b9d1c8bbe980': 10, // Synthwave
    '147ed2fa-7a53-45f1-8721-60e2705dcda2': 11, // Empire
    '0f291c62-c811-436d-96cc-cf92a8f240e5': 12, // Matrix
    '6cf35211-6a7c-4df0-91e8-90d875f40701': 13, // Valentine's Day
    '6cf35211-6a7c-4df0-91e8-90d875f40702': 14, // St. Patrick's Day

    // Fall/Winter Holiday Collection
    'd9730def-c114-405d-9395-9dd1345de763': 0,
    '1372a7b8-9445-437d-8852-1f4bcb7366c9': 13,
    'a5b473b5-5c42-4073-aa8f-f17c762f37db': 14,
    '43af0984-2268-4ab6-93e3-7e5299d63657': 15,
    '8ceef83c-50aa-44af-bc4f-8769e681d0e7': 16,
    '92627593-4806-40fd-a664-37bf93912e95': 17,
    'b42950a2-c2ce-4a75-9fcf-110335c464af': 18,
    'f13e3c3d-6b78-48c0-91ab-da28e1d27314': 19,
  };

  function getMarketplaceSortOrder(item: any): number {
    return MARKETPLACE_THEME_SORT_ORDER[item.id] ?? 999;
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

  export default function WordsMarketplacePage() {
    //getAppInsights().trackPageView({ name: 'Marketplace - Words' });
    const [ minCoinPrice, setMinCoinPrice ] = useState(0);
    const [ maxCoinPrice, setMaxCoinPrice ] = useState(1000000);
    const [ gameFilter, setGameFilter ] = useState('ALL');
    const [itemTypeFilter, setItemTypeFilter] = useState('THEME');
    const [ showPurchased, setShowPurchased ] = useState(true);
    const [ showUnavailable, setShowUnavailable ] = useState(true);
    const [showHolidayBundleContents, setShowHolidayBundleContents] = useState(false);
    const [ itemsInCart, addItemToCart ] = useState([] as string[]);
    const [ alertTitle, setAlertTitle ] = useState('');
    const [ alertText, setAlertText ] = useState('');
    const [ isProcessingOrder, setIsProcessingOrder] = useState(false);
    const { data: myAccount, error: myAccountError, isLoadingMyAccount } = useGetMyAccountQuery();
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
    const { subscriptionKey } = useMarketplaceAccess();

    const ownsHolidayBundle = Boolean(
      storeItems?.data?.some(
        (item) => item.id === HOLIDAY_BUNDLE_ID && item.isPurchased
      )
    );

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
          heroText="Premium Themes"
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

              {ownsHolidayBundle && (
                <div className="flex items-center justify-between gap-4">
                  <Label htmlFor="showHolidayBundleContents">
                    Show bundle themes
                  </Label>
                  <Switch
                    id="showHolidayBundleContents"
                    checked={showHolidayBundleContents}
                    onCheckedChange={setShowHolidayBundleContents}
                  />
                </div>
              )}

              <Separator />
            </div>
          </SheetContent>
        </Sheet>

        <main className="flex-1 bg-bg text-text dark:bg-darkBg dark:text-darkText">
          <div className="p-8">
            {storeItems?.data.length === 0 && (
              <div className="text-center text-xl">
                No premium themes are currently available.
                <br />
                Check back soon for new items.
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-4">
              {[...(storeItems?.data || [])]
                .filter((item) => {
                  // When the complete holiday collection is owned,
                  // hide its seven individual products by default.
                  // Players can reveal them using the filter toggle.
                  if (
                    ownsHolidayBundle &&
                    !showHolidayBundleContents &&
                    HOLIDAY_THEME_IDS.includes(item.id)
                  ) {
                    return false;
                  }

                  return true;
                })
                .sort(
                  (a, b) =>
                    getMarketplaceSortOrder(a) - getMarketplaceSortOrder(b)
                )
                .map((item) => {
                  const isHolidayProduct = HOLIDAY_PRODUCT_IDS.has(item.id);
                  const isCashPrice = isHolidayProduct;

                  const isWordPack = item.type === "WORD_PACK";

                  const isLockedBySubscription =
                    isWordPack && !item.isPurchased && subscriptionKey === "FREE";

                  const price = isCashPrice ? item.realPrice : item.coinPrice;

                  return (
                    <Product
                      key={item.id}
                      itemId={item.id}
                      name={item.name}
                      type={item.type}
                      description={item.description}
                      price={String(price)}
                      isCashPrice={isCashPrice}
                      stripeOnly={isHolidayProduct}
                      isComingSoon={isHolidayProduct && item.discontinued}
                      isPurchased={item.isPurchased}
                      isUnlockedBySubscription={item.isUnlockedBySubscription}
                      subItems={[]}
                      isInCart={itemsInCart.includes(item.id)}
                      isLocked={isLockedBySubscription}
                      addItemToCard={() => {
                        if (!itemsInCart.includes(item.id)) {
                          addItemToCart([...itemsInCart, item.id]);
                        }
                      }}
                      removeItemFromCard={() => {
                        addItemToCart(
                          itemsInCart.filter((id) => id !== item.id)
                        );
                      }}
                      buyWithStripe={() => handleStripePurchase(item.id)}
                      hasStripePrice={item.hasStripePrice}
                      marketplaceImage={item.marketplaceImage}
                    />
                  );
                })}
            </div>
          </div>
        </main>

        <Footer />
      </div>
    );
}
