export type UserRole = 'admin' | 'vendor' | 'customer';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: 'enabled' | 'disabled';
  wearablePairingCode?: string | null;
  requirePasswordChange?: boolean;
}

export interface Product {
  id: string;
  title: string;
  description: string;
  category: string;
  price: number;
  vendorPrice: number;
  stock: number;
  badge?: string | null;
  image?: string | null;
}

export interface CartItem {
  id: string;
  productId: string;
  title: string;
  quantity: number;
  reserved: boolean;
  price: number;
  vendorPrice?: number;
  stock: number;
  source?: string;
  image?: string | null;
  createdAt?: string;
}

export interface Order {
  id: string;
  productId: string;
  title: string;
  quantity: number;
  amount: number;
  method: string;
  orderType?: 'retail' | 'wholesale';
  date: string;
}

export interface SalesReportRow {
  category: string;
  totalAmount: number;
  orderCount: number;
}

export interface SalesSummary {
  totalSales: number | null;
  totalOrders: number;
}

export interface WearableStatus {
  connected: boolean;
  battery: number;
  lastSync: string | null;
  message: string;
  latestNotification?: {
    title: string;
    message: string;
  } | null;
  connectedWearables: number;
}

export interface SystemStatus {
  status?: string;
  database?: string;
  productCount?: number;
  orderCount?: number;
  totalRevenue?: number;
  salesReport?: { totalSales: number | null; totalOrders: number }[];
}

export interface SearchResponse {
  query: string;
  total: number;
  hits: {
    id: string;
    title: string;
    description: string;
    url?: string;
    source?: string;
    category?: string;
    price?: number;
    vendorPrice?: number;
    stock?: number;
    badge?: string | null;
    image?: string | null;
  }[];
  tookMs: number;
  source: string;
}

export interface SessionResponse {
  user: User;
  token: string;
}
