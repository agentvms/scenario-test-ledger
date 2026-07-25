interface BadgeProps {
  status: string;
  className?: string;
}

export function Badge({ status, className = "" }: BadgeProps) {
  return (
    <span className={`badge badge-${status} ${className}`.trim()}>
      {status}
    </span>
  );
}
