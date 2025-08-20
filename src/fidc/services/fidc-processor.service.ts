import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TransactionRaw } from '../entities/transaction-raw.entity';
import { FidcOutputRow } from '../entities/output-row.entity';
import { Ccb } from '../entities/ccb.entity';
import { BRASILCARD_NATURES } from '../constants/brasilcard-natures';
import { toMoney, toNumber, splitProRata } from '../utils/money';

type Cycle = { dueDate: string; startDate: string; endDate: string };

type Overpay = {
  rawId: number | null;
  description: string;
  originDate: string; // YYYY-MM-DD
  amountLeft: number;
  attributedDueDate: string; // due_date do pagamento
};

type BcCycleState = {
  dueDate: string;
  totalDebitsUpToNow: number;  // soma de débitos Brasilcard
  paidUpToNow: number;         // créditos direcionados Brasilcard
  convertedToFund: number;     // já convertido para CCB
};

@Injectable()
export class FidcProcessorService {
  constructor(
    @InjectRepository(TransactionRaw) private rawRepo: Repository<TransactionRaw>,
    @InjectRepository(FidcOutputRow) private outRepo: Repository<FidcOutputRow>,
    @InjectRepository(Ccb) private ccbRepo: Repository<Ccb>,
  ) {}

  private mapDateToCycle(d: string, cycles: Cycle[]): Cycle | null {
    for (const c of cycles) {
      if (c.startDate <= d && d <= c.endDate) return c;
    }
    return null;
  }

  private dayPlus(dateStr: string, days: number): string {
    const d = new Date(dateStr + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }

  async processAccount(accountId: string, opts: { clearPrevious?: boolean } = {}): Promise<{ ccbCount: number; outRows: number; }> {
    // opcionalmente limpa saídas anteriores
    if (opts.clearPrevious) {
      await this.outRepo.delete({ accountId });
      await this.ccbRepo.delete({ accountId });
    }

    const raws = await this.rawRepo.find({
      where: { accountId },
      order: { referenceDate: 'ASC', creationDate: 'ASC', id: 'ASC' },
    });
    if (raws.length === 0) return { ccbCount: 0, outRows: 0 };

    // Constrói ciclos por due_date
    const byDue = new Map<string, Cycle>();
    for (const r of raws) {
      const ex = byDue.get(r.dueDate);
      if (!ex) byDue.set(r.dueDate, { dueDate: r.dueDate, startDate: r.startDate, endDate: r.endDate });
      else {
        if (r.startDate < ex.startDate) ex.startDate = r.startDate;
        if (r.endDate > ex.endDate) ex.endDate = r.endDate;
      }
    }
    const cycles = [...byDue.values()].sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1));

    // Estado em memória
    let ccbs: Ccb[] = [];
    const bcStates = new Map<string, BcCycleState>();
    for (const c of cycles) {
      bcStates.set(c.dueDate, { dueDate: c.dueDate, totalDebitsUpToNow: 0, paidUpToNow: 0, convertedToFund: 0 });
    }
    const overpays: Overpay[] = [];

    const outs: FidcOutputRow[] = [];
    const newCcbEntities: Ccb[] = [];

    type Event = { kind: 'RAW'; r: TransactionRaw; refDate: string } | { kind: 'DUE_CHECK'; dueDate: string; refDate: string };

    const events: Event[] = raws.map(r => ({ kind: 'RAW', r, refDate: r.referenceDate.toISOString().slice(0, 10) }));
    for (const c of cycles) events.push({ kind: 'DUE_CHECK', dueDate: c.dueDate, refDate: this.dayPlus(c.dueDate, 1) });
    // MUITO IMPORTANTE: no mesmo dia, processar DUE_CHECK antes de RAW (cria CCB de manhã; depois pagamentos do mesmo dia já caem na CCB)
    events.sort((a, b) => {
      if (a.refDate === b.refDate) {
        if (a.kind === b.kind) return 0;
        return a.kind === 'DUE_CHECK' ? -1 : 1;
      }
      return a.refDate < b.refDate ? -1 : 1;
    });

    const pushOut = (o: Omit<FidcOutputRow, 'id'>) => {
      const row = new FidcOutputRow();
      Object.assign(row, o);
      outs.push(row);
    };
    const getCcbLabel = (id: number | null) => (id ? `CCB ${id}` : null);

    const applyOverpayToNewDebt = (eventDate: string) => {
      for (const op of overpays) {
        if (op.amountLeft <= 0) continue;
        for (const ccb of ccbs) {
          if (op.amountLeft <= 0) break;
          const bal = toNumber(ccb.currentBalance);
          if (bal <= 0) continue;
          const pay = Math.min(bal, op.amountLeft);
          ccb.currentBalance = toMoney(bal - pay);
          op.amountLeft = Math.round((op.amountLeft - pay) * 100) / 100;
          pushOut({
            accountId,
            dueDate: op.attributedDueDate,
            eventDate,
            amount: toMoney(-pay),
            description: `[A MAIOR] Auto-aplicação de pagamento: ${op.description}`,
            ccbLabel: getCcbLabel(ccb.id),
            tipo: 'Fundo',
            rawId: null,
            ccbId: ccb.id,
            synthetic: true,
          });
        }
        // poderia aplicar em Brasilcard aqui se ainda sobrar e houver BC em aberto
        if (op.amountLeft > 0) {
          const dues = cycles.map(c => c.dueDate).sort();
          for (const due of dues) {
            if (op.amountLeft <= 0) break;
            const st = bcStates.get(due)!;
            const bcOutstanding = Math.max(0, st.totalDebitsUpToNow - st.paidUpToNow - st.convertedToFund);
            if (bcOutstanding <= 0) continue;
            const pay = Math.min(bcOutstanding, op.amountLeft);
            st.paidUpToNow = Math.round((st.paidUpToNow + pay) * 100) / 100;
            op.amountLeft = Math.round((op.amountLeft - pay) * 100) / 100;
            pushOut({
              accountId,
              dueDate: op.attributedDueDate,
              eventDate,
              amount: toMoney(-pay),
              description: `[A MAIOR] Auto-aplicação de pagamento: ${op.description}`,
              ccbLabel: null,
              tipo: 'Brasil Card',
              rawId: null,
              ccbId: null,
              synthetic: true,
            });
          }
        }
      }
      // limpa zerados
      for (let i = overpays.length - 1; i >= 0; i--) if (overpays[i].amountLeft <= 0.000001) overpays.splice(i, 1);
    };

    const allocateFundDebitAcrossCcbs = (amount: number, eventDate: string, raw: TransactionRaw, attributedDue: string) => {
      const balances = ccbs.map(c => toNumber(c.currentBalance));
      const parts = splitProRata(amount, balances);
      for (let i = 0; i < ccbs.length; i++) {
        const share = parts[i];
        if (share <= 0) continue;
        const ccb = ccbs[i];
        ccb.currentBalance = toMoney(toNumber(ccb.currentBalance) + share);
        pushOut({
          accountId,
          dueDate: attributedDue,
          eventDate,
          amount: toMoney(share),
          description: raw.description ?? `Natureza Fundo ${raw.natureCode ?? ''}`.trim(),
          ccbLabel: getCcbLabel(ccb.id),
          tipo: 'Fundo',
          rawId: raw.id,
          ccbId: ccb.id,
          synthetic: false,
        });
      }
      applyOverpayToNewDebt(eventDate);
    };

    for (const ev of events) {
      if (ev.kind === 'RAW') {
        const r = ev.r;
        const refD = ev.refDate;
        const amt = Math.abs(toNumber(r.amount));
        const cycleForPayment = this.mapDateToCycle(refD, cycles);

        if (r.isCredit) {
          let remaining = amt;
          ccbs.sort((a, b) => (a.openDate < b.openDate ? -1 : 1));
          for (const ccb of ccbs) {
            if (remaining <= 0) break;
            const bal = toNumber(ccb.currentBalance);
            if (bal <= 0) continue;
            const pay = Math.min(bal, remaining);
            ccb.currentBalance = toMoney(bal - pay);
            remaining = Math.round((remaining - pay) * 100) / 100;
            pushOut({
              accountId,
              dueDate: cycleForPayment?.dueDate ?? r.dueDate,
              eventDate: refD,
              amount: toMoney(-pay),
              description: r.description ?? 'Pagamento',
              ccbLabel: getCcbLabel(ccb.id),
              tipo: 'Fundo',
              rawId: r.id,
              ccbId: ccb.id,
              synthetic: false,
            });
          }
          if (remaining > 0) {
            for (const c of cycles) {
              if (remaining <= 0) break;
              const st = bcStates.get(c.dueDate)!;
              const bcOutstanding = Math.max(0, st.totalDebitsUpToNow - st.paidUpToNow - st.convertedToFund);
              if (bcOutstanding <= 0) continue;
              const pay = Math.min(bcOutstanding, remaining);
              st.paidUpToNow = Math.round((st.paidUpToNow + pay) * 100) / 100;
              remaining = Math.round((remaining - pay) * 100) / 100;
              pushOut({
                accountId,
                dueDate: cycleForPayment?.dueDate ?? r.dueDate,
                eventDate: refD,
                amount: toMoney(-pay),
                description: r.description ?? 'Pagamento',
                ccbLabel: null,
                tipo: 'Brasil Card',
                rawId: r.id,
                ccbId: null,
                synthetic: false,
              });
            }
          }
          if (remaining > 0.000001) {
            overpays.push({
              rawId: r.id,
              description: r.description ?? 'Pagamento',
              originDate: refD,
              amountLeft: Math.round(remaining * 100) / 100,
              attributedDueDate: cycleForPayment?.dueDate ?? r.dueDate,
            });
          }
          continue;
        }

        const isBrasilcard = BRASILCARD_NATURES.has(r.natureCode ?? -1);
        if (isBrasilcard) {
          const st = bcStates.get(r.dueDate)!;
          st.totalDebitsUpToNow = Math.round((st.totalDebitsUpToNow + amt) * 100) / 100;
          pushOut({
            accountId,
            dueDate: r.dueDate,
            eventDate: refD,
            amount: toMoney(amt),
            description: r.description ?? `BC ${r.natureCode ?? ''}`.trim(),
            ccbLabel: null,
            tipo: 'Brasil Card',
            rawId: r.id,
            ccbId: null,
            synthetic: false,
          });
          applyOverpayToNewDebt(refD);
        } else {
          const cycleForDebit = this.mapDateToCycle(refD, cycles);
          if (ccbs.length === 0) {
            // sem CCB aberta ainda; registra aviso
            pushOut({
              accountId,
              dueDate: (cycleForDebit?.dueDate ?? r.dueDate),
              eventDate: refD,
              amount: toMoney(0),
              description: `[WARN] Fundo sem CCB aberta no momento; distribuição adiada do valor ${toMoney(amt)} (raw ${r.id})`,
              ccbLabel: null,
              tipo: 'Fundo',
              rawId: r.id,
              ccbId: null,
              synthetic: true,
            });
            // opcional: bufferizar para redistribuir quando abrir a 1a CCB
          } else {
            allocateFundDebitAcrossCcbs(amt, refD, r, (cycleForDebit?.dueDate ?? r.dueDate));
          }
        }
      } else {
        // DUE_CHECK
        const due = ev.dueDate;
        const openDate = ev.refDate;
        const st = bcStates.get(due)!;
        const bcOutstandingAtDue = Math.max(0, st.totalDebitsUpToNow - st.paidUpToNow - st.convertedToFund);
        if (bcOutstandingAtDue > 0.000001) {
          const ccb = new Ccb();
          ccb.accountId = accountId;
          ccb.openDate = openDate;
          ccb.originDueDate = due;
          ccb.initialPrincipal = toMoney(bcOutstandingAtDue);
          ccb.currentBalance = toMoney(bcOutstandingAtDue);
          ccb.closedDate = null;
          newCcbEntities.push(ccb);
          const tempId = (ccbs.length ? ccbs[ccbs.length - 1].id : 0) + 1;
          const inMem: Ccb = Object.assign(new Ccb(), { ...ccb, id: tempId });
          ccbs.push(inMem);
          st.convertedToFund = Math.round((st.convertedToFund + bcOutstandingAtDue) * 100) / 100;

          pushOut({ accountId, dueDate: due, eventDate: openDate, amount: toMoney(-bcOutstandingAtDue), description: 'CCB Brasil Card', ccbLabel: null, tipo: 'Brasil Card', rawId: null, ccbId: null, synthetic: true });
          pushOut({ accountId, dueDate: due, eventDate: openDate, amount: toMoney(bcOutstandingAtDue), description: `CCB ${tempId}`, ccbLabel: `CCB ${tempId}`, tipo: 'Fundo', rawId: null, ccbId: tempId, synthetic: true });

          applyOverpayToNewDebt(openDate);
        }
        for (const ccb of ccbs) {
          const bal = toNumber(ccb.currentBalance);
          if (bal <= 0 && !ccb.closedDate) ccb.closedDate = ev.refDate;
        }
      }
    }

    if (newCcbEntities.length) await this.ccbRepo.save(newCcbEntities);
    if (outs.length) await this.outRepo.save(outs);

    return { ccbCount: newCcbEntities.length, outRows: outs.length };
  }
}
