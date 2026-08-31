import type { InputHTMLAttributes, ReactNode } from "react";
import { useId } from "react";

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: ReactNode;
};

export function TextField({
  label,
  hint,
  className = "",
  ...props
}: TextFieldProps) {
  const id = useId();
  return (
    <div className={`field ${className}`.trim()}>
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <input id={id} className="input" {...props} />
      {hint ? <p className="field-hint">{hint}</p> : null}
    </div>
  );
}