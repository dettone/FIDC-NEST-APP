import { AppDataSource } from '../src/data-source';
import { Repository } from 'typeorm';
import { TransactionRaw } from '../src/fidc/entities/transaction-raw.entity';
import * as fs from 'fs';
import * as path from 'path';
import * as XLSX from 'xlsx';

function argVal(name: string, alias?: string): string | undefined {
  const idx = process.argv.findIndex(a => a.startsWith(`--${name}=`) || a === `--${name}`);
  if (idx !== -1) {
    const a = process.argv[idx];
    if (a.includes('=')) return a.split('=')[1];
    return process.argv[idx + 1];
  }
  if (alias) {
    const idy = process.argv.findIndex(a => a.startsWith(`-${alias}=`) || a === `-${alias}`);
    if (idy !== -1) {
      const a = process.argv[idy];
      if (a.includes('=')) return a.split('=')[1];
      return process.argv[idy + 1];
    }
  }
  return undefined;
}

function norm(s: any): string { return String(s || '').trim().toLowerCase().replace(/\s+/g, '_'); }
function toDateOnly(d: any): string { const dt = d instanceof Date ? d : new Date(d); return isNaN(dt.getTime()) ? null as any : dt.toISOString().slice(0, 10); }
function toTimestamp(d: any): Date { if (d instanceof Date) return d; const dt = new Date(d); return isNaN(dt.getTime()) ? null as any : dt; }

async function main() {
  const file = argVal('file', 'f');
  const account = argVal('account', 'a') || 'ACC1';
  const clear = (argVal('clear', 'c') || '').toLowerCase() === 'true';
  if (!file) { console.error('Uso: npm run import:excel -- --file=./data/file.xlsx --account=ACC1 --clear=true'); process.exit(1); }
  const full = path.resolve(process.cwd(), file);
  const buf = fs.readFileSync(full);

  await AppDataSource.initialize();
  const repo: Repository<TransactionRaw> = AppDataSource.getRepository(TransactionRaw);
  if (clear) await repo.delete({ accountId: account });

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

    if (!dueDate || !startDate || !endDate || !referenceDate || !creationDate || !Number.isFinite(amountNum)) continue;

    const e = new TransactionRaw();
    e.accountId = account;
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

  if (entities.length) await repo.save(entities);
  console.log('Imported rows:', entities.length);
  await AppDataSource.destroy();
}

main().catch(e => { console.error(e); process.exit(1); });
