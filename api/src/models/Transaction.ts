import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../db';
import { Product } from './Product';

export type TransactionStatus = 'PENDING' | 'APPROVED' | 'DECLINED' | 'VOIDED' | 'ERROR';

interface TransactionAttributes {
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
  cardHolder: string;
  customerEmail: string;
  deliveryAddress: string;
  deliveryCity: string;
  deliveryPhone: string;
  wompiTransactionId: string | null;
}

type TransactionCreationAttributes = Optional<
  TransactionAttributes,
  'id' | 'status' | 'statusMessage' | 'wompiTransactionId'
>;

export class Transaction
  extends Model<TransactionAttributes, TransactionCreationAttributes>
  implements TransactionAttributes
{
  declare id: number;
  declare reference: string;
  declare status: TransactionStatus;
  declare statusMessage: string | null;
  declare productId: number;
  declare quantity: number;
  declare productAmount: number;
  declare baseFee: number;
  declare deliveryFee: number;
  declare total: number;
  declare cardBrand: string;
  declare cardLastFour: string;
  declare cardHolder: string;
  declare customerEmail: string;
  declare deliveryAddress: string;
  declare deliveryCity: string;
  declare deliveryPhone: string;
  declare wompiTransactionId: string | null;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

const money = (field: string) => ({
  type: DataTypes.DECIMAL(12, 2),
  allowNull: false,
  get(this: Model) {
    return Number(this.getDataValue(field));
  },
});

Transaction.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    reference: { type: DataTypes.STRING, allowNull: false, unique: true },
    status: {
      type: DataTypes.ENUM('PENDING', 'APPROVED', 'DECLINED', 'VOIDED', 'ERROR'),
      allowNull: false,
      defaultValue: 'PENDING',
    },
    statusMessage: { type: DataTypes.STRING, allowNull: true },
    productId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: 'products', key: 'id' },
    },
    quantity: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1 } },
    productAmount: money('productAmount'),
    baseFee: money('baseFee'),
    deliveryFee: money('deliveryFee'),
    total: money('total'),
    cardBrand: { type: DataTypes.STRING, allowNull: false },
    cardLastFour: { type: DataTypes.STRING(4), allowNull: false },
    cardHolder: { type: DataTypes.STRING, allowNull: false },
    customerEmail: { type: DataTypes.STRING, allowNull: false, validate: { isEmail: true } },
    deliveryAddress: { type: DataTypes.STRING, allowNull: false },
    deliveryCity: { type: DataTypes.STRING, allowNull: false },
    deliveryPhone: { type: DataTypes.STRING, allowNull: false },
    wompiTransactionId: { type: DataTypes.STRING, allowNull: true },
  },
  { sequelize, tableName: 'transactions' }
);

Transaction.belongsTo(Product, { foreignKey: 'productId', as: 'product' });
Product.hasMany(Transaction, { foreignKey: 'productId', as: 'transactions' });
