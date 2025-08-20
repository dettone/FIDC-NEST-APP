import { Entity, PrimaryGeneratedColumn, Column, Index } from 'typeorm';

export type OutputTipo = 'Brasil Card' | 'Fundo';

@Entity('fidc_output')
@Index(['accountId', 'dueDate', 'eventDate'])
export class FidcOutputRow {
  @PrimaryGeneratedColumn('increment')
  id: number;

  @Column({ type: 'text' })
  accountId: string;

  @Column({ type: 'date' })
  dueDate: string;

  @Column({ type: 'date' })
  eventDate: string;

  @Column({ type: 'numeric', precision: 18, scale: 2 })
  amount: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'text', nullable: true })
  ccbLabel: string | null;

  @Column({ type: 'text' })
  tipo: OutputTipo;

  @Column({ type: 'integer', nullable: true })
  rawId: number | null;

  @Column({ type: 'integer', nullable: true })
  ccbId: number | null;

  @Column({ type: 'boolean', default: false })
  synthetic: boolean;
}
