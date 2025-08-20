import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TransactionRaw } from '../entities/transaction-raw.entity';
import * as XLSX from 'xlsx';

function norm(s: any): string {
  return String(s || '').trim().toLowerCase().replace(/\s+/g, '_');
}

function toDateOnly(d: any): string {
  if (!d) return null as any;
  const dt = d instanceof Date ? d : new Date(d);
  if (isNaN(dt.getTime())) return null as any;
  return dt.toISOString().slice(0, 10);
}

function toTimestamp(d: any): Date {
  if (!d) return null as any;
  if (d instanceof Date) return d;
  const dt = new Date(d);
  return isNaN(dt.getTime()) ? null as any : dt;
}

@Injectable()
export class ImportExcelService {
  constructor(@InjectRepository(TransactionRaw) private rawRepo: Repository<TransactionRaw>) {}

  async importBuffer(accountId: string, buf: Buffer, clear = false): Promise<{ inserted: number }>
  {
    if (clear) await this.rawRepo.delete({ accountId });

    const wb = XLSX.read(buf, { type: 'buffer', cellDates: true });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows: any[] = XLSX.utils.sheet_to_json(ws, { defval: null });

    const entities: TransactionRaw[] = [];
    for (const row of rows) {
      const map: Record<string, any> = {};
      for (const [k, v] of Object.entries(row)) map[norm(k)] = v;

      const dueDate = toDateOnly(map['due_date']);
      const startDate = toDateOnly(map['start_date']);
      const endDate = toDateOnly(map['end_date'] ?? map['enddate']);
      const referenceDate = toTimestamp(map['reference_date']);
      const creationDate = toTimestamp(map['creation_date']);
      const isCredit = String(map['is_credit']).toLowerCase() in { 'true':1, '1':1, 't':1, 'yes':1 };
      let amount = map['amount'];
      if (typeof amount === 'string') amount = amount.replace(',', '.');
      const amountNum = Number(amount);

      const natureCode = map['transaction_type_id'] ?? map['nature_code'] ?? null;
      const description = map['abbreviated_description'] ?? map['description'] ?? null;

      if (!dueDate || !startDate || !endDate || !referenceDate || !creationDate || !Number.isFinite(amountNum)) {
        // pula linha inválida
        continue;
      }

      const e = new TransactionRaw();
      e.accountId = accountId;
      e.dueDate = dueDate;
      e.startDate = startDate;
      e.endDate = endDate;
      e.referenceDate = referenceDate;
      e.creationDate = creationDate;
      e.isCredit = isCredit;
      e.amount = amountNum.toFixed(2);
      e.natureCode = natureCode != null ? Number(natureCode) : null;
      e.description = description ? String(description) : null;
      entities.push(e);
    }

    if (entities.length) await this.rawRepo.save(entities);
    return { inserted: entities.length };
  }
}
