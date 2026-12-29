export type Lang = "ur" | "ps" | "en";
export type ID = string;

export interface Business {
  name: string; owner: string; logo?: string; country: string; province: string;
  city: string; address: string; phone: string; email: string; industry: string;
  businessType: string; currency: string; language: Lang; financialYear: string; timezone: string;
}
export interface Settings { lang: Lang; theme: "light" | "dark"; currency: string; timezone: string; pinHash?: string; }
export interface Branch { id: ID; name: string; city: string; address: string; phone: string; }
export interface Warehouse { id: ID; name: string; branchId: ID; address: string; }
export interface Category { id: ID; name: string; }
export interface Product {
  id: ID; name: string; image?: string; sku: string; barcode: string; category: string;
  brand: string; description: string; purchasePrice: number; wholesalePrice: number;
  retailPrice: number; minPrice: number; stock: number; minStock: number; maxStock: number;
  unit: string; warehouseId: ID; stockByWarehouse?: Record<string, number>; supplierId?: ID; taxRate: number; expiry?: string;
  status: "active" | "inactive"; variants: string; customFields: string;
}
export interface Customer {
  id: ID; name: string; phone: string; address: string; city: string; email: string;
  openingBalance: number; notes: string;
}
export interface Supplier {
  id: ID; name: string; phone: string; address: string; city: string; email: string;
  openingBalance: number; notes: string;
}
export interface LineItem { productId: ID; name: string; qty: number; price: number; cost: number; discount: number; taxRate: number; }
export interface Sale {
  id: ID; invoiceNo: string; date: string; customerId?: ID; customerName: string;
  items: LineItem[]; subtotal: number; discount: number; tax: number; total: number;
  received: number; balance: number; cogs: number; profit: number; branchId: ID;
  status: "completed" | "partial" | "credit" | "returned";
}
export interface Purchase {
  id: ID; invoiceNo: string; date: string; supplierId: ID; supplierName: string;
  items: LineItem[]; subtotal: number; extraCost: number; discount: number; tax: number;
  total: number; paid: number; balance: number; branchId: ID;
  status: "completed" | "partial" | "credit" | "returned";
}
export interface Payment {
  id: ID; date: string; kind: "customer_in" | "supplier_out" | "expense" | "income" | "transfer";
  partyId?: ID; partyName: string; amount: number; method: string; note: string; refId?: ID;
}
export interface Expense { id: ID; date: string; category: string; amount: number; note: string; }
export interface StockMovement {
  id: ID; date: string; productId: ID; productName: string;
  type: "opening" | "in" | "out" | "adjustment" | "damaged" | "expired" | "transfer" | "return";
  qty: number; balanceAfter: number; note: string; warehouseId?: ID;
}
export interface Account { id: ID; name: string; type: "cash" | "bank" | "receivable" | "payable" | "income" | "expense" | "inventory" | "equity"; balance: number; }
export interface JournalLine { account: string; debit: number; credit: number; }
export interface JournalEntry { id: ID; date: string; memo: string; lines: JournalLine[]; refId?: ID; }
export type Role = "Owner" | "Administrator" | "Manager" | "Accountant" | "Salesperson" | "Inventory Manager" | "Cashier" | "Viewer";
export interface Employee { id: ID; name: string; email: string; phone: string; role: Role; branchId: ID; active: boolean; }
export interface AuditLog { id: ID; date: string; user: string; action: string; entity: string; detail: string; }
export interface SyncItem { id: ID; date: string; entity: string; action: string; status: "pending" | "synced" | "conflict"; }
export interface Notification { id: ID; date: string; title: string; body: string; read: boolean; }

export interface AppState {
  onboarded: boolean;
  counters?: { sale: number; purchase: number };
  business: Business;
  settings: Settings;
  branches: Branch[]; warehouses: Warehouse[]; categories: Category[];
  products: Product[]; customers: Customer[]; suppliers: Supplier[];
  sales: Sale[]; purchases: Purchase[]; payments: Payment[]; expenses: Expense[];
  stockMovements: StockMovement[]; accounts: Account[]; journal: JournalEntry[];
  employees: Employee[]; audit: AuditLog[]; syncQueue: SyncItem[]; notifications: Notification[];
}
export type View = "dashboard" | "inventory" | "sales" | "purchases" | "customers" | "suppliers" | "accounting" | "branches" | "employees" | "reports" | "settings";
