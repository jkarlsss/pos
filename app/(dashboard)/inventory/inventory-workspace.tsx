"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangleIcon,
  ArrowDownRightIcon,
  ArrowUpRightIcon,
  BoxesIcon,
  CheckCircle2Icon,
  ClipboardListIcon,
  MapPinIcon,
  PackageIcon,
  PackageXIcon,
  PlusIcon,
  SearchIcon,
  StoreIcon,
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
  InventoryWorkspaceData,
  InventoryWorkspaceItem,
  InventoryWorkspaceMetric,
} from "@/lib/inventory/inventory-service";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";

const metricIcons: Record<InventoryWorkspaceMetric["icon"], React.ComponentType> = {
  units: BoxesIcon,
  value: PackageIcon,
  low: AlertTriangleIcon,
  out: PackageXIcon,
};

const chartFills = [
  "bg-chart-1",
  "bg-chart-2",
  "bg-chart-3",
  "bg-chart-4",
  "bg-chart-5",
] as const;

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "The inventory action failed.";
}

function getStockBadgeVariant(item: InventoryWorkspaceItem) {
  if (item.status === "Out") {
    return "destructive" as const;
  }

  if (item.status === "Low") {
    return "outline" as const;
  }

  return "secondary" as const;
}

function getStockBarClass(item: InventoryWorkspaceItem) {
  if (item.status === "Out") {
    return "bg-destructive";
  }

  if (item.status === "Low") {
    return "bg-chart-4";
  }

  return "bg-chart-2";
}

function getStockShare(item: InventoryWorkspaceItem) {
  if (item.stock <= 0) {
    return 0;
  }

  const comparison = Math.max(item.reorderLevel * 2, item.stock, 1);

  return Math.min(100, Math.max(8, Math.round((item.stock / comparison) * 100)));
}

function canOperate(data: InventoryWorkspaceData | undefined) {
  return (
    data?.role === "OWNER" ||
    data?.role === "MANAGER" ||
    data?.role === "STOCK_CLERK"
  );
}

export function InventoryWorkspace() {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [selectedLocationId, setSelectedLocationId] = useState("");
  const [selectedInventoryItemId, setSelectedInventoryItemId] = useState("");
  const [search, setSearch] = useState("");
  const [adjustmentDelta, setAdjustmentDelta] = useState("");
  const [adjustmentReason, setAdjustmentReason] = useState("Count correction");
  const [newProductName, setNewProductName] = useState("");
  const [newProductSku, setNewProductSku] = useState("");
  const [newProductBarcode, setNewProductBarcode] = useState("");
  const [newProductCategory, setNewProductCategory] = useState("");
  const [newProductBrand, setNewProductBrand] = useState("");
  const [newProductSupplier, setNewProductSupplier] = useState("");
  const [newProductCostPrice, setNewProductCostPrice] = useState("");
  const [newProductSellingPrice, setNewProductSellingPrice] = useState("");
  const [newProductOpeningQuantity, setNewProductOpeningQuantity] = useState("0");
  const [newProductReorderLevel, setNewProductReorderLevel] = useState("5");

  const inventoryQuery = useQuery(
    trpc.inventory.workspace.queryOptions({
      locationId: selectedLocationId || undefined,
    })
  );
  const data = inventoryQuery.data;

  const filteredItems = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!data) {
      return [];
    }

    if (!term) {
      return data.items;
    }

    return data.items.filter((item) =>
      [
        item.name,
        item.sku,
        item.barcode,
        item.category,
        item.brand,
        item.supplier,
        item.status,
      ]
        .filter(Boolean)
        .some((value) => value?.toLowerCase().includes(term))
    );
  }, [data, search]);

  const selectedItem =
    filteredItems.find((item) => item.inventoryItemId === selectedInventoryItemId) ??
    filteredItems[0] ??
    null;
  const parsedAdjustmentDelta = Number(adjustmentDelta);
  const parsedProductCostPrice = Number(newProductCostPrice);
  const parsedProductSellingPrice = Number(newProductSellingPrice);
  const parsedOpeningQuantity = Number(newProductOpeningQuantity);
  const parsedReorderLevel = Number(newProductReorderLevel);
  const canRecordAdjustment =
    Boolean(selectedItem) &&
    canOperate(data) &&
    Number.isInteger(parsedAdjustmentDelta) &&
    parsedAdjustmentDelta !== 0 &&
    adjustmentReason.trim().length >= 3;
  const canCreateProduct =
    canOperate(data) &&
    newProductName.trim().length >= 2 &&
    newProductSku.trim().length >= 2 &&
    Number.isFinite(parsedProductCostPrice) &&
    parsedProductCostPrice >= 0 &&
    Number.isFinite(parsedProductSellingPrice) &&
    parsedProductSellingPrice > 0 &&
    parsedProductSellingPrice >= parsedProductCostPrice &&
    Number.isInteger(parsedOpeningQuantity) &&
    parsedOpeningQuantity >= 0 &&
    Number.isInteger(parsedReorderLevel) &&
    parsedReorderLevel >= 0;

  const createProductMutation = useMutation(
    trpc.inventory.createProduct.mutationOptions({
      onSuccess: async (result) => {
        setNewProductName("");
        setNewProductSku("");
        setNewProductBarcode("");
        setNewProductCategory("");
        setNewProductBrand("");
        setNewProductSupplier("");
        setNewProductCostPrice("");
        setNewProductSellingPrice("");
        setNewProductOpeningQuantity("0");
        setNewProductReorderLevel("5");
        setSelectedInventoryItemId(result.inventoryItemId);
        toast.success("Product created", {
          description: `${result.name} is stocked at ${result.locationName}.`,
        });
        await queryClient.invalidateQueries();
        router.refresh();
      },
      onError: (error) => {
        toast.error("Product was not created", {
          description: getErrorMessage(error),
        });
      },
    })
  );
  const adjustmentMutation = useMutation(
    trpc.inventory.recordAdjustment.mutationOptions({
      onSuccess: async (result) => {
        setAdjustmentDelta("");
        setAdjustmentReason("Count correction");
        toast.success("Inventory adjusted", {
          description: `${result.productName} is now ${result.afterQuantity} units.`,
        });
        await queryClient.invalidateQueries();
        router.refresh();
      },
      onError: (error) => {
        toast.error("Adjustment was not saved", {
          description: getErrorMessage(error),
        });
      },
    })
  );

  async function handleCreateProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!data || !canCreateProduct) {
      return;
    }

    await createProductMutation.mutateAsync({
      locationId: data.location.id,
      name: newProductName,
      sku: newProductSku,
      barcode: newProductBarcode || null,
      categoryName: newProductCategory || null,
      brandName: newProductBrand || null,
      supplierName: newProductSupplier || null,
      costPrice: parsedProductCostPrice,
      sellingPrice: parsedProductSellingPrice,
      openingQuantity: parsedOpeningQuantity,
      reorderLevel: parsedReorderLevel,
    });
  }

  async function handleRecordAdjustment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedItem || !canRecordAdjustment) {
      return;
    }

    await adjustmentMutation.mutateAsync({
      locationId: data?.location.id,
      inventoryItemId: selectedItem.inventoryItemId,
      quantityDelta: parsedAdjustmentDelta,
      reason: adjustmentReason,
    });
  }

  if (inventoryQuery.isPending) {
    return (
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Inventory</CardTitle>
          <CardDescription>Loading current stock position.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-40 rounded-lg bg-muted" />
        </CardContent>
      </Card>
    );
  }

  if (inventoryQuery.isError || !data) {
    return (
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Inventory Unavailable</CardTitle>
          <CardDescription>{getErrorMessage(inventoryQuery.error)}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Location Stock</CardTitle>
          <CardDescription>
            {data.location.name} has {data.items.length} active inventory items.
          </CardDescription>
          <CardAction>
            <Badge variant="secondary">{data.location.type}</Badge>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <ToggleGroup
            value={[data.location.id]}
            onValueChange={(value) => {
              if (value[0]) {
                setSelectedLocationId(value[0]);
                setSelectedInventoryItemId("");
                setSearch("");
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

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="flex flex-col gap-4">
          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Stock Levels</CardTitle>
              <CardDescription>
                Search products, suppliers, categories, barcode, or stock status.
              </CardDescription>
              <CardAction>
                <div className="rounded-lg bg-muted p-2">
                  <MapPinIcon />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute left-2.5 top-2 text-muted-foreground" />
                <Input
                  className="pl-8"
                  placeholder="Search inventory"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>

              <div className="grid gap-2">
                {filteredItems.length > 0 ? (
                  filteredItems.map((item) => (
                    <button
                      key={item.inventoryItemId}
                      type="button"
                      className={cn(
                        "grid gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-muted lg:grid-cols-[1fr_8rem_8rem]",
                        selectedItem?.inventoryItemId === item.inventoryItemId &&
                          "border-primary bg-muted"
                      )}
                      onClick={() => setSelectedInventoryItemId(item.inventoryItemId)}
                    >
                      <div className="flex min-w-0 flex-col gap-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="truncate font-medium">{item.name}</div>
                            <div className="font-mono text-xs text-muted-foreground">
                              {item.sku}
                            </div>
                          </div>
                          <Badge variant={getStockBadgeVariant(item)}>
                            {item.status}
                          </Badge>
                        </div>
                        <div className="h-2 overflow-hidden rounded-lg bg-muted">
                          <div
                            className={cn("h-full rounded-lg", getStockBarClass(item))}
                            style={{ width: `${getStockShare(item)}%` }}
                          />
                        </div>
                        <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                          <span>{item.category}</span>
                          <span>{item.brand}</span>
                          <span>{item.supplier}</span>
                        </div>
                      </div>
                      <div className="text-sm lg:text-right">
                        <div className="font-medium tabular-nums">
                          {item.stock} units
                        </div>
                        <div className="text-muted-foreground">
                          Reorder at {item.reorderLevel}
                        </div>
                      </div>
                      <div className="text-sm lg:text-right">
                        <div className="font-medium tabular-nums">
                          {item.stockValue}
                        </div>
                        <div className="text-muted-foreground">
                          Cost value
                        </div>
                      </div>
                    </button>
                  ))
                ) : (
                  <div className="rounded-lg border p-4">
                    <div className="font-medium">No matching inventory</div>
                    <div className="text-sm text-muted-foreground">
                      Adjust the search term or switch locations.
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Category Pressure</CardTitle>
              <CardDescription>
                Categories with the most low-stock exposure.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {data.categoryPressure.length > 0 ? (
                data.categoryPressure.map((category, index) => (
                  <div key={category.label} className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate font-medium">
                          {category.label}
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {category.skuCount} SKUs, {category.units} units
                        </div>
                      </div>
                      <Badge variant="outline">
                        {category.lowStockCount} low
                      </Badge>
                    </div>
                    <div className="h-2 overflow-hidden rounded-lg bg-muted">
                      <div
                        className={cn(
                          "h-full rounded-lg",
                          chartFills[index % chartFills.length]
                        )}
                        style={{ width: `${category.share}%` }}
                      />
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-lg border p-4">
                  <div className="font-medium">No category data</div>
                  <div className="text-sm text-muted-foreground">
                    Active inventory will appear here.
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Create Product</CardTitle>
              <CardDescription>
                Add a sellable SKU with opening stock at {data.location.name}.
              </CardDescription>
              <CardAction>
                <Badge variant={canOperate(data) ? "secondary" : "outline"}>
                  {data.role}
                </Badge>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <datalist id="inventory-categories">
                {data.catalogReferences.categories.map((category) => (
                  <option key={category} value={category} />
                ))}
              </datalist>
              <datalist id="inventory-brands">
                {data.catalogReferences.brands.map((brand) => (
                  <option key={brand} value={brand} />
                ))}
              </datalist>
              <datalist id="inventory-suppliers">
                {data.catalogReferences.suppliers.map((supplier) => (
                  <option key={supplier} value={supplier} />
                ))}
              </datalist>

              {canOperate(data) ? (
                <form className="flex flex-col gap-3" onSubmit={handleCreateProduct}>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                    <div className="flex flex-col gap-2">
                      <label className="text-sm font-medium" htmlFor="product-name">
                        Product
                      </label>
                      <Input
                        id="product-name"
                        value={newProductName}
                        onChange={(event) => setNewProductName(event.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="text-sm font-medium" htmlFor="product-sku">
                        SKU
                      </label>
                      <Input
                        id="product-sku"
                        value={newProductSku}
                        onChange={(event) => setNewProductSku(event.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label
                        className="text-sm font-medium"
                        htmlFor="product-barcode"
                      >
                        Barcode
                      </label>
                      <Input
                        id="product-barcode"
                        value={newProductBarcode}
                        onChange={(event) =>
                          setNewProductBarcode(event.target.value)
                        }
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label
                        className="text-sm font-medium"
                        htmlFor="product-category"
                      >
                        Category
                      </label>
                      <Input
                        id="product-category"
                        list="inventory-categories"
                        value={newProductCategory}
                        onChange={(event) =>
                          setNewProductCategory(event.target.value)
                        }
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="text-sm font-medium" htmlFor="product-brand">
                        Brand
                      </label>
                      <Input
                        id="product-brand"
                        list="inventory-brands"
                        value={newProductBrand}
                        onChange={(event) => setNewProductBrand(event.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label
                        className="text-sm font-medium"
                        htmlFor="product-supplier"
                      >
                        Supplier
                      </label>
                      <Input
                        id="product-supplier"
                        list="inventory-suppliers"
                        value={newProductSupplier}
                        onChange={(event) =>
                          setNewProductSupplier(event.target.value)
                        }
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="text-sm font-medium" htmlFor="product-cost">
                        Cost
                      </label>
                      <Input
                        id="product-cost"
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        value={newProductCostPrice}
                        onChange={(event) =>
                          setNewProductCostPrice(event.target.value)
                        }
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="text-sm font-medium" htmlFor="product-price">
                        Price
                      </label>
                      <Input
                        id="product-price"
                        type="number"
                        min="0.01"
                        step="0.01"
                        inputMode="decimal"
                        value={newProductSellingPrice}
                        onChange={(event) =>
                          setNewProductSellingPrice(event.target.value)
                        }
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label
                        className="text-sm font-medium"
                        htmlFor="product-opening-quantity"
                      >
                        Opening stock
                      </label>
                      <Input
                        id="product-opening-quantity"
                        type="number"
                        min="0"
                        step="1"
                        inputMode="numeric"
                        value={newProductOpeningQuantity}
                        onChange={(event) =>
                          setNewProductOpeningQuantity(event.target.value)
                        }
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label
                        className="text-sm font-medium"
                        htmlFor="product-reorder-level"
                      >
                        Reorder level
                      </label>
                      <Input
                        id="product-reorder-level"
                        type="number"
                        min="0"
                        step="1"
                        inputMode="numeric"
                        value={newProductReorderLevel}
                        onChange={(event) =>
                          setNewProductReorderLevel(event.target.value)
                        }
                      />
                    </div>
                  </div>
                  <Button
                    type="submit"
                    disabled={!canCreateProduct || createProductMutation.isPending}
                  >
                    <PlusIcon data-icon="inline-start" />
                    {createProductMutation.isPending ? "Creating" : "Create Product"}
                  </Button>
                </form>
              ) : (
                <div className="rounded-lg border p-3 text-sm text-muted-foreground">
                  Your role can view inventory, but cannot create products.
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Inventory Adjustment</CardTitle>
              <CardDescription>
                Record count corrections, damage, shrinkage, or opening balances.
              </CardDescription>
              <CardAction>
                <Badge variant={canOperate(data) ? "secondary" : "outline"}>
                  {data.role}
                </Badge>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {selectedItem ? (
                <div className="rounded-lg border p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate font-medium">
                        {selectedItem.name}
                      </div>
                      <div className="font-mono text-xs text-muted-foreground">
                        {selectedItem.sku}
                      </div>
                    </div>
                    <Badge variant={getStockBadgeVariant(selectedItem)}>
                      {selectedItem.stock} units
                    </Badge>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <div className="text-muted-foreground">Unit cost</div>
                      <div className="font-medium tabular-nums">
                        {selectedItem.cost}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Selling price</div>
                      <div className="font-medium tabular-nums">
                        {selectedItem.price}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border p-4">
                  <div className="font-medium">Select an item</div>
                  <div className="text-sm text-muted-foreground">
                    Choose a stock row before recording an adjustment.
                  </div>
                </div>
              )}

              {canOperate(data) ? (
                <form className="flex flex-col gap-3" onSubmit={handleRecordAdjustment}>
                  <div className="grid gap-3 sm:grid-cols-[8rem_1fr] xl:grid-cols-1">
                    <div className="flex flex-col gap-2">
                      <label className="text-sm font-medium" htmlFor="quantity-delta">
                        Quantity change
                      </label>
                      <Input
                        id="quantity-delta"
                        type="number"
                        step="1"
                        inputMode="numeric"
                        value={adjustmentDelta}
                        placeholder="-2 or 12"
                        onChange={(event) => setAdjustmentDelta(event.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="text-sm font-medium" htmlFor="adjustment-reason">
                        Reason
                      </label>
                      <Input
                        id="adjustment-reason"
                        value={adjustmentReason}
                        onChange={(event) => setAdjustmentReason(event.target.value)}
                      />
                    </div>
                  </div>
                  <Button
                    type="submit"
                    disabled={!canRecordAdjustment || adjustmentMutation.isPending}
                  >
                    <ClipboardListIcon data-icon="inline-start" />
                    {adjustmentMutation.isPending ? "Saving" : "Record Adjustment"}
                  </Button>
                </form>
              ) : (
                <div className="rounded-lg border p-3 text-sm text-muted-foreground">
                  Your role can view inventory, but cannot record adjustments.
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Recent Movements</CardTitle>
              <CardDescription>
                Latest stock-changing activity at {data.location.name}.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col">
              {data.recentMovements.length > 0 ? (
                data.recentMovements.map((movement, index) => (
                  <div key={movement.id}>
                    <div className="grid gap-3 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="truncate font-medium">
                            {movement.productName}
                          </div>
                          <div className="font-mono text-xs text-muted-foreground">
                            {movement.sku}
                          </div>
                        </div>
                        <Badge
                          variant={movement.quantity < 0 ? "outline" : "secondary"}
                        >
                          {movement.quantity > 0 ? (
                            <ArrowUpRightIcon data-icon="inline-start" />
                          ) : (
                            <ArrowDownRightIcon data-icon="inline-start" />
                          )}
                          {movement.quantity}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                        <span>{movement.type}</span>
                        <span>{movement.referenceNo}</span>
                        <span>{movement.staffMember}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="text-muted-foreground">
                          {movement.reason}
                        </span>
                        <span className="font-medium tabular-nums">
                          {movement.beforeQuantity} to {movement.afterQuantity}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <CheckCircle2Icon />
                        {movement.createdAt}
                      </div>
                    </div>
                    {index < data.recentMovements.length - 1 ? <Separator /> : null}
                  </div>
                ))
              ) : (
                <div className="rounded-lg border p-4">
                  <div className="font-medium">No movements yet</div>
                  <div className="text-sm text-muted-foreground">
                    Sales, receiving, transfers, and adjustments will appear here.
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
