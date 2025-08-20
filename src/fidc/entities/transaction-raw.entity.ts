import { Entity, PrimaryGeneratedColumn, Column, Index } from 'typeorm';

@Entity('transactions_raw')
@Index(['accountId', 'referenceDate'])
@Index(['accountId', 'dueDate'])
export class TransactionRaw {
  @PrimaryGeneratedColumn('increment')
  id: number;

  @Column({ type: 'text' })
  accountId: string;

  @Column({ type: 'timestamptz' })
  referenceDate: Date;

  @Column({ type: 'timestamptz' })
  creationDate: Date;

  @Column({ type: 'date' })
  dueDate: string; // YYYY-MM-DD

  @Column({ type: 'date' })
  startDate: string;

  @Column({ type: 'date' })
  endDate: string;

  @Column({ type: 'boolean' })
  isCredit: boolean;

  @Column({ type: 'numeric', precision: 18, scale: 2 })
  amount: string; // manter como string no TypeORM p/ precisão

  @Column({ type: 'integer', nullable: true })
  natureCode: number | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;
}
