export interface Product {
  id: number;
  name: string;
  description: string;
  nameEn: string | null;
  descriptionEn: string | null;
  price: number;
  stock: number;
  imageUrl: string | null;
}

export type CardBrand = 'VISA' | 'MASTERCARD' | 'UNKNOWN';

export interface Fees {
  baseFee: number;
  deliveryFee: number;
}

export interface CardData {
  number: string;
  holder: string;
  expiry: string;
  cvc: string;
}

export interface DeliveryData {
  email: string;
  address: string;
  city: string;
  phone: string;
}

/** Data collected in the credit card modal (kept only in memory). */
export interface CheckoutData {
  card: CardData;
  delivery: DeliveryData;
}

export interface CreateTransactionPayload {
  productId: number;
  quantity: number;
  card: CardData;
  customer: { email: string };
  delivery: { address: string; city: string; phone: string };
}

export type TransactionStatus = 'PENDING' | 'APPROVED' | 'DECLINED' | 'VOIDED' | 'ERROR';

export interface Transaction {
  id: number;
  reference: string;
  status: TransactionStatus;
  statusMessage: string | null;
  productId: number;
  quantity: number;
  productAmount: number;
  baseFee: number;
  deliveryFee: number;
  total: number;
  cardBrand: string;
  cardLastFour: string;
  customerEmail: string;
  deliveryAddress: string;
  deliveryCity: string;
  createdAt: string;
  updatedAt: string;
}

export interface PayTransactionResult {
  transaction: Transaction;
  product: { id: number; stock: number };
}

export interface SavedDeliveryInfo {
  id: number;
  email: string;
  address: string;
  city: string;
  phone: string;
}
