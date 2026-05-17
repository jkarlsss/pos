"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2Icon,
  ClipboardListIcon,
  KeyRoundIcon,
  MapPinIcon,
  PlusIcon,
  SearchIcon,
  Settings2Icon,
  StoreIcon,
  UserPlusIcon,
  UsersIcon,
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
  SettingsLocation,
  SettingsMetric,
  SettingsWorkspaceData,
} from "@/lib/settings/settings-service";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";

type StaffRole = SettingsWorkspaceData["roleOptions"][number]["value"];
type LocationTypeValue =
  SettingsWorkspaceData["locationTypeOptions"][number]["value"];

const metricIcons: Record<SettingsMetric["icon"], React.ComponentType> = {
  locations: MapPinIcon,
  registers: ClipboardListIcon,
  staff: UsersIcon,
  plan: KeyRoundIcon,
};

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Settings action failed.";
}

function getLocationIcon(location: SettingsLocation) {
  return location.type === "STOCK_ONLY" ? WarehouseIcon : StoreIcon;
}

function getStatusVariant(isActive: boolean) {
  return isActive ? ("secondary" as const) : ("outline" as const);
}

function EmptyState({
  title,
  detail,
}: {
  title: string;
  detail: string;
}) {
  return (
    <div className="rounded-lg border p-4">
      <div className="font-medium">{title}</div>
      <div className="text-sm text-muted-foreground">{detail}</div>
    </div>
  );
}

function SettingsMetrics({ metrics }: { metrics: SettingsMetric[] }) {
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      {metrics.map((metric) => {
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
  );
}

export function SettingsWorkspace() {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [locationSearch, setLocationSearch] = useState("");
  const [newLocationName, setNewLocationName] = useState("");
  const [newLocationCode, setNewLocationCode] = useState("");
  const [newLocationAddress, setNewLocationAddress] = useState("");
  const [newLocationType, setNewLocationType] =
    useState<LocationTypeValue>("SELLING");
  const [selectedRegisterLocationId, setSelectedRegisterLocationId] =
    useState("");
  const [newRegisterName, setNewRegisterName] = useState("");
  const [newRegisterCode, setNewRegisterCode] = useState("");
  const [staffSearch, setStaffSearch] = useState("");
  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffEmail, setNewStaffEmail] = useState("");
  const [newStaffRole, setNewStaffRole] = useState<StaffRole>("CASHIER");
  const [newStaffLocationIds, setNewStaffLocationIds] = useState<string[]>([]);

  const settingsQuery = useQuery(trpc.settings.workspace.queryOptions());
  const data = settingsQuery.data;

  const filteredLocations = useMemo(() => {
    if (!data) {
      return [];
    }

    const term = locationSearch.trim().toLowerCase();

    if (!term) {
      return data.locations;
    }

    return data.locations.filter((location) =>
      [
        location.name,
        location.code,
        location.typeLabel,
        location.address,
      ].some((value) => value.toLowerCase().includes(term))
    );
  }, [data, locationSearch]);

  const filteredStaff = useMemo(() => {
    if (!data) {
      return [];
    }

    const term = staffSearch.trim().toLowerCase();

    if (!term) {
      return data.staff;
    }

    return data.staff.filter((staffMember) =>
      [
        staffMember.name,
        staffMember.email,
        staffMember.roleLabel,
        staffMember.status,
        ...staffMember.locationAccess.map((location) => location.name),
      ].some((value) => value.toLowerCase().includes(term))
    );
  }, [data, staffSearch]);

  const activeLocations = data?.locations.filter((location) => location.isActive) ?? [];
  const selectedRegisterLocation =
    activeLocations.find(
      (location) => location.id === selectedRegisterLocationId
    ) ??
    activeLocations[0] ??
    null;
  const canCreateLocation =
    newLocationName.trim().length >= 2 && newLocationCode.trim().length >= 2;
  const canCreateRegister =
    Boolean(selectedRegisterLocation) &&
    newRegisterName.trim().length >= 2 &&
    newRegisterCode.trim().length >= 2;
  const canInviteStaff =
    Boolean(data?.canManageStaff) &&
    newStaffName.trim().length >= 2 &&
    newStaffEmail.trim().length > 0 &&
    newStaffLocationIds.length > 0;

  const createLocationMutation = useMutation(
    trpc.settings.createLocation.mutationOptions({
      onSuccess: async (location) => {
        setNewLocationName("");
        setNewLocationCode("");
        setNewLocationAddress("");
        setNewLocationType("SELLING");
        toast.success("Location created", {
          description: `${location.name} is ready for registers and stock.`,
        });
        await queryClient.invalidateQueries(
          trpc.settings.workspace.queryFilter()
        );
        router.refresh();
      },
      onError: (error) => {
        toast.error("Location was not created", {
          description: getErrorMessage(error),
        });
      },
    })
  );
  const createRegisterMutation = useMutation(
    trpc.settings.createRegister.mutationOptions({
      onSuccess: async (register) => {
        setNewRegisterName("");
        setNewRegisterCode("");
        toast.success("Register created", {
          description: `${register.name} is available at ${register.locationName}.`,
        });
        await queryClient.invalidateQueries(
          trpc.settings.workspace.queryFilter()
        );
        router.refresh();
      },
      onError: (error) => {
        toast.error("Register was not created", {
          description: getErrorMessage(error),
        });
      },
    })
  );
  const inviteStaffMutation = useMutation(
    trpc.settings.inviteStaff.mutationOptions({
      onSuccess: async (staffMember) => {
        setNewStaffName("");
        setNewStaffEmail("");
        setNewStaffRole("CASHIER");
        setNewStaffLocationIds([]);
        toast.success("Staff access created", {
          description: `${staffMember.name} has ${staffMember.locationCount} location assignments.`,
        });
        await queryClient.invalidateQueries(
          trpc.settings.workspace.queryFilter()
        );
        router.refresh();
      },
      onError: (error) => {
        toast.error("Staff access was not created", {
          description: getErrorMessage(error),
        });
      },
    })
  );

  async function handleCreateLocation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canCreateLocation) {
      return;
    }

    await createLocationMutation.mutateAsync({
      name: newLocationName,
      code: newLocationCode,
      type: newLocationType,
      address: newLocationAddress || null,
    });
  }

  async function handleCreateRegister(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedRegisterLocation || !canCreateRegister) {
      return;
    }

    await createRegisterMutation.mutateAsync({
      locationId: selectedRegisterLocation.id,
      name: newRegisterName,
      code: newRegisterCode,
    });
  }

  async function handleInviteStaff(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canInviteStaff) {
      return;
    }

    await inviteStaffMutation.mutateAsync({
      name: newStaffName,
      email: newStaffEmail,
      role: newStaffRole,
      locationIds: newStaffLocationIds,
    });
  }

  if (settingsQuery.isPending) {
    return (
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Settings</CardTitle>
          <CardDescription>Loading organization controls.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-40 rounded-lg bg-muted" />
        </CardContent>
      </Card>
    );
  }

  if (settingsQuery.isError || !data) {
    return (
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Settings Unavailable</CardTitle>
          <CardDescription>{getErrorMessage(settingsQuery.error)}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle>Organization</CardTitle>
          <CardDescription>{data.summaryLine}</CardDescription>
          <CardAction>
            <Badge variant="secondary">{data.role}</Badge>
          </CardAction>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-3">
          <div>
            <div className="text-sm text-muted-foreground">Workspace</div>
            <div className="font-medium">{data.organization.name}</div>
            <div className="text-sm text-muted-foreground">
              {data.organization.slug}
            </div>
          </div>
          <div>
            <div className="text-sm text-muted-foreground">Subscription</div>
            <div className="font-medium">{data.subscription.plan}</div>
            <div className="text-sm text-muted-foreground">
              {data.subscription.status}
            </div>
          </div>
          <div>
            <div className="text-sm text-muted-foreground">Period Ends</div>
            <div className="font-medium">{data.subscription.currentPeriodEndsAt}</div>
            <div className="text-sm text-muted-foreground">
              App-owned membership
            </div>
          </div>
        </CardContent>
      </Card>

      <SettingsMetrics metrics={data.metrics} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_28rem]">
        <div className="flex flex-col gap-4">
          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Locations</CardTitle>
              <CardDescription>
                Selling floors and stockrooms available to the organization.
              </CardDescription>
              <CardAction>
                <div className="rounded-lg bg-muted p-2">
                  <MapPinIcon />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <form className="flex flex-col gap-3" onSubmit={handleCreateLocation}>
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="flex flex-col gap-2">
                    <label className="text-sm font-medium" htmlFor="location-name">
                      Name
                    </label>
                    <Input
                      id="location-name"
                      value={newLocationName}
                      onChange={(event) => setNewLocationName(event.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-sm font-medium" htmlFor="location-code">
                      Code
                    </label>
                    <Input
                      id="location-code"
                      value={newLocationCode}
                      onChange={(event) => setNewLocationCode(event.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <div className="text-sm font-medium">Type</div>
                    <ToggleGroup
                      value={[newLocationType]}
                      onValueChange={(value) => {
                        if (value[0]) {
                          setNewLocationType(value[0] as LocationTypeValue);
                        }
                      }}
                      variant="outline"
                      spacing={2}
                      className="grid w-full grid-cols-2 gap-2"
                    >
                      {data.locationTypeOptions.map((option) => (
                        <ToggleGroupItem key={option.value} value={option.value}>
                          {option.label}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  </div>
                  <div className="flex flex-col gap-2">
                    <label
                      className="text-sm font-medium"
                      htmlFor="location-address"
                    >
                      Address
                    </label>
                    <Input
                      id="location-address"
                      value={newLocationAddress}
                      onChange={(event) =>
                        setNewLocationAddress(event.target.value)
                      }
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  disabled={!canCreateLocation || createLocationMutation.isPending}
                >
                  <PlusIcon data-icon="inline-start" />
                  {createLocationMutation.isPending
                    ? "Creating"
                    : "Create Location"}
                </Button>
              </form>

              <Separator />

              <div className="relative">
                <SearchIcon className="pointer-events-none absolute left-2.5 top-2 text-muted-foreground" />
                <Input
                  className="pl-8"
                  placeholder="Search locations"
                  value={locationSearch}
                  onChange={(event) => setLocationSearch(event.target.value)}
                />
              </div>

              <div className="grid gap-2">
                {filteredLocations.length > 0 ? (
                  filteredLocations.map((location) => {
                    const LocationIcon = getLocationIcon(location);

                    return (
                      <div key={location.id} className="rounded-lg border p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 gap-3">
                            <div className="rounded-lg bg-muted p-2">
                              <LocationIcon />
                            </div>
                            <div className="min-w-0">
                              <div className="truncate font-medium">
                                {location.name}
                              </div>
                              <div className="truncate text-sm text-muted-foreground">
                                {location.code} - {location.address}
                              </div>
                            </div>
                          </div>
                          <Badge variant={getStatusVariant(location.isActive)}>
                            {location.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </div>
                        <div className="mt-3 grid gap-2 text-sm sm:grid-cols-4">
                          <div>
                            <div className="text-muted-foreground">Type</div>
                            <div className="font-medium">{location.typeLabel}</div>
                          </div>
                          <div>
                            <div className="text-muted-foreground">Registers</div>
                            <div className="font-medium tabular-nums">
                              {location.activeRegisterCount}/{location.registerCount}
                            </div>
                          </div>
                          <div>
                            <div className="text-muted-foreground">Staff</div>
                            <div className="font-medium tabular-nums">
                              {location.staffAccessCount}
                            </div>
                          </div>
                          <div>
                            <div className="text-muted-foreground">Items</div>
                            <div className="font-medium tabular-nums">
                              {location.inventoryItemCount}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <EmptyState
                    title="No locations found"
                    detail="Create a location or adjust the search."
                  />
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Registers</CardTitle>
              <CardDescription>
                Checkout stations assigned to active selling locations.
              </CardDescription>
              <CardAction>
                <div className="rounded-lg bg-muted p-2">
                  <ClipboardListIcon />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <form className="flex flex-col gap-3" onSubmit={handleCreateRegister}>
                {activeLocations.length > 0 ? (
                  <ToggleGroup
                    value={[selectedRegisterLocation?.id ?? ""]}
                    onValueChange={(value) => {
                      if (value[0]) {
                        setSelectedRegisterLocationId(value[0]);
                      }
                    }}
                    variant="outline"
                    spacing={2}
                    className="grid w-full gap-2 md:grid-cols-3"
                  >
                    {activeLocations.map((location) => (
                      <ToggleGroupItem
                        key={location.id}
                        value={location.id}
                        className="w-full justify-start"
                      >
                        <StoreIcon data-icon="inline-start" />
                        <span className="truncate">{location.name}</span>
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                ) : (
                  <EmptyState
                    title="No active locations"
                    detail="Create an active selling location before adding registers."
                  />
                )}
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="flex flex-col gap-2">
                    <label className="text-sm font-medium" htmlFor="register-name">
                      Name
                    </label>
                    <Input
                      id="register-name"
                      value={newRegisterName}
                      onChange={(event) => setNewRegisterName(event.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-sm font-medium" htmlFor="register-code">
                      Code
                    </label>
                    <Input
                      id="register-code"
                      value={newRegisterCode}
                      onChange={(event) => setNewRegisterCode(event.target.value)}
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  variant="outline"
                  disabled={!canCreateRegister || createRegisterMutation.isPending}
                >
                  <PlusIcon data-icon="inline-start" />
                  {createRegisterMutation.isPending
                    ? "Creating"
                    : "Create Register"}
                </Button>
              </form>

              <Separator />

              <div className="grid gap-2">
                {data.registers.length > 0 ? (
                  data.registers.map((register) => (
                    <div key={register.id} className="rounded-lg border p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="truncate font-medium">
                            {register.name}
                          </div>
                          <div className="truncate text-sm text-muted-foreground">
                            {register.locationName} - {register.code}
                          </div>
                        </div>
                        <Badge variant={getStatusVariant(register.isActive)}>
                          {register.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2 text-sm text-muted-foreground">
                        <span>{register.openSessionCount} open sessions</span>
                        <span>Created {register.createdAt}</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <EmptyState
                    title="No registers yet"
                    detail="Create a register for checkout operations."
                  />
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Staff Access</CardTitle>
              <CardDescription>
                Roles and location assignments for the organization.
              </CardDescription>
              <CardAction>
                <div className="rounded-lg bg-muted p-2">
                  <UsersIcon />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {data.canManageStaff ? (
                <form className="flex flex-col gap-3" onSubmit={handleInviteStaff}>
                  <div className="grid gap-3">
                    <div className="flex flex-col gap-2">
                      <label className="text-sm font-medium" htmlFor="staff-name">
                        Name
                      </label>
                      <Input
                        id="staff-name"
                        value={newStaffName}
                        onChange={(event) => setNewStaffName(event.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="text-sm font-medium" htmlFor="staff-email">
                        Email
                      </label>
                      <Input
                        id="staff-email"
                        type="email"
                        value={newStaffEmail}
                        onChange={(event) => setNewStaffEmail(event.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <div className="text-sm font-medium">Role</div>
                      <ToggleGroup
                        value={[newStaffRole]}
                        onValueChange={(value) => {
                          if (value[0]) {
                            setNewStaffRole(value[0] as StaffRole);
                          }
                        }}
                        variant="outline"
                        spacing={2}
                        className="grid w-full grid-cols-2 gap-2"
                      >
                        {data.roleOptions.map((option) => (
                          <ToggleGroupItem key={option.value} value={option.value}>
                            {option.label}
                          </ToggleGroupItem>
                        ))}
                      </ToggleGroup>
                    </div>
                    <div className="flex flex-col gap-2">
                      <div className="text-sm font-medium">Locations</div>
                      <ToggleGroup
                        multiple
                        value={newStaffLocationIds}
                        onValueChange={(value) =>
                          setNewStaffLocationIds([...value])
                        }
                        variant="outline"
                        spacing={2}
                        className="grid w-full gap-2"
                      >
                        {activeLocations.map((location) => (
                          <ToggleGroupItem
                            key={location.id}
                            value={location.id}
                            className="w-full justify-start"
                          >
                            <CheckCircle2Icon data-icon="inline-start" />
                            <span className="truncate">{location.name}</span>
                          </ToggleGroupItem>
                        ))}
                      </ToggleGroup>
                    </div>
                  </div>
                  <Button
                    type="submit"
                    disabled={!canInviteStaff || inviteStaffMutation.isPending}
                  >
                    <UserPlusIcon data-icon="inline-start" />
                    {inviteStaffMutation.isPending ? "Creating" : "Create Access"}
                  </Button>
                </form>
              ) : (
                <EmptyState
                  title="Owner access required"
                  detail="Managers can view staff and assignments, but owners create access."
                />
              )}

              <Separator />

              <div className="relative">
                <SearchIcon className="pointer-events-none absolute left-2.5 top-2 text-muted-foreground" />
                <Input
                  className="pl-8"
                  placeholder="Search staff"
                  value={staffSearch}
                  onChange={(event) => setStaffSearch(event.target.value)}
                />
              </div>

              <div className="flex flex-col">
                {filteredStaff.length > 0 ? (
                  filteredStaff.map((staffMember, index) => (
                    <div key={staffMember.membershipId}>
                      <div className="grid gap-3 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="truncate font-medium">
                              {staffMember.name}
                            </div>
                            <div className="truncate text-sm text-muted-foreground">
                              {staffMember.email}
                            </div>
                          </div>
                          <Badge variant={getStatusVariant(staffMember.isActive)}>
                            {staffMember.roleLabel}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Badge variant="outline">{staffMember.status}</Badge>
                          {staffMember.locationAccess.map((location) => (
                            <Badge key={location.id} variant="secondary">
                              {location.code}
                            </Badge>
                          ))}
                        </div>
                      </div>
                      {index < filteredStaff.length - 1 ? <Separator /> : null}
                    </div>
                  ))
                ) : (
                  <EmptyState
                    title="No staff found"
                    detail="Create access or adjust the search."
                  />
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle>Access Model</CardTitle>
              <CardDescription>
                Staff records are owned by the POS app and linked when Clerk
                verifies a matching email.
              </CardDescription>
              <CardAction>
                <div className="rounded-lg bg-muted p-2">
                  <Settings2Icon />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
              <div className="rounded-lg border p-3">
                <div className="font-medium">Owners</div>
                <div className="text-muted-foreground">
                  Full access to settings, staff, locations, and registers.
                </div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="font-medium">Managers</div>
                <div className="text-muted-foreground">
                  Operational settings access without staff creation.
                </div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="font-medium">Cashiers and stock clerks</div>
                <div className="text-muted-foreground">
                  Location-scoped access for sales and inventory workflows.
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
