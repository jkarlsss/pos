"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2Icon,
  ClipboardListIcon,
  PackageCheckIcon,
  PackagePlusIcon,
  PlusIcon,
  SearchIcon,
  StoreIcon,
  Trash2Icon,
  TruckIcon,
  WarehouseIcon,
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
import type {
  PurchasingOrder,
  PurchasingProductOption,
  PurchasingWorkspaceData,
  PurchasingWorkspaceMetric,
} from "@/lib/purchasing/purchasing-service";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";

type StatusFilter = "ALL" | PurchasingOrder["status"];
type DraftLine = {
  quantity: string;
  unitCost: string;
};

const metricIcons: Record<
  PurchasingWorkspaceMetric["icon"],
  React.ComponentType
> = {
  orders: ClipboardListIcon,
  units: PackagePlusIcon,
  value: TruckIcon,
  received: PackageCheckIcon,
};

const chartFills = [
  "bg-chart-1",
  "bg-chart-2",
  "bg-chart-3",
  "bg-chart-4",
  "bg-chart-5",
] as const;

const pesoFormatter = new Intl.NumberFormat("en-PH", {
  maximumFractionDigits: 0,
});

function formatPhp(value: number) {
  return `PHP ${pesoFormatter.format(value)}`;
}

function getErrorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Purchasing operations could not load.";
}

function getStatusBadgeVariant(status: PurchasingOrder["status"]) {
  if (status === "CANCELLED") {
    return "destructive" as const;
  }

  if (status === "DRAFT" || status === "PARTIALLY_RECEIVED") {
    return "outline" as const;
  }

  return "secondary" as const;
}

function canOperate(data: PurchasingWorkspaceData | undefined) {
  return (
    data?.role === "OWNER" ||
    data?.role === "MANAGER" ||
    data?.role === "STOCK_CLERK"
  );
}

export function PurchasingWorkspace() {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [selectedLocationId, setSelectedLocationId] = useState("");
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [newSupplierId, setNewSupplierId] = useState("");
  const [newSupplierName, setNewSupplierName] = useState("");
  const [newSupplierContactName, setNewSupplierContactName] = useState("");
  const [newSupplierPhone, setNewSupplierPhone] = useState("");
  const [newSupplierEmail, setNewSupplierEmail] = useState("");
  const [newSupplierAddress, setNewSupplierAddress] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [draftLines, setDraftLines] = useState<Record<string, DraftLine>>({});
  const [receivingQuantities, setReceivingQuantities] = useState<
    Record<string, string>
  >({});
  const [receivingNotes, setReceivingNotes] = useState("Supplier delivery");
  const [confirmingReceivingId, setConfirmingReceivingId] = useState("");

  const purchasingQuery = useQuery(
    trpc.purchasing.workspace.queryOptions({
      locationId: selectedLocationId || undefined,
    })
  );
  const data = purchasingQuery.data;
  const effectiveSupplierId = newSupplierId || data?.suppliers[0]?.id || "";
  const selectedSupplier =
    data?.suppliers.find((supplier) => supplier.id === effectiveSupplierId) ??
    null;

  const statusOptions = useMemo(() => {
    if (!data) {
      return [{ value: "ALL" as const, label: "All" }];
    }

    const statuses = [
      ...new Map(
        data.purchaseOrders.map((order) => [order.status, order.statusLabel])
      ).entries(),
    ];

    return [
      { value: "ALL" as const, label: "All" },
      ...statuses.map(([value, label]) => ({ value, label })),
    ];
  }, [data]);

  const filteredOrders = useMemo(() => {
    if (!data) {
      return [];
    }

    const term = search.trim().toLowerCase();

    return data.purchaseOrders.filter((order) => {
      const matchesStatus =
        statusFilter === "ALL" || order.status === statusFilter;
      const matchesSearch =
        !term ||
        [
          order.poNumber,
          order.supplier,
          order.supplierContact,
          order.buyer,
          order.statusLabel,
          order.lifecycleNote,
          ...order.lines.flatMap((line) => [line.name, line.sku]),
        ].some((value) => value.toLowerCase().includes(term));

      return matchesStatus && matchesSearch;
    });
  }, [data, search, statusFilter]);

  const selectedOrder =
    filteredOrders.find((order) => order.id === selectedOrderId) ??
    filteredOrders[0] ??
    null;
  const orderableProducts = useMemo(() => {
    if (!data) {
      return [];
    }

    const term = productSearch.trim().toLowerCase();

    return data.products
      .filter((product) => {
        const matchesSupplier =
          !effectiveSupplierId ||
          product.supplierId === effectiveSupplierId ||
          product.supplierId === null;
        const matchesSearch =
          !term ||
          [product.name, product.sku, product.supplier].some((value) =>
            value.toLowerCase().includes(term)
          );

        return matchesSupplier && matchesSearch && !draftLines[product.id];
      })
      .slice(0, 6);
  }, [data, draftLines, effectiveSupplierId, productSearch]);
  const draftOrderLines = useMemo(() => {
    if (!data) {
      return [];
    }

    return Object.entries(draftLines)
      .map(([productId, line]) => {
        const product = data.products.find((candidate) => candidate.id === productId);
        const quantity = Number(line.quantity || 0);
        const unitCost = Number(line.unitCost || 0);

        return {
          product,
          productId,
          quantity,
          unitCost,
          lineTotal: quantity * unitCost,
        };
      })
      .filter(
        (
          line
        ): line is {
          product: PurchasingProductOption;
          productId: string;
          quantity: number;
          unitCost: number;
          lineTotal: number;
        } =>
          Boolean(line.product) &&
          Number.isInteger(line.quantity) &&
          line.quantity > 0 &&
          Number.isFinite(line.unitCost) &&
          line.unitCost > 0
      );
  }, [data, draftLines]);
  const draftUnitCount = draftOrderLines.reduce(
    (sum, line) => sum + line.quantity,
    0
  );
  const draftOrderValue = draftOrderLines.reduce(
    (sum, line) => sum + line.lineTotal,
    0
  );
  const receivingLines =
    selectedOrder?.lines
      .map((line) => ({
        line,
        quantity: Number(receivingQuantities[line.id] || 0),
      }))
      .filter(({ line, quantity }) => {
        return (
          Number.isInteger(quantity) &&
          quantity > 0 &&
          quantity <= line.quantityRemaining
        );
      }) ?? [];
  const receivingUnitCount = receivingLines.reduce(
    (sum, line) => sum + line.quantity,
    0
  );
  const receivingValue = receivingLines.reduce(
    (sum, line) => sum + line.line.unitCostValue * line.quantity,
    0
  );
  const canCreateOrder =
    Boolean(effectiveSupplierId) &&
    draftOrderLines.length > 0 &&
    canOperate(data);
  const canCreateSupplier =
    newSupplierName.trim().length >= 2 && canOperate(data);

  const createSupplierMutation = useMutation(
    trpc.purchasing.createSupplier.mutationOptions({
      onSuccess: async (result) => {
        setNewSupplierId(result.id);
        setNewSupplierName("");
        setNewSupplierContactName("");
        setNewSupplierPhone("");
        setNewSupplierEmail("");
        setNewSupplierAddress("");
        setProductSearch("");
        setDraftLines({});
        toast.success("Supplier created", {
          description: `${result.name} is ready for purchase orders.`,
        });
        await queryClient.invalidateQueries();
        router.refresh();
      },
      onError: (error) => {
        toast.error("Supplier was not created", {
          description: getErrorMessage(error),
        });
      },
    })
  );
  const createOrderMutation = useMutation(
    trpc.purchasing.createOrder.mutationOptions({
      onSuccess: async (result) => {
        setSelectedOrderId(result.id);
        setStatusFilter("ALL");
        setSearch("");
        setProductSearch("");
        setDraftLines({});
        toast.success("Purchase order created", {
          description: `${result.poNumber} orders ${result.unitsOrdered} units from ${result.supplier}.`,
        });
        await queryClient.invalidateQueries();
        router.refresh();
      },
      onError: (error) => {
        toast.error("Purchase order was not created", {
          description: getErrorMessage(error),
        });
      },
    })
  );
  const postReceivingMutation = useMutation(
    trpc.purchasing.postReceiving.mutationOptions({
      onSuccess: async (result) => {
        setConfirmingReceivingId("");
        setReceivingQuantities({});
        setReceivingNotes("Supplier delivery");
        toast.success("Receiving posted", {
          description: `${result.receivingNumber} added ${result.unitsReceived} units from ${result.supplier}.`,
        });
        await queryClient.invalidateQueries();
        router.refresh();
      },
      onError: (error) => {
        toast.error("Receiving was not posted", {
          description: getErrorMessage(error),
        });
      },
    })
  );

  const isConfirmingReceiving =
    Boolean(selectedOrder) && confirmingReceivingId === selectedOrder?.id;
  const canPostReceiving =
    Boolean(selectedOrder?.canReceive) &&
    canOperate(data) &&
    receivingLines.length > 0 &&
    receivingNotes.trim().length >= 3 &&
    !postReceivingMutation.isPending;

  function addDraftProduct(product: PurchasingProductOption) {
    setDraftLines((current) => ({
      ...current,
      [product.id]: current[product.id] ?? {
        quantity: "1",
        unitCost: product.costPriceValue.toFixed(2),
      },
    }));
    setProductSearch("");
  }

  function updateDraftLine(
    productId: string,
    field: keyof DraftLine,
    value: string
  ) {
    setDraftLines((current) => {
      const existing = current[productId];

      if (!existing) {
        return current;
      }

      return {
        ...current,
        [productId]: {
          ...existing,
          [field]: value,
        },
      };
    });
  }

  function removeDraftLine(productId: string) {
    setDraftLines((current) => {
      const next = { ...current };

      delete next[productId];

      return next;
    });
  }

  async function handleCreateSupplier(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canCreateSupplier || createSupplierMutation.isPending) {
      return;
    }

    await createSupplierMutation.mutateAsync({
      name: newSupplierName,
      contactName: newSupplierContactName || null,
      phone: newSupplierPhone || null,
      email: newSupplierEmail || null,
      address: newSupplierAddress || null,
    });
  }

  async function handleCreateOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!data || !canCreateOrder || createOrderMutation.isPending) {
      return;
    }

    await createOrderMutation.mutateAsync({
      locationId: data.location.id,
      supplierId: effectiveSupplierId,
      items: draftOrderLines.map((line) => ({
        productId: line.productId,
        quantityOrdered: line.quantity,
        unitCost: line.unitCost,
      })),
    });
  }

  async function handlePostReceiving(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedOrder?.canReceive || !canPostReceiving) {
      return;
    }

    await postReceivingMutation.mutateAsync({
      locationId: data?.location.id,
      purchaseOrderId: selectedOrder.id,
      notes: receivingNotes,
      items: receivingLines.map((line) => ({
        purchaseOrderItemId: line.line.id,
        quantityReceived: line.quantity,
      })),
    });
  }

  if (purchasingQuery.isPending) {
    return (
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Purchasing</CardTitle>
          <CardDescription>Loading inbound stock operations.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-40 rounded-lg bg-muted" />
        </CardContent>
      </Card>
    );
  }

  if (purchasingQuery.isError || !data) {
    return (
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Purchasing Unavailable</CardTitle>
          <CardDescription>{getErrorMessage(purchasingQuery.error)}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Receiving Location</CardTitle>
          <CardDescription>{data.summaryLine}</CardDescription>
          <CardAction>
            <Badge variant="secondary">{data.role}</Badge>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <ToggleGroup
            value={[data.location.id]}
            onValueChange={(value) => {
              if (value[0]) {
                setSelectedLocationId(value[0]);
                setSelectedOrderId("");
                setNewSupplierId("");
                setProductSearch("");
                setDraftLines({});
                setReceivingQuantities({});
                setConfirmingReceivingId("");
                setSearch("");
                setStatusFilter("ALL");
              }
            }}
            variant="outline"
            spacing={2}
            className="grid w-full gap-2 md:grid-cols-3"
          >
            {data.locations.map((location) => {
              const LocationIcon =
                location.type === "STOCK_ONLY" ? WarehouseIcon : StoreIcon;

              return (
                <ToggleGroupItem
                  key={location.id}
                  value={location.id}
                  className="w-full justify-start"
                >
                  <LocationIcon data-icon="inline-start" />
                  <span className="truncate">{location.name}</span>
                </ToggleGroupItem>
              );
            })}
          </ToggleGroup>
        </CardContent>
      </Card>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {data.metrics.map((metric) => {
          const MetricIcon = metricIcons[metric.icon];

          return (
            <Card key={metric.label} className="rounded-lg" size="sm">
              <CardHeader>
                <CardTitle>{metric.label}</CardTitle>
                <CardAction>
                  <div className={cn("rounded-lg p-2", metric.tone)}>
                    <MetricIcon />
                  </div>
                </CardAction>
                <CardDescription>{metric.detail}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold tabular-nums">
                  {metric.value}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_28rem]">
        <div className="flex flex-col gap-4">
          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Purchase Orders</CardTitle>
              <CardDescription>
                {filteredOrders.length} matching supplier orders for{" "}
                {data.location.name}.
              </CardDescription>
              <CardAction>
                <div className="rounded-lg bg-muted p-2">
                  <TruckIcon />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="grid gap-2 lg:grid-cols-[1fr_auto]">
                <div className="relative">
                  <SearchIcon className="pointer-events-none absolute left-2.5 top-2 text-muted-foreground" />
                  <Input
                    className="pl-8"
                    placeholder="Search PO, supplier, product"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>
                <ToggleGroup
                  value={[statusFilter]}
                  onValueChange={(value) => {
                    if (value[0]) {
                      setStatusFilter(value[0] as StatusFilter);
                      setSelectedOrderId("");
                      setReceivingQuantities({});
                      setConfirmingReceivingId("");
                    }
                  }}
                  variant="outline"
                  spacing={2}
                  className="flex flex-wrap justify-start"
                >
                  {statusOptions.map((status) => (
                    <ToggleGroupItem key={status.value} value={status.value}>
                      {status.label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>

              <div className="grid gap-2">
                {filteredOrders.length > 0 ? (
                  filteredOrders.map((order) => (
                    <button
                      key={order.id}
                      type="button"
                      className={cn(
                        "grid gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-muted lg:grid-cols-[1fr_9rem_8rem]",
                        selectedOrder?.id === order.id && "border-primary bg-muted"
                      )}
                      onClick={() => {
                        setSelectedOrderId(order.id);
                        setReceivingQuantities({});
                        setConfirmingReceivingId("");
                      }}
                    >
                      <div className="flex min-w-0 flex-col gap-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-mono text-sm font-medium">
                              {order.poNumber}
                            </div>
                            <div className="truncate text-sm text-muted-foreground">
                              {order.supplier}
                            </div>
                          </div>
                          <Badge variant={getStatusBadgeVariant(order.status)}>
                            {order.statusLabel}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                          <span>{order.supplierContact}</span>
                          <span>{order.buyer}</span>
                          <span>{order.lifecycleNote}</span>
                        </div>
                      </div>
                      <div className="text-sm lg:text-right">
                        <div className="font-medium tabular-nums">
                          {order.unitsRemaining} units
                        </div>
                        <div className="text-muted-foreground">
                          {order.unitsReceived} received
                        </div>
                      </div>
                      <div className="text-sm lg:text-right">
                        <div className="font-medium tabular-nums">
                          {order.remainingValue}
                        </div>
                        <div className="text-muted-foreground">
                          Remaining
                        </div>
                      </div>
                    </button>
                  ))
                ) : (
                  <div className="rounded-lg border p-4">
                    <div className="font-medium">No purchase orders found</div>
                    <div className="text-sm text-muted-foreground">
                      Try a different search term, status, or receiving location.
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Recent Receiving</CardTitle>
              <CardDescription>
                Latest posted receipts into {data.location.name}.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col">
              {data.recentReceivings.length > 0 ? (
                data.recentReceivings.map((receiving, index) => (
                  <div key={receiving.id}>
                    <div className="grid gap-3 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-mono text-sm font-medium">
                            {receiving.receivingNumber}
                          </div>
                          <div className="truncate text-sm text-muted-foreground">
                            {receiving.poNumber} - {receiving.supplier}
                          </div>
                        </div>
                        <Badge variant="secondary">
                          {receiving.statusLabel}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                        <span>{receiving.receivedBy}</span>
                        <span>{receiving.receivedAt}</span>
                        <span>{receiving.notes}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="text-muted-foreground">
                          {receiving.itemCount} lines
                        </span>
                        <span className="font-medium tabular-nums">
                          {receiving.unitsReceived} units, {receiving.totalValue}
                        </span>
                      </div>
                    </div>
                    {index < data.recentReceivings.length - 1 ? <Separator /> : null}
                  </div>
                ))
              ) : (
                <div className="rounded-lg border p-4">
                  <div className="font-medium">No receiving posted yet</div>
                  <div className="text-sm text-muted-foreground">
                    Supplier deliveries will appear here after posting.
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Add Supplier</CardTitle>
              <CardDescription>
                Create a supplier for purchase order sourcing.
              </CardDescription>
              <CardAction>
                <div className="rounded-lg bg-muted p-2">
                  <TruckIcon />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent>
              <form className="flex flex-col gap-3" onSubmit={handleCreateSupplier}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-2">
                    <label className="text-sm font-medium" htmlFor="supplier-name">
                      Name
                    </label>
                    <Input
                      id="supplier-name"
                      value={newSupplierName}
                      onChange={(event) => setNewSupplierName(event.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-sm font-medium" htmlFor="supplier-contact">
                      Contact
                    </label>
                    <Input
                      id="supplier-contact"
                      value={newSupplierContactName}
                      onChange={(event) =>
                        setNewSupplierContactName(event.target.value)
                      }
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-sm font-medium" htmlFor="supplier-phone">
                      Phone
                    </label>
                    <Input
                      id="supplier-phone"
                      value={newSupplierPhone}
                      onChange={(event) => setNewSupplierPhone(event.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-sm font-medium" htmlFor="supplier-email">
                      Email
                    </label>
                    <Input
                      id="supplier-email"
                      type="email"
                      value={newSupplierEmail}
                      onChange={(event) => setNewSupplierEmail(event.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2 sm:col-span-2">
                    <label className="text-sm font-medium" htmlFor="supplier-address">
                      Address
                    </label>
                    <Input
                      id="supplier-address"
                      value={newSupplierAddress}
                      onChange={(event) => setNewSupplierAddress(event.target.value)}
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  variant="outline"
                  disabled={!canCreateSupplier || createSupplierMutation.isPending}
                >
                  <PlusIcon data-icon="inline-start" />
                  {createSupplierMutation.isPending
                    ? "Creating"
                    : "Create Supplier"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Create Purchase Order</CardTitle>
              <CardDescription>
                Order supplier stock into {data.location.name}.
              </CardDescription>
              <CardAction>
                <div className="rounded-lg bg-muted p-2">
                  <PackagePlusIcon />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent>
              <form className="flex flex-col gap-4" onSubmit={handleCreateOrder}>
                <div className="flex flex-col gap-2">
                  <div className="text-sm font-medium">Supplier</div>
                  {data.suppliers.length > 0 ? (
                    <ToggleGroup
                      value={effectiveSupplierId ? [effectiveSupplierId] : []}
                      onValueChange={(value) => {
                        if (value[0]) {
                          setNewSupplierId(value[0]);
                          setDraftLines({});
                          setProductSearch("");
                        }
                      }}
                      variant="outline"
                      spacing={2}
                      className="grid w-full gap-2 sm:grid-cols-2 xl:grid-cols-1"
                    >
                      {data.suppliers.map((supplier) => (
                        <ToggleGroupItem
                          key={supplier.id}
                          value={supplier.id}
                          className="h-auto w-full justify-start px-3 py-2"
                        >
                          <span className="min-w-0">
                            <span className="block truncate">{supplier.name}</span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {supplier.contactLine}
                            </span>
                          </span>
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  ) : (
                    <div className="rounded-lg border p-3 text-sm text-muted-foreground">
                      Add active suppliers before creating purchase orders.
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <label className="text-sm font-medium" htmlFor="po-product-search">
                    Products
                  </label>
                  <div className="relative">
                    <SearchIcon className="pointer-events-none absolute left-2.5 top-2 text-muted-foreground" />
                    <Input
                      id="po-product-search"
                      className="pl-8"
                      placeholder="Search supplier products"
                      value={productSearch}
                      onChange={(event) => setProductSearch(event.target.value)}
                    />
                  </div>
                  <div className="grid gap-2">
                    {orderableProducts.length > 0 ? (
                      orderableProducts.map((product) => (
                        <div
                          key={product.id}
                          className="flex items-center justify-between gap-3 rounded-lg border p-3"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium">
                              {product.name}
                            </div>
                            <div className="truncate font-mono text-xs text-muted-foreground">
                              {product.sku} / {product.costPrice} / Stock{" "}
                              {product.currentStock}
                            </div>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={!selectedSupplier}
                            onClick={() => addDraftProduct(product)}
                          >
                            <PlusIcon data-icon="inline-start" />
                            Add
                          </Button>
                        </div>
                      ))
                    ) : (
                      <div className="rounded-lg border p-3 text-sm text-muted-foreground">
                        No matching products available for this supplier.
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-sm font-medium">Order lines</div>
                    {draftOrderLines.length > 0 ? (
                      <Badge variant="secondary">
                        {draftUnitCount} units / {formatPhp(draftOrderValue)}
                      </Badge>
                    ) : null}
                  </div>
                  <div className="grid gap-2">
                    {Object.entries(draftLines).length > 0 ? (
                      Object.entries(draftLines).map(([productId, line]) => {
                        const product = data.products.find(
                          (candidate) => candidate.id === productId
                        );

                        if (!product) {
                          return null;
                        }

                        return (
                          <div key={productId} className="rounded-lg border p-3">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="truncate text-sm font-medium">
                                  {product.name}
                                </div>
                                <div className="font-mono text-xs text-muted-foreground">
                                  {product.sku}
                                </div>
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => removeDraftLine(productId)}
                              >
                                <Trash2Icon />
                              </Button>
                            </div>
                            <div className="mt-3 grid gap-2 sm:grid-cols-2">
                              <div className="flex flex-col gap-2">
                                <label
                                  className="text-xs font-medium"
                                  htmlFor={`po-quantity-${productId}`}
                                >
                                  Quantity
                                </label>
                                <Input
                                  id={`po-quantity-${productId}`}
                                  type="number"
                                  min="1"
                                  step="1"
                                  inputMode="numeric"
                                  value={line.quantity}
                                  onChange={(event) =>
                                    updateDraftLine(
                                      productId,
                                      "quantity",
                                      event.target.value
                                    )
                                  }
                                />
                              </div>
                              <div className="flex flex-col gap-2">
                                <label
                                  className="text-xs font-medium"
                                  htmlFor={`po-cost-${productId}`}
                                >
                                  Unit cost
                                </label>
                                <Input
                                  id={`po-cost-${productId}`}
                                  type="number"
                                  min="0.01"
                                  step="0.01"
                                  inputMode="decimal"
                                  value={line.unitCost}
                                  onChange={(event) =>
                                    updateDraftLine(
                                      productId,
                                      "unitCost",
                                      event.target.value
                                    )
                                  }
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="rounded-lg border p-3 text-sm text-muted-foreground">
                        Add products before creating the order.
                      </div>
                    )}
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={!canCreateOrder || createOrderMutation.isPending}
                >
                  <PackagePlusIcon data-icon="inline-start" />
                  {createOrderMutation.isPending
                    ? "Creating"
                    : "Create Purchase Order"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Receive Order</CardTitle>
              <CardDescription>
                Post supplier-delivered quantities into stock.
              </CardDescription>
              {selectedOrder ? (
                <CardAction>
                  <Badge variant={getStatusBadgeVariant(selectedOrder.status)}>
                    {selectedOrder.statusLabel}
                  </Badge>
                </CardAction>
              ) : null}
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {selectedOrder ? (
                <>
                  <div className="rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono text-sm font-medium">
                          {selectedOrder.poNumber}
                        </div>
                        <div className="truncate text-sm text-muted-foreground">
                          {selectedOrder.supplier}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-semibold tabular-nums">
                          {selectedOrder.grandTotal}
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {selectedOrder.itemCount} lines
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-1">
                      <div>
                        <div className="text-muted-foreground">Ordered</div>
                        <div className="font-medium">{selectedOrder.orderedAt}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Buyer</div>
                        <div className="font-medium">{selectedOrder.buyer}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Progress</div>
                        <div className="font-medium tabular-nums">
                          {selectedOrder.unitsReceived} of{" "}
                          {selectedOrder.unitsOrdered} units
                        </div>
                      </div>
                    </div>
                  </div>

                  <form
                    className="flex flex-col gap-3"
                    onSubmit={handlePostReceiving}
                  >
                    <div className="flex flex-col gap-2">
                      <label className="text-sm font-medium" htmlFor="receiving-notes">
                        Receiving notes
                      </label>
                      <Input
                        id="receiving-notes"
                        value={receivingNotes}
                        onChange={(event) => setReceivingNotes(event.target.value)}
                      />
                    </div>

                    <div className="grid gap-2">
                      {selectedOrder.lines.map((line) => (
                        <div key={line.id} className="rounded-lg border p-3">
                          <div className="grid gap-3 sm:grid-cols-[1fr_6rem]">
                            <div className="min-w-0">
                              <div className="truncate font-medium">
                                {line.name}
                              </div>
                              <div className="font-mono text-xs text-muted-foreground">
                                {line.sku}
                              </div>
                              <div className="mt-2 h-2 overflow-hidden rounded-lg bg-muted">
                                <div
                                  className="h-full rounded-lg bg-chart-2"
                                  style={{ width: `${line.receivedShare}%` }}
                                />
                              </div>
                            </div>
                            <Input
                              type="number"
                              min="0"
                              max={line.quantityRemaining}
                              step="1"
                              inputMode="numeric"
                              disabled={!selectedOrder.canReceive || line.quantityRemaining === 0}
                              value={receivingQuantities[line.id] ?? ""}
                              placeholder="0"
                              onChange={(event) =>
                                setReceivingQuantities((current) => ({
                                  ...current,
                                  [line.id]: event.target.value,
                                }))
                              }
                            />
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted-foreground">
                            <span>{line.quantityOrdered} ordered</span>
                            <span>{line.quantityReceived} received</span>
                            <span>{line.quantityRemaining} remaining</span>
                            <span>{line.unitCost} cost</span>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {receivingLines.length > 0 ? (
                        <>
                          <Badge variant="secondary">
                            {receivingUnitCount} units
                          </Badge>
                          <Badge variant="outline">
                            {formatPhp(receivingValue)}
                          </Badge>
                        </>
                      ) : null}
                      {selectedOrder.canReceive ? (
                        isConfirmingReceiving ? (
                          <>
                            <Button
                              type="submit"
                              disabled={!canPostReceiving}
                            >
                              <PackageCheckIcon data-icon="inline-start" />
                              {postReceivingMutation.isPending
                                ? "Posting"
                                : "Confirm Post"}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => setConfirmingReceivingId("")}
                            >
                              Cancel
                            </Button>
                          </>
                        ) : (
                          <Button
                            type="button"
                            disabled={!canPostReceiving}
                            onClick={() => setConfirmingReceivingId(selectedOrder.id)}
                          >
                            <PackageCheckIcon data-icon="inline-start" />
                            Post Receiving
                          </Button>
                        )
                      ) : null}
                    </div>
                  </form>

                  {!selectedOrder.canReceive ? (
                    <div className="rounded-lg border p-3 text-sm text-muted-foreground">
                      {selectedOrder.lifecycleNote}
                    </div>
                  ) : null}
                </>
              ) : (
                <div className="rounded-lg border p-4">
                  <div className="font-medium">No purchase order selected</div>
                  <div className="text-sm text-muted-foreground">
                    Select an ordered PO before posting received quantities.
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Supplier Pressure</CardTitle>
              <CardDescription>Open inbound units by supplier.</CardDescription>
              <CardAction>
                <div className="rounded-lg bg-muted p-2">
                  <CheckCircle2Icon />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {data.supplierPressure.length > 0 ? (
                data.supplierPressure.map((supplier, index) => (
                  <div key={supplier.supplier} className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">
                          {supplier.supplier}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {supplier.openOrders} open orders
                        </div>
                      </div>
                      <div className="text-right text-sm">
                        <div className="font-medium tabular-nums">
                          {supplier.unitsRemaining} units
                        </div>
                        <div className="text-muted-foreground">
                          {supplier.valueRemaining}
                        </div>
                      </div>
                    </div>
                    <div className="h-2 overflow-hidden rounded-lg bg-muted">
                      <div
                        className={cn(
                          "h-full rounded-lg",
                          chartFills[index % chartFills.length]
                        )}
                        style={{ width: `${supplier.share}%` }}
                      />
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-lg border p-4">
                  <div className="font-medium">No open supplier pressure</div>
                  <div className="text-sm text-muted-foreground">
                    Ordered purchase orders will group here by supplier.
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
