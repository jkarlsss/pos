# SaaS Point of Sale

This context describes the business language for a multi-tenant point-of-sale system used by retailers to sell products, manage inventory, and operate one or more store locations.

## Language

**Organization**:
A business tenant that owns its users, products, customers, suppliers, sales, inventory, and store locations.
_Avoid_: Account, company, tenant

**Location**:
A physical site operated by exactly one **Organization**, either for selling goods or holding stock.
_Avoid_: Store, branch, outlet

**Selling Location**:
A **Location** where staff complete sales with customers.
_Avoid_: Storefront, outlet

**Stock-Only Location**:
A **Location** that holds inventory but does not complete customer sales.
_Avoid_: Warehouse, stock room

**Retail POS**:
A point-of-sale product for selling stock-tracked goods through one or more **Locations**.
_Avoid_: Restaurant POS, hospitality POS, appointment POS

**Product**:
A sellable catalog good owned by an **Organization**.
_Avoid_: Item, SKU record

**Inventory Item**:
The stock position for one **Product** at one **Location**.
_Avoid_: Product stock, store stock

**Supplier**:
A vendor that provides products to an **Organization**.
_Avoid_: Vendor, provider

**Purchase Order**:
A planned request to buy products from a **Supplier**.
_Avoid_: Supplier order, stock order

**Receiving**:
The acceptance of supplier-delivered products into inventory at a **Location**.
_Avoid_: Stock-in, delivery entry

**Stock Transfer**:
Inventory movement from one **Location** to another within the same **Organization**.
_Avoid_: Branch transfer, warehouse transfer

**Transfer Dispatch**:
The sending step of a **Stock Transfer** when stock leaves the source **Location**.
_Avoid_: Transfer out, send stock

**Transfer Receipt**:
The receiving step of a **Stock Transfer** when stock arrives at the destination **Location**.
_Avoid_: Transfer in, receive transfer

**Inventory Adjustment**:
A manual correction to an **Inventory Item** for exceptions such as damage, shrinkage, opening balance, or count correction.
_Avoid_: Stock change, inventory edit

**Cart**:
An in-progress checkout that has not yet become a recorded sale.
_Avoid_: Draft sale, pending sale

**Sale**:
A completed checkout recorded at a **Selling Location**.
_Avoid_: Transaction, order

**Payment**:
Money accepted toward exactly one **Sale**.
_Avoid_: Tender, charge

**Manual Payment Recording**:
Staff-entered confirmation that a **Payment** was accepted outside integrated payment processing.
_Avoid_: Payment integration, processor charge

**Receipt**:
The customer-facing record of a completed **Sale**.
_Avoid_: Official receipt, invoice

**Tax Rate**:
A configurable rate applied to sale items or sales for basic tax calculation.
_Avoid_: VAT compliance, fiscal tax rule

**Split Payment**:
A **Sale** paid by two or more **Payments**.
_Avoid_: Multiple tender, mixed payment

**Register**:
A selling station at a **Selling Location**.
_Avoid_: Terminal, checkout lane

**Register Session**:
The period when a **Staff Member** opens a **Register**, processes sales, and later reconciles it.
_Avoid_: Shift, cash drawer, register day

**Register Reconciliation**:
The end-of-period check that compares expected payments against counted cash and payment records for a **Register Session**.
_Avoid_: Closing, end-of-day, cash-up

**Void**:
The cancellation of a completed **Sale** before **Register Reconciliation**.
_Avoid_: Delete sale, cancel sale

**Refund**:
Money returned to a customer after a **Sale** has been recorded.
_Avoid_: Reversal, return payment

**Return**:
Goods from a completed **Sale** accepted back into the business.
_Avoid_: Refund, exchange

**Customer**:
A person or organization optionally associated with sales, returns, and loyalty activity.
_Avoid_: Client, buyer, account

**Walk-In Sale**:
A **Sale** completed without attaching a **Customer**.
_Avoid_: Anonymous customer, guest customer

**Loyalty Points**:
Non-cash rewards earned by a **Customer** from completed sales.
_Avoid_: Wallet balance, store credit, gift card

**Operations Dashboard**:
The logged-in home that summarizes daily selling, inventory, and register health for an **Organization** and selected **Location**.
_Avoid_: Marketing dashboard, analytics dashboard

**Subscription**:
The paid SaaS relationship that lets an **Organization** use the POS.
_Avoid_: Billing account, customer subscription

**Plan**:
The subscription tier that defines an **Organization**'s allowed business capacity.
_Avoid_: Package, pricing level

**Starter Plan**:
A **Plan** for a single-location retailer with minimal staff and register capacity.
_Avoid_: Basic, free plan

**Growth Plan**:
A **Plan** for retailers operating multiple locations, registers, or staff teams.
_Avoid_: Pro, business plan

**Scale Plan**:
A **Plan** for larger retail operations that need higher capacity, advanced reporting, or priority support.
_Avoid_: Enterprise plan

**Staff Member**:
A person who works inside an **Organization** and can perform assigned business duties.
_Avoid_: User, employee account

**Membership**:
The relationship that lets a **Staff Member** work inside an **Organization** with assigned roles and location access.
_Avoid_: Auth account, login, tenant user

**Owner**:
A **Staff Member** responsible for organization-wide control and accountability.
_Avoid_: Admin, superuser

**Manager**:
A **Staff Member** responsible for operating assigned **Locations**.
_Avoid_: Supervisor, location admin

**Cashier**:
A **Staff Member** responsible for completing sales and customer-facing checkout tasks at a **Selling Location**.
_Avoid_: Clerk, teller

**Stock Clerk**:
A **Staff Member** responsible for receiving, counting, adjusting, and transferring inventory.
_Avoid_: Inventory user, warehouse user

## Relationships

- An **Organization** has one or more **Locations**
- A **Location** belongs to exactly one **Organization**
- A **Location** can be a **Selling Location** or a **Stock-Only Location**
- A **Retail POS** records sales of stock-tracked goods at a specific **Location**
- An **Organization** owns many **Products**
- A **Product** can have one **Inventory Item** per **Location**
- An **Inventory Item** belongs to exactly one **Product** and exactly one **Location**
- A **Supplier** provides products to one **Organization**
- A **Purchase Order** belongs to exactly one **Supplier**
- A **Purchase Order** may be fulfilled by one or more **Receiving** events
- A **Receiving** increases **Inventory Items** at exactly one **Location**
- A **Stock Transfer** moves inventory between two **Locations** in the same **Organization**
- A **Stock Transfer** has one **Transfer Dispatch** and one **Transfer Receipt**
- An **Inventory Adjustment** belongs to exactly one **Inventory Item** and one **Staff Member**
- A **Cart** may become one **Sale** when checkout is completed
- A **Sale** belongs to exactly one **Organization** and exactly one **Selling Location**
- A **Sale** has one or more **Payments**
- A **Payment** may be captured through **Manual Payment Recording**
- A **Split Payment** is complete only when its **Payments** cover the **Sale** total
- A **Sale** is completed only when it is fully paid
- A **Receipt** belongs to exactly one completed **Sale**
- A **Tax Rate** may apply to sale items or sales
- A **Selling Location** has one or more **Registers**
- A **Register** belongs to exactly one **Selling Location**
- A **Register Session** belongs to exactly one **Register** and exactly one **Staff Member**
- A **Sale** belongs to exactly one **Register Session**
- A **Void** belongs to exactly one **Sale**
- A **Refund** belongs to exactly one **Sale**
- A **Return** belongs to exactly one **Sale**
- A **Return** may produce one **Refund**
- A **Void** happens before **Register Reconciliation**
- A **Refund** happens after a **Sale** is part of business history
- A **Sale** may belong to one **Customer**
- A **Walk-In Sale** belongs to no **Customer**
- A **Customer** may earn **Loyalty Points** from completed **Sales**
- An **Operations Dashboard** summarizes daily activity for an **Organization** and selected **Location**
- An **Organization** has one **Subscription**
- A **Subscription** has one **Plan**
- A **Plan** may be the **Starter Plan**, **Growth Plan**, or **Scale Plan**
- A **Plan** limits business capacity such as **Locations**, **Registers**, and **Staff Members**
- A **Staff Member** belongs to one **Organization**
- A **Staff Member** may be assigned to one or more **Locations**
- A **Membership** belongs to exactly one **Organization** and exactly one **Staff Member**
- A **Membership** determines which roles and **Locations** a **Staff Member** can use
- An **Owner**, **Manager**, **Cashier**, and **Stock Clerk** are specialized **Staff Members**

## Example Dialogue

> **Dev:** "When a cashier records a sale, does it belong directly to the business?"
> **Domain expert:** "The sale belongs to the **Organization**, but it is recorded at a specific **Location**."

> **Dev:** "Should we support table service, kitchen tickets, or reservations?"
> **Domain expert:** "No, this is a **Retail POS**; the first-class workflow is selling inventory-backed products."

> **Dev:** "Is 'Coke 1.5L' duplicated for every branch?"
> **Domain expert:** "No, it is one **Product** with a separate **Inventory Item** at each **Location**."

> **Dev:** "Does creating a purchase order increase stock?"
> **Domain expert:** "No, a **Purchase Order** plans supplier buying; **Receiving** changes inventory when goods arrive."

> **Dev:** "Can stock be between branches?"
> **Domain expert:** "Yes, a **Stock Transfer** is dispatched from one **Location** and later received at another."

> **Dev:** "Should receiving stock from a supplier be an inventory adjustment?"
> **Domain expert:** "No, supplier arrivals are **Receiving**; **Inventory Adjustment** is only for corrections and exceptions."

> **Dev:** "If a cashier scans items and then the customer walks away, is that a sale?"
> **Domain expert:** "No, that was only a **Cart**; a **Sale** exists after checkout is completed."

> **Dev:** "Can a customer pay part cash and part e-wallet?"
> **Domain expert:** "Yes, that is a **Split Payment** with separate **Payments** attached to one **Sale**."

> **Dev:** "Does recording a GCash payment mean the POS charged GCash directly?"
> **Domain expert:** "No, v1 uses **Manual Payment Recording**; staff confirm payment accepted outside integrated processing."

> **Dev:** "Can we call this a tax-compliant official receipt?"
> **Domain expert:** "No, v1 has **Receipt** and **Tax Rate** support only; jurisdiction-specific compliance is a separate product track."

> **Dev:** "Can a cashier complete a sale if the customer still owes money?"
> **Domain expert:** "No, a **Sale** is completed only when it is fully paid."

> **Dev:** "Does a sale only need a location and cashier?"
> **Domain expert:** "No, each **Sale** belongs to a **Register Session** so register accountability can be reconciled."

> **Dev:** "If a cashier made a mistake five minutes ago, do we delete the sale?"
> **Domain expert:** "No, before **Register Reconciliation** we create a **Void**; after that, customer money goes back through a **Refund**."

> **Dev:** "If a customer brings back one item from a receipt, is that a refund?"
> **Domain expert:** "The item coming back is a **Return**; the money going back is a **Refund**."

> **Dev:** "Does every sale need a customer profile?"
> **Domain expert:** "No, most receipts are **Walk-In Sales** unless loyalty, contact history, or reporting needs a **Customer**."

> **Dev:** "Can customers use loyalty as cash balance?"
> **Domain expert:** "No, **Loyalty Points** are rewards only; they are not wallet balance, store credit, or gift cards."

> **Dev:** "Should the home page sell the product or run the shop?"
> **Domain expert:** "It should run the shop; the **Operations Dashboard** focuses on today's sales, stock alerts, register health, and recent transactions."

> **Dev:** "Do customers or products each get billed?"
> **Domain expert:** "No, the **Organization** has a **Subscription**, and the **Plan** limits operating capacity."

> **Dev:** "Does the plan model hide core POS workflows behind arbitrary feature gates?"
> **Domain expert:** "No, **Starter Plan**, **Growth Plan**, and **Scale Plan** mainly map to operating capacity."

> **Dev:** "Can every staff member change subscription and organization settings?"
> **Domain expert:** "No, that belongs to the **Owner**; **Managers**, **Cashiers**, and **Stock Clerks** operate within assigned duties."

> **Dev:** "Does signing in decide which stores a staff member can use?"
> **Domain expert:** "No, sign-in identifies the person; their **Membership** decides their **Organization**, roles, and **Locations**."

## Flagged Ambiguities

- "account" can mean either a paying **Organization** or an individual user; use **Organization** for the business tenant.
- "stock" should not mean organization-wide product quantity; use **Inventory Item** for location-specific stock.
- "partial payment" means multiple **Payments** contributing to a fully paid **Sale**, not customer credit or accounts receivable.
- "return" and **Refund** are different concepts: a **Return** moves goods, while a **Refund** moves money.
- "customer" does not mean every person who buys something; use **Walk-In Sale** when no customer profile is attached.
- "user" is a technical access concept; use **Staff Member** for the business person working inside the POS.
- "login" identifies a person; **Membership** defines their business access.
- "register" means the selling station; use **Register Session** for the accountable period of sales and reconciliation.
- "adjustment" should not be used for normal sales, receiving, returns, or transfers; use **Inventory Adjustment** only for corrections and exceptions.
- "receipt" does not mean government-certified official receipt; v1 supports basic **Receipt** and **Tax Rate** behavior only.
