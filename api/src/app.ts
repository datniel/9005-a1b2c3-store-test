import express from 'express';
import cors from 'cors';
import './models/Product';
import './models/Transaction';
import './models/Delivery';
import './models/DeliveryInfo';
import productsRouter from './routes/products';
import transactionsRouter from './routes/transactions';
import deliveryInfoRouter from './routes/deliveryInfo';
import { fees } from './config';

/** Express app (no DB connection or listen), so it can be tested in isolation. */
export const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/products', productsRouter);
app.get('/api/fees', (_req, res) => res.json(fees));
app.use('/api/transactions', transactionsRouter);
app.use('/api/delivery-info', deliveryInfoRouter);
