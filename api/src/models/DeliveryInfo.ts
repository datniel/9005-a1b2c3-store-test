import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../db';

interface DeliveryInfoAttributes {
  id: number;
  email: string;
  address: string;
  city: string;
  phone: string;
}

type DeliveryInfoCreationAttributes = Optional<DeliveryInfoAttributes, 'id'>;

export class DeliveryInfo
  extends Model<DeliveryInfoAttributes, DeliveryInfoCreationAttributes>
  implements DeliveryInfoAttributes
{
  declare id: number;
  declare email: string;
  declare address: string;
  declare city: string;
  declare phone: string;
}

DeliveryInfo.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    email: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
      validate: { isEmail: true },
    },
    address: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    city: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    phone: {
      type: DataTypes.STRING,
      allowNull: false,
    },
  },
  {
    sequelize,
    tableName: 'delivery_infos',
  }
);
