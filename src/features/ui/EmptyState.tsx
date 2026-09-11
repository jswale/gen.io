export function EmptyState({
  title,
  subtitle,
  testId,
}: {
  title: string;
  subtitle?: string;
  testId?: string;
}) {
  return (
    <div className="empty-panel" data-testid={testId}>
      <p className="empty-panel-title">{title}</p>
      {subtitle && <p className="empty-panel-subtitle">{subtitle}</p>}
    </div>
  );
}
