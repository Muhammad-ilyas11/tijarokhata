/**
 * Repository interfaces — one per entity.
 *
 * Phase 1 modules read/write through `lib/store.tsx` (local AppState +
 * IndexedDB). These interfaces define the data-access contract so Phase 2 can
 * back them with Supabase/Postgres (organization-scoped, RLS-enforced)
 * without rewriting modules. No implementations are faked here.
 */
import type {
  Account, AuditLog, Branch, Category, Customer, Employee, Expense, ID,
  JournalEntry, Notification, Payment, Product, Purchase, Sale,
  StockMovement, Supplier, SyncItem, Warehouse,
} from "@/types";

/** Generic CRUD contract every entity repository satisfies. */
export interface Repository<T extends { id: ID }> {
  list(organizationId: ID): Promise<T[]>;
  getById(id: ID): Promise<T | null>;
  create(input: Omit<T, "id">): Promise<T>;
  update(id: ID, patch: Partial<Omit<T, "id">>): Promise<T>;
  remove(id: ID): Promise<void>;
}

export interface ProductRepository extends Repository<Product> {
  search(organizationId: ID, query: string): Promise<Product[]>; // name / SKU / barcode
  lowStock(organizationId: ID): Promise<Product[]>;
  byWarehouse(warehouseId: ID): Promise<Product[]>;
  byCategory(organizationId: ID, category: string): Promise<Product[]>;
}
export interface CategoryRepository extends Repository<Category> {}
export interface CustomerRepository extends Repository<Customer> {
  search(organizationId: ID, query: string): Promise<Customer[]>;
}
export interface SupplierRepository extends Repository<Supplier> {
  search(organizationId: ID, query: string): Promise<Supplier[]>;
}
export interface SaleRepository extends Repository<Sale> {
  byBranch(branchId: ID): Promise<Sale[]>;
  byCustomer(customerId: ID): Promise<Sale[]>;
  byDateRange(organizationId: ID, from: string, to: string): Promise<Sale[]>;
}
export interface PurchaseRepository extends Repository<Purchase> {
  byBranch(branchId: ID): Promise<Purchase[]>;
  bySupplier(supplierId: ID): Promise<Purchase[]>;
  byDateRange(organizationId: ID, from: string, to: string): Promise<Purchase[]>;
}
export interface PaymentRepository extends Repository<Payment> {
  byParty(partyId: ID): Promise<Payment[]>;
  byKind(organizationId: ID, kind: Payment["kind"]): Promise<Payment[]>;
}
export interface ExpenseRepository extends Repository<Expense> {
  byCategory(organizationId: ID, category: string): Promise<Expense[]>;
  byDateRange(organizationId: ID, from: string, to: string): Promise<Expense[]>;
}
export interface StockMovementRepository extends Repository<StockMovement> {
  byProduct(productId: ID): Promise<StockMovement[]>;
  byWarehouse(warehouseId: ID): Promise<StockMovement[]>;
}
export interface BranchRepository extends Repository<Branch> {}
export interface WarehouseRepository extends Repository<Warehouse> {
  byBranch(branchId: ID): Promise<Warehouse[]>;
}
export interface AccountRepository extends Repository<Account> {
  byType(organizationId: ID, type: Account["type"]): Promise<Account[]>;
}
export interface JournalRepository extends Repository<JournalEntry> {
  byDateRange(organizationId: ID, from: string, to: string): Promise<JournalEntry[]>;
}
export interface EmployeeRepository extends Repository<Employee> {
  byBranch(branchId: ID): Promise<Employee[]>;
  byRole(organizationId: ID, role: Employee["role"]): Promise<Employee[]>;
}
export interface AuditLogRepository extends Repository<AuditLog> {
  byEntity(organizationId: ID, entity: string): Promise<AuditLog[]>;
}
export interface SyncQueueRepository extends Repository<SyncItem> {
  pending(organizationId: ID): Promise<SyncItem[]>;
}
export interface NotificationRepository extends Repository<Notification> {
  unread(organizationId: ID): Promise<Notification[]>;
  markRead(id: ID): Promise<void>;
}

/** The full set of repositories a Phase 2 data layer must provide. */
export interface Repositories {
  products: ProductRepository;
  categories: CategoryRepository;
  customers: CustomerRepository;
  suppliers: SupplierRepository;
  sales: SaleRepository;
  purchases: PurchaseRepository;
  payments: PaymentRepository;
  expenses: ExpenseRepository;
  stockMovements: StockMovementRepository;
  branches: BranchRepository;
  warehouses: WarehouseRepository;
  accounts: AccountRepository;
  journal: JournalRepository;
  employees: EmployeeRepository;
  auditLogs: AuditLogRepository;
  syncQueue: SyncQueueRepository;
  notifications: NotificationRepository;
}
