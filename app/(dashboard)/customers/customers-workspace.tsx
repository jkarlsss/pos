"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheckIcon,
  CalendarDaysIcon,
  ClipboardListIcon,
  ContactIcon,
  PlusIcon,
  ReceiptTextIcon,
  SearchIcon,
  SparklesIcon,
  StarIcon,
  UserPlusIcon,
  UsersIcon,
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
  CustomerProfile,
  CustomersWorkspaceData,
  CustomerWorkspaceMetric,
} from "@/lib/customers/customers-service";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";

type CustomerTypeFilter = "ALL" | CustomerProfile["customerType"];

const metricIcons: Record<CustomerWorkspaceMetric["icon"], React.ComponentType> = {
  customers: UsersIcon,
  vip: BadgeCheckIcon,
  points: SparklesIcon,
  repeat: ReceiptTextIcon,
};

const chartFills = [
  "bg-chart-1",
  "bg-chart-2",
  "bg-chart-3",
  "bg-chart-4",
  "bg-chart-5",
] as const;

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Customer action failed.";
}

function canAdjustLoyalty(data: CustomersWorkspaceData | undefined) {
  return data?.role === "OWNER" || data?.role === "MANAGER";
}

function getCustomerBadgeVariant(customer: CustomerProfile) {
  if (customer.customerType === "VIP") {
    return "default" as const;
  }

  if (customer.saleCount > 1) {
    return "secondary" as const;
  }

  return "outline" as const;
}

export function CustomersWorkspace() {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<CustomerTypeFilter>("ALL");
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newCustomerType, setNewCustomerType] =
    useState<CustomerProfile["customerType"]>("REGULAR");
  const [pointsDelta, setPointsDelta] = useState("");
  const [pointsReason, setPointsReason] = useState("Manual loyalty correction");

  const customersQuery = useQuery(trpc.customers.workspace.queryOptions());
  const data = customersQuery.data;

  const filteredCustomers = useMemo(() => {
    if (!data) {
      return [];
    }

    const term = search.trim().toLowerCase();

    return data.customers.filter((customer) => {
      const matchesType =
        typeFilter === "ALL" || customer.customerType === typeFilter;
      const matchesSearch =
        !term ||
        [
          customer.name,
          customer.email,
          customer.phone,
          customer.address,
          customer.contactLine,
          customer.customerTypeLabel,
        ].some((value) => value.toLowerCase().includes(term));

      return matchesType && matchesSearch;
    });
  }, [data, search, typeFilter]);

  const selectedCustomer =
    filteredCustomers.find((customer) => customer.id === selectedCustomerId) ??
    filteredCustomers[0] ??
    null;
  const parsedPointsDelta = Number(pointsDelta);
  const canCreateCustomer =
    newName.trim().length >= 2 && (newEmail.trim().length > 0 || newPhone.trim().length > 0);
  const canSubmitLoyalty =
    Boolean(selectedCustomer) &&
    canAdjustLoyalty(data) &&
    Number.isInteger(parsedPointsDelta) &&
    parsedPointsDelta !== 0 &&
    pointsReason.trim().length >= 3;

  const createCustomerMutation = useMutation(
    trpc.customers.create.mutationOptions({
      onSuccess: async (result) => {
        setSelectedCustomerId(result.id);
        setNewName("");
        setNewEmail("");
        setNewPhone("");
        setNewAddress("");
        setNewCustomerType("REGULAR");
        toast.success("Customer created", {
          description: `${result.name} is ready for sale attachment.`,
        });
        await queryClient.invalidateQueries();
        router.refresh();
      },
      onError: (error) => {
        toast.error("Customer was not created", {
          description: getErrorMessage(error),
        });
      },
    })
  );
  const adjustLoyaltyMutation = useMutation(
    trpc.customers.adjustLoyalty.mutationOptions({
      onSuccess: async (result) => {
        setPointsDelta("");
        setPointsReason("Manual loyalty correction");
        toast.success("Loyalty updated", {
          description: `${result.name} now has ${result.loyaltyPoints} points.`,
        });
        await queryClient.invalidateQueries();
        router.refresh();
      },
      onError: (error) => {
        toast.error("Loyalty was not updated", {
          description: getErrorMessage(error),
        });
      },
    })
  );

  async function handleCreateCustomer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canCreateCustomer) {
      return;
    }

    await createCustomerMutation.mutateAsync({
      name: newName,
      email: newEmail || null,
      phone: newPhone || null,
      address: newAddress || null,
      customerType: newCustomerType,
    });
  }

  async function handleAdjustLoyalty(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedCustomer || !canSubmitLoyalty) {
      return;
    }

    await adjustLoyaltyMutation.mutateAsync({
      customerId: selectedCustomer.id,
      pointsDelta: parsedPointsDelta,
      reason: pointsReason,
    });
  }

  if (customersQuery.isPending) {
    return (
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Customers</CardTitle>
          <CardDescription>Loading customer profiles.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-40 rounded-lg bg-muted" />
        </CardContent>
      </Card>
    );
  }

  if (customersQuery.isError || !data) {
    return (
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Customers Unavailable</CardTitle>
          <CardDescription>{getErrorMessage(customersQuery.error)}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Customer Book</CardTitle>
          <CardDescription>{data.summaryLine}</CardDescription>
          <CardAction>
            <Badge variant="secondary">{data.role}</Badge>
          </CardAction>
        </CardHeader>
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
              <CardTitle>Profiles</CardTitle>
              <CardDescription>
                {filteredCustomers.length} matching customer profiles.
              </CardDescription>
              <CardAction>
                <div className="rounded-lg bg-muted p-2">
                  <ContactIcon />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="grid gap-2 lg:grid-cols-[1fr_auto]">
                <div className="relative">
                  <SearchIcon className="pointer-events-none absolute left-2.5 top-2 text-muted-foreground" />
                  <Input
                    className="pl-8"
                    placeholder="Search name, email, phone"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>
                <ToggleGroup
                  value={[typeFilter]}
                  onValueChange={(value) => {
                    if (value[0]) {
                      setTypeFilter(value[0] as CustomerTypeFilter);
                      setSelectedCustomerId("");
                    }
                  }}
                  variant="outline"
                  spacing={2}
                  className="flex flex-wrap justify-start"
                >
                  <ToggleGroupItem value="ALL">All</ToggleGroupItem>
                  <ToggleGroupItem value="REGULAR">Regular</ToggleGroupItem>
                  <ToggleGroupItem value="VIP">VIP</ToggleGroupItem>
                </ToggleGroup>
              </div>

              <div className="grid gap-2">
                {filteredCustomers.length > 0 ? (
                  filteredCustomers.map((customer) => (
                    <button
                      key={customer.id}
                      type="button"
                      className={cn(
                        "grid gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-muted lg:grid-cols-[1fr_8rem_8rem]",
                        selectedCustomer?.id === customer.id &&
                          "border-primary bg-muted"
                      )}
                      onClick={() => setSelectedCustomerId(customer.id)}
                    >
                      <div className="flex min-w-0 flex-col gap-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="truncate font-medium">
                              {customer.name}
                            </div>
                            <div className="truncate text-sm text-muted-foreground">
                              {customer.contactLine}
                            </div>
                          </div>
                          <Badge variant={getCustomerBadgeVariant(customer)}>
                            {customer.customerTypeLabel}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                          <span>{customer.lastVisit}</span>
                          <span>{customer.address}</span>
                        </div>
                      </div>
                      <div className="text-sm lg:text-right">
                        <div className="font-medium tabular-nums">
                          {customer.totalSpent}
                        </div>
                        <div className="text-muted-foreground">
                          {customer.saleCount} receipts
                        </div>
                      </div>
                      <div className="text-sm lg:text-right">
                        <div className="font-medium tabular-nums">
                          {customer.loyaltyPoints}
                        </div>
                        <div className="text-muted-foreground">Points</div>
                      </div>
                    </button>
                  ))
                ) : (
                  <div className="rounded-lg border p-4">
                    <div className="font-medium">No customers found</div>
                    <div className="text-sm text-muted-foreground">
                      Create a customer or adjust the filters.
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Create Profile</CardTitle>
              <CardDescription>
                Add a customer for receipt attachment and loyalty tracking.
              </CardDescription>
              <CardAction>
                <div className="rounded-lg bg-muted p-2">
                  <UserPlusIcon />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent>
              <form className="flex flex-col gap-3" onSubmit={handleCreateCustomer}>
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="flex flex-col gap-2">
                    <label className="text-sm font-medium" htmlFor="customer-name">
                      Name
                    </label>
                    <Input
                      id="customer-name"
                      value={newName}
                      onChange={(event) => setNewName(event.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <div className="text-sm font-medium">Type</div>
                    <ToggleGroup
                      value={[newCustomerType]}
                      onValueChange={(value) => {
                        if (value[0]) {
                          setNewCustomerType(value[0] as CustomerProfile["customerType"]);
                        }
                      }}
                      variant="outline"
                      spacing={2}
                      className="grid w-full grid-cols-2 gap-2"
                    >
                      <ToggleGroupItem value="REGULAR">Regular</ToggleGroupItem>
                      <ToggleGroupItem value="VIP">VIP</ToggleGroupItem>
                    </ToggleGroup>
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-sm font-medium" htmlFor="customer-email">
                      Email
                    </label>
                    <Input
                      id="customer-email"
                      type="email"
                      value={newEmail}
                      onChange={(event) => setNewEmail(event.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-sm font-medium" htmlFor="customer-phone">
                      Phone
                    </label>
                    <Input
                      id="customer-phone"
                      value={newPhone}
                      onChange={(event) => setNewPhone(event.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2 md:col-span-2">
                    <label className="text-sm font-medium" htmlFor="customer-address">
                      Address
                    </label>
                    <Input
                      id="customer-address"
                      value={newAddress}
                      onChange={(event) => setNewAddress(event.target.value)}
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  disabled={!canCreateCustomer || createCustomerMutation.isPending}
                >
                  <PlusIcon data-icon="inline-start" />
                  {createCustomerMutation.isPending ? "Creating" : "Create Customer"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Profile Detail</CardTitle>
              <CardDescription>Spend, loyalty, and service history.</CardDescription>
              {selectedCustomer ? (
                <CardAction>
                  <Badge variant={getCustomerBadgeVariant(selectedCustomer)}>
                    {selectedCustomer.customerTypeLabel}
                  </Badge>
                </CardAction>
              ) : null}
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {selectedCustomer ? (
                <>
                  <div className="rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate font-medium">
                          {selectedCustomer.name}
                        </div>
                        <div className="truncate text-sm text-muted-foreground">
                          {selectedCustomer.contactLine}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-semibold tabular-nums">
                          {selectedCustomer.loyaltyPoints}
                        </div>
                        <div className="text-sm text-muted-foreground">Points</div>
                      </div>
                    </div>
                    <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-1">
                      <div>
                        <div className="text-muted-foreground">Total spent</div>
                        <div className="font-medium tabular-nums">
                          {selectedCustomer.totalSpent}
                        </div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Average ticket</div>
                        <div className="font-medium tabular-nums">
                          {selectedCustomer.averageTicket}
                        </div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Gross profit</div>
                        <div className="font-medium tabular-nums">
                          {selectedCustomer.grossProfit}
                        </div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Last visit</div>
                        <div className="font-medium">{selectedCustomer.lastVisit}</div>
                      </div>
                    </div>
                  </div>

                  {canAdjustLoyalty(data) ? (
                    <form className="flex flex-col gap-3" onSubmit={handleAdjustLoyalty}>
                      <div className="grid gap-3 sm:grid-cols-[8rem_1fr] xl:grid-cols-1">
                        <div className="flex flex-col gap-2">
                          <label className="text-sm font-medium" htmlFor="points-delta">
                            Points
                          </label>
                          <Input
                            id="points-delta"
                            type="number"
                            step="1"
                            inputMode="numeric"
                            placeholder="-20 or 50"
                            value={pointsDelta}
                            onChange={(event) => setPointsDelta(event.target.value)}
                          />
                        </div>
                        <div className="flex flex-col gap-2">
                          <label className="text-sm font-medium" htmlFor="points-reason">
                            Reason
                          </label>
                          <Input
                            id="points-reason"
                            value={pointsReason}
                            onChange={(event) => setPointsReason(event.target.value)}
                          />
                        </div>
                      </div>
                      <Button
                        type="submit"
                        variant="outline"
                        disabled={!canSubmitLoyalty || adjustLoyaltyMutation.isPending}
                      >
                        <StarIcon data-icon="inline-start" />
                        {adjustLoyaltyMutation.isPending
                          ? "Saving"
                          : "Adjust Loyalty"}
                      </Button>
                    </form>
                  ) : (
                    <div className="rounded-lg border p-3 text-sm text-muted-foreground">
                      Your role can view customers, but cannot adjust loyalty.
                    </div>
                  )}

                  <div className="flex flex-col">
                    <div className="mb-2 text-sm font-medium">Recent Receipts</div>
                    {selectedCustomer.recentSales.length > 0 ? (
                      selectedCustomer.recentSales.map((sale, index) => (
                        <div key={sale.id}>
                          <div className="grid gap-2 py-3">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="font-mono text-sm font-medium">
                                  {sale.receiptNumber}
                                </div>
                                <div className="truncate text-sm text-muted-foreground">
                                  {sale.location} - {sale.cashier}
                                </div>
                              </div>
                              <div className="text-right">
                                <div className="font-medium tabular-nums">
                                  {sale.total}
                                </div>
                                <div className="text-sm text-muted-foreground">
                                  {sale.status}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                              <CalendarDaysIcon />
                              {sale.createdAt}
                            </div>
                          </div>
                          {index < selectedCustomer.recentSales.length - 1 ? (
                            <Separator />
                          ) : null}
                        </div>
                      ))
                    ) : (
                      <div className="rounded-lg border p-4">
                        <div className="font-medium">No receipts yet</div>
                        <div className="text-sm text-muted-foreground">
                          Attach this customer during checkout to build history.
                        </div>
                      </div>
                    )}
                  </div>

                  {selectedCustomer.recentReturns.length > 0 ? (
                    <div className="flex flex-col">
                      <div className="mb-2 text-sm font-medium">Returns</div>
                      {selectedCustomer.recentReturns.map((saleReturn, index) => (
                        <div key={saleReturn.id}>
                          <div className="grid gap-2 py-3">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="font-mono text-sm font-medium">
                                  {saleReturn.returnNumber}
                                </div>
                                <div className="truncate text-sm text-muted-foreground">
                                  {saleReturn.reason}
                                </div>
                              </div>
                              <div className="font-medium tabular-nums">
                                {saleReturn.refundAmount}
                              </div>
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {saleReturn.createdAt}
                            </div>
                          </div>
                          {index < selectedCustomer.recentReturns.length - 1 ? (
                            <Separator />
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </>
              ) : (
                <div className="rounded-lg border p-4">
                  <div className="font-medium">No customer selected</div>
                  <div className="text-sm text-muted-foreground">
                    Select or create a customer to inspect loyalty history.
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Customer Mix</CardTitle>
              <CardDescription>Spend and points by profile type.</CardDescription>
              <CardAction>
                <div className="rounded-lg bg-muted p-2">
                  <ClipboardListIcon />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {data.typePressure.length > 0 ? (
                data.typePressure.map((type, index) => (
                  <div key={type.label} className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">
                          {type.label}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {type.customerCount} customers, {type.loyaltyPoints} points
                        </div>
                      </div>
                      <div className="text-sm font-medium tabular-nums">
                        {type.totalSpent}
                      </div>
                    </div>
                    <div className="h-2 overflow-hidden rounded-lg bg-muted">
                      <div
                        className={cn(
                          "h-full rounded-lg",
                          chartFills[index % chartFills.length]
                        )}
                        style={{ width: `${type.share}%` }}
                      />
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-lg border p-4">
                  <div className="font-medium">No customer mix yet</div>
                  <div className="text-sm text-muted-foreground">
                    Customer sales will appear here by profile type.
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
