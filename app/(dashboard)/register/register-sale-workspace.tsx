"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BanknoteIcon,
  CheckCircle2Icon,
  CreditCardIcon,
  MinusIcon,
  PackageIcon,
  PlusIcon,
  ReceiptTextIcon,
  SearchIcon,
  StoreIcon,
  Trash2Icon,
  WalletCardsIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";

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

type CartLine = {
  inventoryItemId: string;
  productId: string;
  name: string;
  sku: string;
  price: string;
  priceValue: number;
  stock: number;
  quantity: number;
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

export function RegisterSaleWorkspace() {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const saleContextQuery = useQuery(trpc.pos.saleContext.queryOptions(undefined));
  const data = saleContextQuery.data;

  const [search, setSearch] = useState("");
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [selectedRegisterId, setSelectedRegisterId] = useState("");
  const [openingCash, setOpeningCash] = useState("3000");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethodValue>(defaultPaymentMethod);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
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

  const completeSaleMutation = useMutation(
    trpc.pos.completeSale.mutationOptions({
      onSuccess: async (result) => {
        setCart([]);
        setPaymentAmount("");
        setReferenceNo("");
        setStatusMessage(`${result.receiptNumber} completed for ${result.total}.`);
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

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!data) {
      return [];
    }

    if (!term) {
      return data.products;
    }

    return data.products.filter((product) =>
      [
        product.name,
        product.sku,
        product.barcode,
        product.category,
        product.brand,
      ]
        .filter(Boolean)
        .some((value) => value?.toLowerCase().includes(term))
    );
  }, [data, search]);

  const subtotal = useMemo(
    () =>
      cart.reduce(
        (sum, item) => sum + Math.round(item.priceValue * 100) * item.quantity,
        0
      ) / 100,
    [cart]
  );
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
  const canCompleteSale =
    cart.length > 0 &&
    effectiveSessionId.length > 0 &&
    subtotal > 0 &&
    !completeSaleMutation.isPending;

  function addProduct(product: Product) {
    if (product.stock < 1) {
      return;
    }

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
          price: product.price,
          priceValue: product.priceValue,
          stock: product.stock,
          quantity: 1,
        },
      ];
    });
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

  async function handleCompleteSale() {
    if (!canCompleteSale) {
      return;
    }

    await completeSaleMutation.mutateAsync({
      registerSessionId: effectiveSessionId,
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
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-2 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="Search products, SKU, barcode"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <div className="grid gap-2 md:grid-cols-2 2xl:grid-cols-3">
              {filteredProducts.map((product) => (
                <button
                  key={product.inventoryItemId}
                  type="button"
                  className={cn(
                    "flex min-h-28 flex-col justify-between rounded-lg border p-3 text-left transition-colors hover:bg-muted",
                    product.stock < 1 && "cursor-not-allowed opacity-50"
                  )}
                  disabled={product.stock < 1}
                  onClick={() => addProduct(product)}
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="truncate font-medium">{product.name}</div>
                    <div className="font-mono text-xs text-muted-foreground">
                      {product.sku}
                    </div>
                  </div>
                  <div className="flex items-end justify-between gap-2">
                    <div className="font-medium tabular-nums">{product.price}</div>
                    <Badge variant={product.stock <= product.reorderLevel ? "outline" : "secondary"}>
                      {product.stock} left
                    </Badge>
                  </div>
                </button>
              ))}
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
