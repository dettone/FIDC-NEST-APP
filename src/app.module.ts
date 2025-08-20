import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FidcModule } from './fidc/fidc.module';
import { TransactionRaw } from './fidc/entities/transaction-raw.entity';
import { FidcOutputRow } from './fidc/entities/output-row.entity';
import { Ccb } from './fidc/entities/ccb.entity';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        type: 'postgres',
        host: process.env.DB_HOST,
        port: parseInt(process.env.DB_PORT || '5432', 10),
        username: process.env.DB_USER,
        password: process.env.DB_PASS,
        database: process.env.DB_NAME,
        entities: [TransactionRaw, FidcOutputRow, Ccb],
        synchronize: process.env.DB_SYNC === 'true',
      }),
    }),
    FidcModule,
  ],
})
export class AppModule {}
