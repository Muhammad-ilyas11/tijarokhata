import type { AppState } from "@/types";

const d = (offset: number) => { const x = new Date(); x.setDate(x.getDate() - offset); return x.toISOString().slice(0, 10); };

export const seedState = (): AppState => ({
  onboarded: false,
  counters: { sale: 1004, purchase: 502 },
  business: { name: "Ahmad Traders", owner: "Sadbar Ali", country: "Pakistan", province: "Khyber Pakhtunkhwa", city: "Peshawar", address: "Main Bazaar Road", phone: "0300-0000000", email: "info@example.com", industry: "Wholesale / General Trading", businessType: "Wholesale", currency: "PKR", language: "ur", financialYear: "Jul–Jun", timezone: "Asia/Karachi" },
  settings: { lang: "ur", theme: "light", currency: "PKR", timezone: "Asia/Karachi" },
  branches: [
    { id: "b1", name: "Main Branch", city: "Peshawar", address: "Main Bazaar Road", phone: "0300-0000000" },
    { id: "b2", name: "City Branch", city: "Mardan", address: "Bank Road", phone: "0301-0000000" },
  ],
  warehouses: [
    { id: "w1", name: "Main Warehouse", branchId: "b1", address: "Industrial Estate" },
    { id: "w2", name: "City Store", branchId: "b2", address: "Bank Road" },
  ],
  categories: ["Grocery", "Spices", "Electrical", "Solar", "Hardware"].map((name, i) => ({ id: "c" + i, name })),
  products: [
    { id: "p1", name: "Basmati Rice 25kg Bag", sku: "RIC-25", barcode: "8964001001", category: "Grocery", brand: "Falak", description: "Premium basmati", purchasePrice: 8200, wholesalePrice: 8800, retailPrice: 9200, minPrice: 8600, stock: 120, minStock: 20, maxStock: 500, unit: "Bag", warehouseId: "w1", supplierId: "s1", taxRate: 0, status: "active", variants: "5kg, 10kg, 25kg", customFields: "" },
    { id: "p2", name: "Red Chilli Powder 1kg", sku: "SPC-CH1", barcode: "8964001002", category: "Spices", brand: "Shan", description: "Ground red chilli", purchasePrice: 640, wholesalePrice: 720, retailPrice: 780, minPrice: 700, stock: 18, minStock: 30, maxStock: 300, unit: "Packet", warehouseId: "w1", supplierId: "s2", taxRate: 0, status: "active", variants: "100g, 500g, 1kg", customFields: "Batch: B-104" },
    { id: "p3", name: "Solar Panel 550W", sku: "SOL-550", barcode: "8964001003", category: "Solar", brand: "Jinko", description: "Mono PERC panel, 25y warranty", purchasePrice: 28500, wholesalePrice: 31000, retailPrice: 33500, minPrice: 30500, stock: 46, minStock: 10, maxStock: 200, unit: "Piece", warehouseId: "w1", supplierId: "s3", taxRate: 0, status: "active", variants: "450W, 550W", customFields: "Serial tracked" },
    { id: "p4", name: "Copper Wire 7/29 Coil", sku: "ELC-W729", barcode: "8964001004", category: "Electrical", brand: "Fast Cables", description: "90m coil", purchasePrice: 12400, wholesalePrice: 13600, retailPrice: 14500, minPrice: 13300, stock: 64, minStock: 15, maxStock: 250, unit: "Piece", warehouseId: "w2", supplierId: "s3", taxRate: 0, status: "active", variants: "3/29, 7/29, 7/36", customFields: "" },
    { id: "p5", name: "Cooking Oil 5L Tin", sku: "OIL-5L", barcode: "8964001005", category: "Grocery", brand: "Dalda", description: "Vegetable oil", purchasePrice: 2450, wholesalePrice: 2620, retailPrice: 2750, minPrice: 2580, stock: 210, minStock: 40, maxStock: 600, unit: "Piece", warehouseId: "w1", supplierId: "s1", taxRate: 0, expiry: d(-180), status: "active", variants: "1L, 5L, 16L", customFields: "" },
    { id: "p6", name: "Turmeric Powder 500g", sku: "SPC-TU5", barcode: "8964001006", category: "Spices", brand: "National", description: "Ground turmeric", purchasePrice: 310, wholesalePrice: 360, retailPrice: 400, minPrice: 350, stock: 95, minStock: 25, maxStock: 400, unit: "Packet", warehouseId: "w2", supplierId: "s2", taxRate: 0, status: "active", variants: "100g, 500g", customFields: "Batch: T-22" },
  ],
  customers: [
    { id: "cu1", name: "Haji Muhammad Store", phone: "0302-1111111", address: "Qissa Khwani", city: "Peshawar", email: "", openingBalance: 15000, notes: "Wholesale customer" },
    { id: "cu2", name: "Al-Noor Grocery", phone: "0303-2222222", address: "University Road", city: "Peshawar", email: "", openingBalance: 0, notes: "" },
    { id: "cu3", name: "Bilal Electronics", phone: "0304-3333333", address: "Saddar", city: "Mardan", email: "", openingBalance: 8000, notes: "" },
  ],
  suppliers: [
    { id: "s1", name: "Punjab Food Distributors", phone: "042-1111111", address: "Shah Alam Market", city: "Lahore", email: "", openingBalance: 50000, notes: "" },
    { id: "s2", name: "Karachi Spice Co.", phone: "021-2222222", address: "Jodia Bazaar", city: "Karachi", email: "", openingBalance: 0, notes: "" },
    { id: "s3", name: "Solar & Electric Hub", phone: "051-3333333", address: "College Road", city: "Rawalpindi", email: "", openingBalance: 120000, notes: "" },
  ],
  sales: [
    { id: "sa1", invoiceNo: "INV-1001", date: d(6), customerId: "cu1", customerName: "Haji Muhammad Store", items: [{ productId: "p1", name: "Basmati Rice 25kg Bag", qty: 10, price: 8800, cost: 8200, discount: 0, taxRate: 0 }, { productId: "p5", name: "Cooking Oil 5L Tin", qty: 20, price: 2620, cost: 2450, discount: 400, taxRate: 0 }], subtotal: 140000, discount: 0, tax: 0, total: 140000, received: 100000, balance: 40000, cogs: 131000, profit: 9000, branchId: "b1", status: "partial" },
    { id: "sa2", invoiceNo: "INV-1002", date: d(3), customerId: "cu3", customerName: "Bilal Electronics", items: [{ productId: "p3", name: "Solar Panel 550W", qty: 4, price: 31000, cost: 28500, discount: 0, taxRate: 0 }], subtotal: 124000, discount: 0, tax: 0, total: 124000, received: 124000, balance: 0, cogs: 114000, profit: 10000, branchId: "b2", status: "completed" },
    { id: "sa3", invoiceNo: "INV-1003", date: d(1), customerId: "cu2", customerName: "Al-Noor Grocery", items: [{ productId: "p2", name: "Red Chilli Powder 1kg", qty: 30, price: 720, cost: 640, discount: 0, taxRate: 0 }, { productId: "p6", name: "Turmeric Powder 500g", qty: 40, price: 360, cost: 310, discount: 0, taxRate: 0 }], subtotal: 36000, discount: 0, tax: 0, total: 36000, received: 20000, balance: 16000, cogs: 31600, profit: 4400, branchId: "b1", status: "partial" },
    { id: "sa4", invoiceNo: "INV-1004", date: d(0), customerName: "Walk-in Customer", items: [{ productId: "p5", name: "Cooking Oil 5L Tin", qty: 2, price: 2750, cost: 2450, discount: 0, taxRate: 0 }], subtotal: 5500, discount: 0, tax: 0, total: 5500, received: 5500, balance: 0, cogs: 4900, profit: 600, branchId: "b1", status: "completed" },
  ],
  purchases: [
    { id: "pu1", invoiceNo: "PUR-501", date: d(8), supplierId: "s1", supplierName: "Punjab Food Distributors", items: [{ productId: "p1", name: "Basmati Rice 25kg Bag", qty: 50, price: 8200, cost: 8200, discount: 0, taxRate: 0 }], subtotal: 410000, extraCost: 8000, discount: 0, tax: 0, total: 418000, paid: 300000, balance: 118000, branchId: "b1", status: "partial" },
    { id: "pu2", invoiceNo: "PUR-502", date: d(4), supplierId: "s3", supplierName: "Solar & Electric Hub", items: [{ productId: "p3", name: "Solar Panel 550W", qty: 20, price: 28500, cost: 28500, discount: 0, taxRate: 0 }], subtotal: 570000, extraCost: 0, discount: 10000, tax: 0, total: 560000, paid: 560000, balance: 0, branchId: "b1", status: "completed" },
  ],
  payments: [
    { id: "pay1", date: d(2), kind: "customer_in", partyId: "cu1", partyName: "Haji Muhammad Store", amount: 25000, method: "Cash", note: "Partial payment INV-1001", refId: "sa1" },
    { id: "pay2", date: d(1), kind: "supplier_out", partyId: "s1", partyName: "Punjab Food Distributors", amount: 50000, method: "Bank", note: "Payment PUR-501", refId: "pu1" },
  ],
  expenses: [
    { id: "e1", date: d(5), category: "Rent", amount: 45000, note: "Shop rent" },
    { id: "e2", date: d(2), category: "Transport", amount: 12000, note: "Delivery fuel" },
    { id: "e3", date: d(0), category: "Utilities", amount: 8500, note: "Electricity" },
  ],
  stockMovements: [
    { id: "sm1", date: d(8), productId: "p1", productName: "Basmati Rice 25kg Bag", type: "in", qty: 50, balanceAfter: 130, note: "Purchase PUR-501", warehouseId: "w1" },
    { id: "sm2", date: d(6), productId: "p1", productName: "Basmati Rice 25kg Bag", type: "out", qty: -10, balanceAfter: 120, note: "Sale INV-1001", warehouseId: "w1" },
    { id: "sm3", date: d(3), productId: "p3", productName: "Solar Panel 550W", type: "out", qty: -4, balanceAfter: 46, note: "Sale INV-1002", warehouseId: "w1" },
  ],
  accounts: [
    { id: "a1", name: "Cash in Hand", type: "cash", balance: 0 },
    { id: "a2", name: "Meezan Bank", type: "bank", balance: 350000 },
    { id: "a3", name: "Sales Revenue", type: "income", balance: 0 },
    { id: "a4", name: "Inventory Asset", type: "inventory", balance: 0 },
  ],
  journal: [
    { id: "j1", date: d(6), memo: "Sale INV-1001", refId: "sa1", lines: [{ account: "Cash in Hand", debit: 100000, credit: 0 }, { account: "Accounts Receivable", debit: 40000, credit: 0 }, { account: "Sales Revenue", debit: 0, credit: 140000 }] },
    { id: "j2", date: d(8), memo: "Purchase PUR-501", refId: "pu1", lines: [{ account: "Inventory Asset", debit: 418000, credit: 0 }, { account: "Cash in Hand", debit: 0, credit: 300000 }, { account: "Accounts Payable", debit: 0, credit: 118000 }] },
  ],
  employees: [
    { id: "em1", name: "Sadbar Ali", email: "owner@example.com", phone: "0300-0000000", role: "Owner", branchId: "b1", active: true },
    { id: "em2", name: "Ahmed Khan", email: "ahmed@example.com", phone: "0305-4444444", role: "Manager", branchId: "b1", active: true },
    { id: "em3", name: "Fatima Noor", email: "fatima@example.com", phone: "0306-5555555", role: "Accountant", branchId: "b1", active: true },
    { id: "em4", name: "Usman Tariq", email: "usman@example.com", phone: "0307-6666666", role: "Cashier", branchId: "b2", active: true },
  ],
  audit: [{ id: "au1", date: d(0), user: "Owner", action: "seed", entity: "system", detail: "Sample data loaded" }],
  syncQueue: [{ id: "sy1", date: d(0), entity: "sales", action: "create INV-1004", status: "pending" }],
  notifications: [
    { id: "n1", date: d(0), title: "Low stock", body: "Red Chilli Powder 1kg is below minimum stock", read: false },
    { id: "n2", date: d(1), title: "Payment due", body: "Haji Muhammad Store has an outstanding balance", read: false },
  ],
});
