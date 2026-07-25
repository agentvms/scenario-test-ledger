interface HeaderProps {
  title?: string;
  meta?: string;
}

export function Header({ title = "Scenario Test Ledger", meta }: HeaderProps) {
  return (
    <header>
      <div className="header-inner">
        <div className="header-brand">
          <span className="material-icons-outlined header-icon">terminal</span>
          <h1>{title}</h1>
        </div>
        {meta && <p id="meta">{meta}</p>}
      </div>
    </header>
  );
}
