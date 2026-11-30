import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../db';
import { Product } from './Product';
import { Transaction } from './Transaction';

/** Product units assigned to a customer after an approved payment. */
interface DeliveryAttributes {
  id: number;
  transactionId: number;
  productId: number;
  quantity: number;
  customerEmail: string;
  address: string;
  city: string;
  phone: string;
  status: 'ASSIGNED' | 'SHIPPED' | 'DELIVERED';
}

type DeliveryCreationAttributes = Optional<DeliveryAttributes, 'id' | 'status'>;

export class Delivery
  extends Model<DeliveryAttributes, DeliveryCreationAttributes>
  implements DeliveryAttributes
{
  declare id: number;
  declare transactionId: number;
  declare productId: number;
  declare quantity: number;
  declare customerEmail: string;
  declare address: string;
  declare city: string;
  declare phone: string;
  declare status: 'ASSIGNED' | 'SHIPPED' | 'DELIVERED';
}

Delivery.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    transactionId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      unique: true,
      references: { model: 'transactions', key: 'id' },
    },
    productId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: 'products', key: 'id' },
    },
    quantity: { type: DataTypes.INTEGER, allowNull: false },
    customerEmail: { type: DataTypes.STRING, allowNull: false },
    address: { type: DataTypes.STRING, allowNull: false },
    city: { type: DataTypes.STRING, allowNull: false },
    phone: { type: DataTypes.STRING, allowNull: false },
    status: {
      type: DataTypes.ENUM('ASSIGNED', 'SHIPPED', 'DELIVERED'),
      allowNull: false,
      defaultValue: 'ASSIGNED',
    },
  },
  { sequelize, tableName: 'deliveries' }
);

Delivery.belongsTo(Transaction, { foreignKey: 'transactionId', as: 'transaction' });
Transaction.hasOne(Delivery, { foreignKey: 'transactionId', as: 'delivery' });
Delivery.belongsTo(Product, { foreignKey: 'productId', as: 'product' });
