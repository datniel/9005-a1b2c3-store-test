import dotenv from 'dotenv';
import { sequelize } from './db';
import { app } from './app';
import { seedIfEmpty } from './seed';

dotenv.config();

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
