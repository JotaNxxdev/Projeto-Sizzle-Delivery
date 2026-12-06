import type { LucideIcon } from 'lucide-react';
import { ArrowDown, ArrowUp } from 'lucide-react';

interface Props {
  icon: LucideIcon;
  label: string;
  value: string;
  // % de variação vs. o período anterior comparável (ex.: hoje vs. ontem).
  // Omitido quando não existe uma comparação honesta (ex.: contagem total
  // sem histórico) — nunca mostramos uma seta/percentual inventado.
  delta?: number;
  deltaLabel?: string;
  // Texto complementar sem seta/percentual (ex.: "86 abertos agora"),
  // pra quando não existe comparação mas ainda vale mostrar um detalhe.
  caption?: string;
}

export default function StatCard({ icon: Icon, label, value, delta, deltaLabel = 'vs. ontem', caption }: Props) {
  const hasDelta = delta !== undefined && Number.isFinite(delta);
  const isUp = hasDelta && delta! >= 0;

  return (
    <div className="stat-card">
      <div className="stat-card-icon">
        <Icon size={18} aria-hidden="true" />
      </div>
      <div className="stat-card-body">
        <span className="stat-card-label">{label}</span>
        <strong className="stat-card-value">{value}</strong>
        {hasDelta ? (
          <span className={isUp ? 'stat-card-delta stat-card-delta-up' : 'stat-card-delta stat-card-delta-down'}>
            {isUp ? <ArrowUp size={12} aria-hidden="true" /> : <ArrowDown size={12} aria-hidden="true" />}
            {Math.abs(delta!).toFixed(1)}% <span className="stat-card-delta-label">{deltaLabel}</span>
          </span>
        ) : (
          caption && <span className="stat-card-caption">{caption}</span>
        )}
      </div>
    </div>
  );
}
