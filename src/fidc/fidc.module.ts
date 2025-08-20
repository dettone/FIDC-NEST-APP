import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TransactionRaw } from './entities/transaction-raw.entity';
import { FidcOutputRow } from './entities/output-row.entity';
import { Ccb } from './entities/ccb.entity';
import { FidcProcessorService } from './services/fidc-processor.service';
import { FidcController } from './controllers/fidc.controller';
import { ImportExcelService } from './services/import-excel.service';

@Module({
  imports: [TypeOrmModule.forFeature([TransactionRaw, FidcOutputRow, Ccb])],
  providers: [FidcProcessorService, ImportExcelService],
  controllers: [FidcController],
  exports: [FidcProcessorService],
})
export class FidcModule {}
