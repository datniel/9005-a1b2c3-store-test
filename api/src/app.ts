import express from 'express';
import cors from 'cors';
import './models/Product';
import './models/Transaction';
import './models/Delivery';
import './models/DeliveryInfo';
import productsRouter from './routes/products';
import transactionsRouter from './routes/transactions';
import deliveryInfoRouter from './routes/deliveryInfo';
import { corsOrigins, fees } from './config';

/** Express app (no DB connection or listen), so it can be tested in isolation. */
export const app = express();
// CORS_ORIGIN unset → any origin (development); set → only those origins
app.use(cors({ origin: corsOrigins.length > 0 ? corsOrigins : true }));
app.use(express.json());

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/products', productsRouter);
app.get('/api/fees', (_req, res) => res.json(fees));
app.use('/api/transactions', transactionsRouter);
app.use('/api/delivery-info', deliveryInfoRouter);
