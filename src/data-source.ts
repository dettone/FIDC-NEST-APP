import 'reflect-metadata';
import * as dotenv from 'dotenv';
import { DataSource } from 'typeorm';
import { TransactionRaw } from './fidc/entities/transaction-raw.entity';
import { FidcOutputRow } from './fidc/entities/output-row.entity';
import { Ccb } from './fidc/entities/ccb.entity';
import { InitSchema1710000000000 } from './migrations/1710000000000-InitSchema';

dotenv.config();

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  entities: [TransactionRaw, FidcOutputRow, Ccb],
  migrations: [InitSchema1710000000000],
  synchronize: false,
  logging: false,
});
