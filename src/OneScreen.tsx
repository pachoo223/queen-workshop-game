import type { CSSProperties, ReactNode } from "react";

interface OneScreenProps {
  children: ReactNode;
  className?: string;
  maxWidth?: string;
}

function Fill({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`min-h-0 flex-1 ${className ?? ""}`}>{children}</div>;
}

export function OneScreen({ children, className, maxWidth }: OneScreenProps) {
  const style: CSSProperties | undefined = maxWidth ? { maxWidth } : undefined;
  return (
    <div
      className={`mx-auto flex h-dvh w-full flex-col overflow-hidden ${className ?? ""}`}
      style={style}
    >
      {children}
    </div>
  );
}

OneScreen.Fill = Fill;
