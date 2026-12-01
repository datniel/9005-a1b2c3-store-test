import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type {
  Product,
  Fees,
  SavedDeliveryInfo,
  CreateTransactionPayload,
  Transaction,
  PayTransactionResult,
  CardData,
} from '../types';

/**
 * RTK Query API: cachea productos, tarifas e info de envío, y las invalida
 * automáticamente cuando se completa un pago.
 */
export const storeApi = createApi({
  reducerPath: 'storeApi',
  baseQuery: fetchBaseQuery({ baseUrl: __API_URL__ }),
  tagTypes: ['Product', 'DeliveryInfo'],
  endpoints: (builder) => ({
    getProducts: builder.query<Product[], void>({
      query: () => '/products',
      providesTags: ['Product'],
    }),
    getProduct: builder.query<Product, number>({
      query: (id) => `/products/${id}`,
      providesTags: ['Product'],
    }),
    getFees: builder.query<Fees, void>({
      query: () => '/fees',
    }),
    getDeliveryInfo: builder.query<SavedDeliveryInfo | null, void>({
      query: () => '/delivery-info',
      providesTags: ['DeliveryInfo'],
    }),
    /** Crea la transacción en estado PENDING y devuelve su número. */
    createTransaction: builder.mutation<Transaction, CreateTransactionPayload>({
      query: (body) => ({ url: '/transactions', method: 'POST', body }),
    }),
    /** Paga la transacción con Wompi; el backend actualiza estado, entrega y stock. */
    payTransaction: builder.mutation<PayTransactionResult, { id: number; card: CardData }>({
      query: ({ id, card }) => ({ url: `/transactions/${id}/pay`, method: 'POST', body: { card } }),
      invalidatesTags: ['Product', 'DeliveryInfo'],
    }),
  }),
});

export const {
  useGetProductsQuery,
  useGetProductQuery,
  useGetFeesQuery,
  useGetDeliveryInfoQuery,
  useCreateTransactionMutation,
  usePayTransactionMutation,
} = storeApi;
