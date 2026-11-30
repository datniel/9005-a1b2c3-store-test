import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../db';

interface ProductAttributes {
  id: number;
  name: string;
  description: string;
  nameEn: string | null;
  descriptionEn: string | null;
  price: number;
  stock: number;
  imageUrl: string | null;
}

type ProductCreationAttributes = Optional<ProductAttributes, 'id' | 'imageUrl' | 'nameEn' | 'descriptionEn'>;

export class Product
  extends Model<ProductAttributes, ProductCreationAttributes>
  implements ProductAttributes
{
  declare id: number;
  declare name: string;
  declare description: string;
  declare nameEn: string | null;
  declare descriptionEn: string | null;
  declare price: number;
  declare stock: number;
  declare imageUrl: string | null;
}

Product.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    // English translations (the frontend falls back to Spanish when empty)
    nameEn: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    descriptionEn: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    price: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      get() {
        return Number(this.getDataValue('price'));
      },
    },
    stock: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      validate: { min: 0 },
    },
    imageUrl: {
      type: DataTypes.STRING,
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'products',
  }
);
