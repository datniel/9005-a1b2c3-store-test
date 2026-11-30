import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { sequelize } from './db';
import './models/Product';
import './models/Transaction';
import './models/Delivery';
import './models/DeliveryInfo';
import { seedIfEmpty } from './seed';
import productsRouter from './routes/products';
import transactionsRouter from './routes/transactions';
import { fees } from './config';
import deliveryInfoRouter from './routes/deliveryInfo';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/products', productsRouter);
app.get('/api/fees', (_req, res) => res.json(fees));
app.use('/api/transactions', transactionsRouter);
app.use('/api/delivery-info', deliveryInfoRouter);

const PORT = Number(process.env.PORT) || 3001;

async function start() {
  try {
    await sequelize.authenticate();
    console.log('✔ Database connection established');
    await sequelize.sync({ alter: true });
    console.log('✔ Tables synchronized');
    await seedIfEmpty();

    app.listen(PORT, () => {
      console.log(`✔ API listening on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

start();
