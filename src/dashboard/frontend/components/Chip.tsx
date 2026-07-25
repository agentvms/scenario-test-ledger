interface ChipProps {
  label: string;
  alert?: boolean;
}

export function Chip({ label, alert = false }: ChipProps) {
  return (
    <span className={`chip${alert ? " chip-alert" : ""}`}>{label}</span>
  );
}
