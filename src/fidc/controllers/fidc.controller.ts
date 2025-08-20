import { Controller, Get, Post, Param, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FidcProcessorService } from '../services/fidc-processor.service';
import { ImportExcelService } from '../services/import-excel.service';
import { FileInterceptor } from '@nestjs/platform-express';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { FidcOutputRow } from '../entities/output-row.entity';
import { Ccb } from '../entities/ccb.entity';

@Controller('fidc')
export class FidcController {
  constructor(
    private readonly processor: FidcProcessorService,
    private readonly importer: ImportExcelService,
    @InjectRepository(FidcOutputRow) private outRepo: Repository<FidcOutputRow>,
    @InjectRepository(Ccb) private ccbRepo: Repository<Ccb>,
  ) {}

  @Post('import')
  @UseInterceptors(FileInterceptor('file'))
  async importExcel(@UploadedFile() file: Express.Multer.File, @Query('accountId') accountId: string, @Query('clear') clear?: string) {
    if (!file) return { error: 'arquivo não enviado (campo file)' };
    if (!accountId) return { error: 'accountId é obrigatório' };
    const res = await this.importer.importBuffer(accountId, file.buffer, clear === 'true');
    return res;
  }

  @Post('process/:accountId')
  async process(@Param('accountId') accountId: string, @Query('clear') clear?: string) {
    const res = await this.processor.processAccount(accountId, { clearPrevious: clear === 'true' });
    return res;
  }

  @Get('output/:accountId')
  async listOutput(@Param('accountId') accountId: string) {
    return await this.outRepo.find({ where: { accountId }, order: { dueDate: 'ASC', eventDate: 'ASC', id: 'ASC' } });
  }

  @Get('ccbs/:accountId')
  async listCcbs(@Param('accountId') accountId: string) {
    return await this.ccbRepo.find({ where: { accountId }, order: { openDate: 'ASC', id: 'ASC' } });
  }
}
