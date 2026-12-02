interface StatCardProps {
  label: string;
  value: number;
  description: string;
  icon: string;
}

export function StatCard({ label, value, description, icon }: StatCardProps) {
  return (
    <article className="admin-stat-card">
      <div className="admin-stat-card__top">
        <span>{label}</span>
        <span className="admin-stat-card__icon" aria-hidden="true">
          {icon}
        </span>
      </div>
      <strong>{value.toLocaleString()}</strong>
      <p>{description}</p>
    </article>
  );
}
