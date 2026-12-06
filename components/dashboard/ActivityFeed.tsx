import { ShoppingBag, Store, UserPlus } from 'lucide-react';
import type { ActivityItem } from '@/lib/admin-data';
import EmptyState from '@/components/ui/EmptyState';

const ICON_BY_KIND = { order: ShoppingBag, restaurant: Store, user: UserPlus };

export default function ActivityFeed({ items }: { items: ActivityItem[] }) {
  if (items.length === 0) {
    return <EmptyState icon={ShoppingBag} title="Nenhuma atividade ainda" />;
  }

  return (
    <ul className="activity-feed">
      {items.map((item) => {
        const Icon = ICON_BY_KIND[item.kind];
        return (
          <li key={item.id} className="activity-feed-item">
            <span className={`activity-feed-icon activity-feed-icon-${item.kind}`}>
              <Icon size={14} aria-hidden="true" />
            </span>
            <div>
              <p>{item.title}</p>
              <span>
                {item.subtitle} · {item.at}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
