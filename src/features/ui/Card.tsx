import type { HTMLAttributes } from "react";

type CardProps = HTMLAttributes<HTMLDivElement> & {
  padded?: boolean;
};

export function Card({ padded = true, className = "", ...props }: CardProps) {
  const padClass = padded ? "card-pad" : "";
  return (
    <div className={`card ${padClass} ${className}`.trim()} {...props} />
  );
}