"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BanknoteIcon,
  CheckCircle2Icon,
  CreditCardIcon,
  LockKeyholeIcon,
  MinusIcon,
  PackageIcon,
  PlusIcon,
  ReceiptTextIcon,
  SearchIcon,
  ScanBarcodeIcon,
  StoreIcon,
  Trash2Icon,
  UserPlusIcon,
  UserRoundIcon,
  WalletCardsIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { SaleWorkspaceData } from "@/lib/pos/pos-service";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";

type Product = SaleWorkspaceData["products"][number];
type PaymentMethodValue = SaleWorkspaceData["paymentMethods"][number]["method"];
type CustomerTypeValue = "REGULAR" | "VIP";

type CartLine = {
  inventoryItemId: string;
  productId: string;
  name: string;
  sku: string;
  barcode: string | null;
  price: string;
  priceValue: number;
  stock: number;
  quantity: number;
};

type LastCompletedReceipt = {
  id: string;
  locationId: string;
  receiptNumber: string;
  total: string;
  change: string;
};

const paymentIcons: Record<PaymentMethodValue, React.ComponentType> = {
  CASH: BanknoteIcon,
  GCASH: WalletCardsIcon,
  MAYA: WalletCardsIcon,
  CARD: CreditCardIcon,
  BANK_TRANSFER: CreditCardIcon,
};

const defaultPaymentMethod: PaymentMethodValue = "CASH";

const pesoFormatter = new Intl.NumberFormat("en-PH", {
  maximumFractionDigits: 0,
});

function formatPhp(value: number) {
  return `PHP ${pesoFormatter.format(value)}`;
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "The register action failed.";
}

function getReceiptHref(receipt: LastCompletedReceipt) {
  const location = encodeURIComponent(receipt.locationId);
  const receiptId = encodeURIComponent(receipt.id);

  return `/sales?location=${location}&receipt=${receiptId}`;
}

function normalizeLookup(value: string | null | undefined) {
  return value?.trim().toLowerCase() ?? "";
}

function getProductSearchScore(product: Product, term: string) {
  const normalizedTerm = normalizeLookup(term);

  if (!normalizedTerm) {
    return product.stock > 0 ? 0 : 20;
  }

  const barcode = normalizeLookup(product.barcode);
  const sku = normalizeLookup(product.sku);
  const name = normalizeLookup(product.name);
  const category = normalizeLookup(product.category);
  const brand = normalizeLookup(product.brand);

  if (barcode && barcode === normalizedTerm) {
    return 0;
  }

  if (sku === normalizedTerm) {
    return 1;
  }

  if (barcode && barcode.startsWith(normalizedTerm)) {
    return 2;
  }

  if (sku.startsWith(normalizedTerm)) {
    return 3;
  }

  if (name === normalizedTerm) {
    return 4;
  }

  if (name.startsWith(normalizedTerm)) {
    return 5;
  }

  if (name.includes(normalizedTerm)) {
    return 6;
  }

  if (category.includes(normalizedTerm) || brand.includes(normalizedTerm)) {
    return 7;
  }

  return null;
}

export function RegisterSaleWorkspace() {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const saleContextQuery = useQuery(trpc.pos.saleContext.queryOptions(undefined));
  const data = saleContextQuery.data;

  const [search, setSearch] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerEmail, setNewCustomerEmail] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [newCustomerType, setNewCustomerType] =
    useState<CustomerTypeValue>("REGULAR");
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [selectedRegisterId, setSelectedRegisterId] = useState("");
  const [openingCash, setOpeningCash] = useState("3000");
  const [countedCash, setCountedCash] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethodValue>(defaultPaymentMethod);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [lastCompletedReceipt, setLastCompletedReceipt] =
    useState<LastCompletedReceipt | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const openRegisterMutation = useMutation(
    trpc.pos.openRegister.mutationOptions({
      onSuccess: async (result) => {
        setSelectedSessionId(result.id);
        setStatusMessage(
          result.reused
            ? `${result.registerName} is already open.`
            : `${result.registerName} opened.`
        );
        setErrorMessage(null);
        await queryClient.invalidateQueries();
        router.refresh();
      },
      onError: (error) => {
        setStatusMessage(null);
        setErrorMessage(getErrorMessage(error));
      },
    })
  );

  const closeRegisterMutation = useMutation(
    trpc.pos.closeRegister.mutationOptions({
      onSuccess: async (result) => {
        setSelectedSessionId("");
        setCountedCash("");
        setStatusMessage(
          `${result.registerName} reconciled. Difference ${result.cashDifference}.`
        );
        setErrorMessage(null);
        await queryClient.invalidateQueries();
        router.refresh();
      },
      onError: (error) => {
        setStatusMessage(null);
        setErrorMessage(getErrorMessage(error));
      },
    })
  );

  const completeSaleMutation = useMutation(
    trpc.pos.completeSale.mutationOptions({
      onSuccess: async (result) => {
        const receipt = {
          id: result.id,
          locationId: result.locationId,
          receiptNumber: result.receiptNumber,
          total: result.total,
          change: result.change,
        };

        setCart([]);
        setPaymentAmount("");
        setReferenceNo("");
        setSelectedCustomerId("");
        setCustomerSearch("");
        setLastCompletedReceipt(receipt);
        setStatusMessage(`${result.receiptNumber} completed for ${result.total}.`);
        setErrorMessage(null);
        const loyaltyDetail =
          result.customerName && result.loyaltyPointsEarned > 0
            ? ` ${result.customerName} earned ${result.loyaltyPointsEarned} points.`
            : "";
        toast.success(`${result.receiptNumber} completed`, {
          description: `${result.total} paid. Change ${result.change}.${loyaltyDetail}`,
          action: {
            label: "Open Receipt",
            onClick: () => router.push(getReceiptHref(receipt)),
          },
        });
        await queryClient.invalidateQueries();
        router.refresh();
      },
      onError: (error) => {
        const message = getErrorMessage(error);

        setStatusMessage(null);
        setErrorMessage(message);
        toast.error("Sale was not completed", {
          description: message,
        });
      },
    })
  );
  const createCustomerMutation = useMutation(
    trpc.customers.create.mutationOptions({
      onSuccess: async (result) => {
        setSelectedCustomerId(result.id);
        setCustomerSearch(result.name);
        setNewCustomerName("");
        setNewCustomerEmail("");
        setNewCustomerPhone("");
        setNewCustomerType("REGULAR");
        setStatusMessage(`${result.name} attached to this sale.`);
        setErrorMessage(null);
        toast.success("Customer created", {
          description: `${result.name} is attached to this sale.`,
        });
        await queryClient.invalidateQueries();
        router.refresh();
      },
      onError: (error) => {
        const message = getErrorMessage(error);

        setStatusMessage(null);
        setErrorMessage(message);
        toast.error("Customer was not created", {
          description: message,
        });
      },
    })
  );

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!data) {
      return [];
    }

    if (!term) {
      return [...data.products].sort(
        (left, right) =>
          Number(right.stock > 0) - Number(left.stock > 0) ||
          left.name.localeCompare(right.name)
      );
    }

    return data.products
      .map((product) => ({
        product,
        score: getProductSearchScore(product, term),
      }))
      .filter(
        (result): result is { product: Product; score: number } =>
          result.score !== null
      )
      .sort(
        (left, right) =>
          left.score - right.score ||
          Number(right.product.stock > 0) - Number(left.product.stock > 0) ||
          left.product.name.localeCompare(right.product.name)
      )
      .map((result) => result.product);
  }, [data, search]);

  const cartQuantityByInventoryItemId = useMemo(() => {
    return new Map(
      cart.map((item) => [item.inventoryItemId, item.quantity] as const)
    );
  }, [cart]);
  const subtotal = useMemo(
    () =>
      cart.reduce(
        (sum, item) => sum + Math.round(item.priceValue * 100) * item.quantity,
        0
      ) / 100,
    [cart]
  );
  const filteredCustomers = useMemo(() => {
    const term = customerSearch.trim().toLowerCase();

    if (!data) {
      return [];
    }

    if (!term) {
      return data.customers;
    }

    return data.customers.filter((customer) =>
      [
        customer.name,
        customer.email,
        customer.phone,
        customer.customerType,
        customer.contactLine,
      ]
        .filter(Boolean)
        .some((value) => value?.toLowerCase().includes(term))
    );
  }, [customerSearch, data]);
  const amountDue = formatPhp(subtotal);
  const tenderedAmount = Number(paymentAmount || subtotal.toFixed(2));
  const changeAmount = Math.max(0, tenderedAmount - subtotal);
  const activeSessions =
    data?.registers.filter((register) => register.activeSession) ?? [];
  const activeSessionIds = activeSessions
    .map((register) => register.activeSession?.id)
    .filter((id): id is string => Boolean(id));
  const effectiveSessionId =
    selectedSessionId && activeSessionIds.includes(selectedSessionId)
      ? selectedSessionId
      : activeSessionIds[0] ?? "";
  const effectiveRegisterId = selectedRegisterId || (data?.registers[0]?.id ?? "");
  const selectedRegister =
    data?.registers.find((register) => register.id === effectiveRegisterId) ??
    data?.registers[0] ??
    null;
  const selectedActiveRegister =
    activeSessions.find(
      (register) => register.activeSession?.id === effectiveSessionId
    ) ??
    activeSessions[0] ??
    null;
  const selectedActiveSession = selectedActiveRegister?.activeSession ?? null;
  const selectedCustomer =
    data?.customers.find((customer) => customer.id === selectedCustomerId) ?? null;
  const countedCashAmount = Number(
    countedCash || selectedActiveSession?.expectedCashValue.toFixed(2) || 0
  );
  const cashDifference = selectedActiveSession
    ? countedCashAmount - selectedActiveSession.expectedCashValue
    : 0;
  const canCompleteSale =
    cart.length > 0 &&
    effectiveSessionId.length > 0 &&
    subtotal > 0 &&
    !completeSaleMutation.isPending;
  const canCloseRegister =
    effectiveSessionId.length > 0 &&
    cart.length === 0 &&
    Number.isFinite(countedCashAmount) &&
    !closeRegisterMutation.isPending;
  const canCreateCustomer =
    newCustomerName.trim().length >= 2 &&
    (newCustomerEmail.trim().length > 0 || newCustomerPhone.trim().length >= 5) &&
    !createCustomerMutation.isPending;

  function getAvailableQuantity(product: Product) {
    return Math.max(
      0,
      product.stock -
        (cartQuantityByInventoryItemId.get(product.inventoryItemId) ?? 0)
    );
  }

  function addProduct(product: Product, source: "scan" | "click" = "click") {
    const currentQuantity =
      cartQuantityByInventoryItemId.get(product.inventoryItemId) ?? 0;
    const availableQuantity = product.stock - currentQuantity;

    if (availableQuantity < 1) {
      setStatusMessage(null);
      setErrorMessage(`${product.name} has no remaining stock for this cart.`);
      return false;
    }

    setLastCompletedReceipt(null);
    setCart((currentCart) => {
      const existing = currentCart.find(
        (item) => item.inventoryItemId === product.inventoryItemId
      );

      if (existing) {
        return currentCart.map((item) =>
          item.inventoryItemId === product.inventoryItemId
            ? {
                ...item,
                quantity: Math.min(item.stock, item.quantity + 1),
              }
            : item
        );
      }

      return [
        ...currentCart,
        {
          inventoryItemId: product.inventoryItemId,
          productId: product.productId,
          name: product.name,
          sku: product.sku,
          barcode: product.barcode,
          price: product.price,
          priceValue: product.priceValue,
          stock: product.stock,
          quantity: 1,
        },
      ];
    });
    setStatusMessage(
      source === "scan"
        ? `${product.name} added from barcode lookup.`
        : `${product.name} added.`
    );
    setErrorMessage(null);
    return true;
  }

  function updateQuantity(inventoryItemId: string, quantity: number) {
    setCart((currentCart) =>
      currentCart
        .map((item) =>
          item.inventoryItemId === inventoryItemId
            ? { ...item, quantity: Math.min(item.stock, Math.max(0, quantity)) }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  }

  async function handleOpenRegister() {
    if (!selectedRegister) {
      return;
    }

    await openRegisterMutation.mutateAsync({
      registerId: selectedRegister.id,
      openingCash: Number(openingCash || 0),
    });
  }

  async function handleCloseRegister() {
    if (!canCloseRegister) {
      return;
    }

    await closeRegisterMutation.mutateAsync({
      registerSessionId: effectiveSessionId,
      countedCash: countedCashAmount,
    });
  }

  async function handleCreateCustomer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canCreateCustomer) {
      return;
    }

    await createCustomerMutation.mutateAsync({
      name: newCustomerName,
      email: newCustomerEmail.trim() || null,
      phone: newCustomerPhone.trim() || null,
      address: null,
      customerType: newCustomerType,
    });
  }

  function handleProductLookup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!data) {
      return;
    }

    const term = search.trim();
    const normalizedTerm = normalizeLookup(term);

    if (!normalizedTerm) {
      return;
    }

    const exactMatches = data.products.filter(
      (product) =>
        normalizeLookup(product.barcode) === normalizedTerm ||
        normalizeLookup(product.sku) === normalizedTerm
    );
    const exactAvailableMatches = exactMatches.filter(
      (product) => getAvailableQuantity(product) > 0
    );

    if (exactAvailableMatches.length === 1) {
      if (addProduct(exactAvailableMatches[0], "scan")) {
        setSearch("");
      }

      return;
    }

    if (exactMatches.length > 0 && exactAvailableMatches.length === 0) {
      setStatusMessage(null);
      setErrorMessage(`${exactMatches[0].name} is out of stock for this cart.`);
      return;
    }

    const availableMatches = filteredProducts.filter(
      (product) => getAvailableQuantity(product) > 0
    );

    if (availableMatches.length === 1) {
      if (addProduct(availableMatches[0], "scan")) {
        setSearch("");
      }

      return;
    }

    setStatusMessage(null);
    setErrorMessage(
      availableMatches.length > 1
        ? `${availableMatches.length} products match ${term}. Select one from the grid.`
        : `No available product matches ${term}.`
    );
  }

  async function handleCompleteSale() {
    if (!canCompleteSale) {
      return;
    }

    await completeSaleMutation.mutateAsync({
      registerSessionId: effectiveSessionId,
      customerId: selectedCustomer?.id ?? null,
      payment: {
        method: paymentMethod,
        amount: tenderedAmount,
        referenceNo: referenceNo || null,
      },
      items: cart.map((item) => ({
        inventoryItemId: item.inventoryItemId,
        quantity: item.quantity,
      })),
    });
  }

  if (saleContextQuery.isPending) {
    return (
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Register</CardTitle>
          <CardDescription>Loading current register data.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-32 rounded-lg bg-muted" />
        </CardContent>
      </Card>
    );
  }

  if (saleContextQuery.isError || !data) {
    return (
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Register Unavailable</CardTitle>
          <CardDescription>{getErrorMessage(saleContextQuery.error)}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_26rem]">
      <div className="flex flex-col gap-4">
        <Card className="rounded-lg">
          <CardHeader>
            <CardTitle>Session</CardTitle>
            <CardDescription>{data.location.name}</CardDescription>
            <CardAction>
              <Badge variant={effectiveSessionId ? "default" : "outline"}>
                {effectiveSessionId ? "Open" : "Closed"}
              </Badge>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {activeSessions.length > 0 ? (
              <ToggleGroup
                value={effectiveSessionId ? [effectiveSessionId] : []}
                onValueChange={(value) => setSelectedSessionId(value[0] ?? "")}
                variant="outline"
                spacing={2}
                className="grid w-full gap-2 sm:grid-cols-2"
              >
                {activeSessions.map((register) => (
                  <ToggleGroupItem
                    key={register.activeSession?.id}
                    value={register.activeSession?.id ?? register.id}
                    className="h-auto w-full justify-start px-3 py-2"
                  >
                    <StoreIcon data-icon="inline-start" />
                    <span className="truncate">
                      {register.name} - {register.activeSession?.expectedCash}
                    </span>
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            ) : (
              <div className="rounded-lg border p-3 text-sm text-muted-foreground">
                No register is open at this location.
              </div>
            )}

            <div className="grid gap-3 lg:grid-cols-[1fr_8rem_auto] lg:items-end">
              <div className="flex flex-col gap-2">
                <div className="text-sm font-medium">Register</div>
                <ToggleGroup
                  value={effectiveRegisterId ? [effectiveRegisterId] : []}
                  onValueChange={(value) => setSelectedRegisterId(value[0] ?? "")}
                  variant="outline"
                  spacing={2}
                  className="grid w-full gap-2 sm:grid-cols-3"
                >
                  {data.registers.map((register) => (
                    <ToggleGroupItem
                      key={register.id}
                      value={register.id}
                      className="w-full justify-start"
                    >
                      {register.name}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium" htmlFor="opening-cash">
                  Opening cash
                </label>
                <Input
                  id="opening-cash"
                  type="number"
                  min="0"
                  inputMode="decimal"
                  value={openingCash}
                  onChange={(event) => setOpeningCash(event.target.value)}
                />
              </div>
              <Button
                onClick={handleOpenRegister}
                disabled={!selectedRegister || openRegisterMutation.isPending}
              >
                <StoreIcon data-icon="inline-start" />
                Open Register
              </Button>
            </div>

            {selectedActiveSession ? (
              <div className="grid gap-3 rounded-lg border p-3 lg:grid-cols-[1fr_8rem_auto] lg:items-end">
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="font-medium">
                    Close {selectedActiveRegister?.name}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    Opening {selectedActiveSession.openingCash} - Expected{" "}
                    {selectedActiveSession.expectedCash}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    Difference {formatPhp(cashDifference)}
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <label className="text-sm font-medium" htmlFor="counted-cash">
                    Counted cash
                  </label>
                  <Input
                    id="counted-cash"
                    type="number"
                    min="0"
                    inputMode="decimal"
                    value={countedCash}
                    placeholder={selectedActiveSession.expectedCashValue.toFixed(2)}
                    onChange={(event) => setCountedCash(event.target.value)}
                  />
                </div>
                <Button
                  variant="outline"
                  onClick={handleCloseRegister}
                  disabled={!canCloseRegister}
                >
                  <LockKeyholeIcon data-icon="inline-start" />
                  Close Register
                </Button>
                {cart.length > 0 ? (
                  <div className="text-sm text-muted-foreground lg:col-span-3">
                    Clear the cart before closing the register.
                  </div>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card className="rounded-lg">
          <CardHeader>
            <CardTitle>Products</CardTitle>
            <CardDescription>{filteredProducts.length} available SKUs</CardDescription>
            <CardAction>
              <div className="rounded-lg bg-muted p-2">
                <PackageIcon />
              </div>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <form
              className="grid gap-2 md:grid-cols-[1fr_auto]"
              onSubmit={handleProductLookup}
            >
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute left-2.5 top-2 text-muted-foreground" />
                <Input
                  className="pl-8"
                  placeholder="Barcode, SKU, product"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    if (errorMessage) {
                      setErrorMessage(null);
                    }
                  }}
                />
              </div>
              <Button
                type="submit"
                variant="outline"
                disabled={!search.trim()}
              >
                <ScanBarcodeIcon data-icon="inline-start" />
                Add Match
              </Button>
            </form>
            <div className="grid gap-2 md:grid-cols-2 2xl:grid-cols-3">
              {filteredProducts.length > 0 ? (
                filteredProducts.map((product) => {
                  const cartQuantity =
                    cartQuantityByInventoryItemId.get(product.inventoryItemId) ?? 0;
                  const availableQuantity = getAvailableQuantity(product);

                  return (
                    <button
                      key={product.inventoryItemId}
                      type="button"
                      className={cn(
                        "flex min-h-32 flex-col justify-between rounded-lg border p-3 text-left transition-colors hover:bg-muted",
                        availableQuantity < 1 && "cursor-not-allowed opacity-50"
                      )}
                      disabled={availableQuantity < 1}
                      onClick={() => addProduct(product)}
                    >
                      <div className="flex min-w-0 flex-col gap-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="truncate font-medium">
                              {product.name}
                            </div>
                            <div className="font-mono text-xs text-muted-foreground">
                              {product.sku}
                              {product.barcode ? ` / ${product.barcode}` : ""}
                            </div>
                          </div>
                          {cartQuantity > 0 ? (
                            <Badge variant="default">
                              {cartQuantity} in cart
                            </Badge>
                          ) : null}
                        </div>
                        <div className="truncate text-xs text-muted-foreground">
                          {product.category ?? "Uncategorized"}
                          {product.brand ? ` - ${product.brand}` : ""}
                        </div>
                      </div>
                      <div className="flex items-end justify-between gap-2">
                        <div className="font-medium tabular-nums">
                          {product.price}
                        </div>
                        <Badge
                          variant={
                            availableQuantity <= product.reorderLevel
                              ? "outline"
                              : "secondary"
                          }
                        >
                          {availableQuantity} available
                        </Badge>
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className="rounded-lg border p-4 md:col-span-2 2xl:col-span-3">
                  <div className="font-medium">No products found</div>
                  <div className="text-sm text-muted-foreground">
                    Create products from Inventory or adjust the lookup.
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-4">
        <Card className="rounded-lg">
          <CardHeader>
            <CardTitle>Cart</CardTitle>
            <CardDescription>{cart.length} lines</CardDescription>
            <CardAction>
              <div className="rounded-lg bg-muted p-2">
                <ReceiptTextIcon />
              </div>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {cart.length > 0 ? (
              cart.map((item, index) => (
                <div key={item.inventoryItemId}>
                  <div className="grid gap-3 py-2">
                    <div className="flex min-w-0 items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate font-medium">{item.name}</div>
                        <div className="font-mono text-xs text-muted-foreground">
                          {item.sku}
                          {item.barcode ? ` / ${item.barcode}` : ""}
                        </div>
                      </div>
                      <div className="text-right text-sm font-medium tabular-nums">
                        {formatPhp(item.priceValue * item.quantity)}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-1">
                        <Button
                          variant="outline"
                          size="icon-sm"
                          onClick={() =>
                            updateQuantity(item.inventoryItemId, item.quantity - 1)
                          }
                        >
                          <MinusIcon />
                        </Button>
                        <div className="w-10 text-center text-sm font-medium tabular-nums">
                          {item.quantity}
                        </div>
                        <Button
                          variant="outline"
                          size="icon-sm"
                          disabled={item.quantity >= item.stock}
                          onClick={() =>
                            updateQuantity(item.inventoryItemId, item.quantity + 1)
                          }
                        >
                          <PlusIcon />
                        </Button>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => updateQuantity(item.inventoryItemId, 0)}
                      >
                        <Trash2Icon />
                      </Button>
                    </div>
                  </div>
                  {index < cart.length - 1 ? <Separator /> : null}
                </div>
              ))
            ) : (
              <div className="rounded-lg border p-4">
                <div className="font-medium">Cart is empty</div>
                <div className="text-sm text-muted-foreground">
                  Select products to begin a sale.
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-lg">
          <CardHeader>
            <CardTitle>Customer</CardTitle>
            <CardDescription>
              {selectedCustomer
                ? `${selectedCustomer.name} has ${selectedCustomer.loyaltyPoints} points`
                : "Optional receipt attachment"}
            </CardDescription>
            <CardAction>
              <div className="rounded-lg bg-muted p-2">
                <UserRoundIcon />
              </div>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-2 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="Search customer"
                value={customerSearch}
                onChange={(event) => setCustomerSearch(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <button
                type="button"
                className={cn(
                  "rounded-lg border p-3 text-left transition-colors hover:bg-muted",
                  !selectedCustomerId && "border-primary bg-muted"
                )}
                onClick={() => setSelectedCustomerId("")}
              >
                <div className="font-medium">Walk-in sale</div>
                <div className="text-sm text-muted-foreground">
                  No profile or loyalty points attached.
                </div>
              </button>
              {filteredCustomers.slice(0, 5).map((customer) => (
                <button
                  key={customer.id}
                  type="button"
                  className={cn(
                    "rounded-lg border p-3 text-left transition-colors hover:bg-muted",
                    selectedCustomerId === customer.id && "border-primary bg-muted"
                  )}
                  onClick={() => setSelectedCustomerId(customer.id)}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{customer.name}</div>
                      <div className="truncate text-sm text-muted-foreground">
                        {customer.contactLine}
                      </div>
                    </div>
                    <Badge
                      variant={customer.customerType === "VIP" ? "default" : "outline"}
                    >
                      {customer.loyaltyPoints}
                    </Badge>
                  </div>
                </button>
              ))}
              {filteredCustomers.length === 0 ? (
                <div className="rounded-lg border p-3 text-sm text-muted-foreground">
                  No matching customers.
                </div>
              ) : null}
            </div>
            <Separator />
            <form className="flex flex-col gap-3" onSubmit={handleCreateCustomer}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-medium">New customer</div>
                  <div className="text-xs text-muted-foreground">
                    Create and attach to this sale.
                  </div>
                </div>
                <ToggleGroup
                  value={[newCustomerType]}
                  onValueChange={(value) => {
                    if (value[0]) {
                      setNewCustomerType(value[0] as CustomerTypeValue);
                    }
                  }}
                  variant="outline"
                  spacing={2}
                  className="grid grid-cols-2 gap-2"
                >
                  <ToggleGroupItem value="REGULAR">Regular</ToggleGroupItem>
                  <ToggleGroupItem value="VIP">VIP</ToggleGroupItem>
                </ToggleGroup>
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium" htmlFor="quick-customer-name">
                  Name
                </label>
                <Input
                  id="quick-customer-name"
                  value={newCustomerName}
                  onChange={(event) => setNewCustomerName(event.target.value)}
                />
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <label
                    className="text-sm font-medium"
                    htmlFor="quick-customer-email"
                  >
                    Email
                  </label>
                  <Input
                    id="quick-customer-email"
                    type="email"
                    value={newCustomerEmail}
                    onChange={(event) => setNewCustomerEmail(event.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <label
                    className="text-sm font-medium"
                    htmlFor="quick-customer-phone"
                  >
                    Phone
                  </label>
                  <Input
                    id="quick-customer-phone"
                    value={newCustomerPhone}
                    onChange={(event) => setNewCustomerPhone(event.target.value)}
                  />
                </div>
              </div>
              <Button type="submit" variant="outline" disabled={!canCreateCustomer}>
                <UserPlusIcon data-icon="inline-start" />
                {createCustomerMutation.isPending
                  ? "Creating"
                  : "Create and Attach"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="rounded-lg">
          <CardHeader>
            <CardTitle>Payment</CardTitle>
            <CardDescription>{amountDue}</CardDescription>
            <CardAction>
              <Badge variant="secondary">{paymentMethod}</Badge>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <ToggleGroup
              value={[paymentMethod]}
              onValueChange={(value) => {
                if (value[0]) {
                  setPaymentMethod(value[0] as PaymentMethodValue);
                }
              }}
              variant="outline"
              spacing={2}
              className="grid w-full grid-cols-2 gap-2"
            >
              {data.paymentMethods.map((payment) => {
                const PaymentIcon = paymentIcons[payment.method];

                return (
                  <ToggleGroupItem
                    key={payment.method}
                    value={payment.method}
                    className="w-full justify-start"
                  >
                    <PaymentIcon data-icon="inline-start" />
                    {payment.label}
                  </ToggleGroupItem>
                );
              })}
            </ToggleGroup>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium" htmlFor="payment-amount">
                  Amount paid
                </label>
                <Input
                  id="payment-amount"
                  type="number"
                  min="0"
                  inputMode="decimal"
                  value={paymentAmount}
                  placeholder={subtotal.toFixed(2)}
                  onChange={(event) => setPaymentAmount(event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium" htmlFor="reference-no">
                  Reference
                </label>
                <Input
                  id="reference-no"
                  value={referenceNo}
                  onChange={(event) => setReferenceNo(event.target.value)}
                  placeholder="Optional"
                />
              </div>
            </div>

            <div className="grid gap-2 rounded-lg border p-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-medium tabular-nums">{amountDue}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Change</span>
                <span className="font-medium tabular-nums">
                  {formatPhp(changeAmount)}
                </span>
              </div>
            </div>

            {statusMessage ? (
              <div className="flex items-center gap-2 rounded-lg border p-3 text-sm">
                <CheckCircle2Icon className="text-chart-1" />
                <span>{statusMessage}</span>
              </div>
            ) : null}

            {errorMessage ? (
              <div className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">
                {errorMessage}
              </div>
            ) : null}

            {lastCompletedReceipt ? (
              <div className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="font-mono text-sm font-medium">
                    {lastCompletedReceipt.receiptNumber}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    {lastCompletedReceipt.total} paid. Change{" "}
                    {lastCompletedReceipt.change}.
                  </div>
                </div>
                <Button
                  variant="outline"
                  onClick={() => router.push(getReceiptHref(lastCompletedReceipt))}
                >
                  <ReceiptTextIcon data-icon="inline-start" />
                  Open Receipt
                </Button>
              </div>
            ) : null}

            <Button
              size="lg"
              disabled={!canCompleteSale}
              onClick={handleCompleteSale}
            >
              <ReceiptTextIcon data-icon="inline-start" />
              {completeSaleMutation.isPending ? "Completing" : "Complete Sale"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
