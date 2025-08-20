import { Entity, PrimaryGeneratedColumn, Column, Index } from 'typeorm';

@Entity('ccbs')
@Index(['accountId', 'openDate'])
export class Ccb {
  @PrimaryGeneratedColumn('increment')
  id: number;

  @Column({ type: 'text' })
  accountId: string;

  @Column({ type: 'date' })
  openDate: string; // normalmente dueDate + 1

  @Column({ type: 'date' })
  originDueDate: string;

  @Column({ type: 'numeric', precision: 18, scale: 2 })
  initialPrincipal: string;

  @Column({ type: 'numeric', precision: 18, scale: 2 })
  currentBalance: string;

  @Column({ type: 'date', nullable: true })
  closedDate: string | null;
}
