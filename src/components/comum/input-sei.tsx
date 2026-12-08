"use client";
import { Input } from "@/components/ui/input";
import { mascararSei } from "@/lib/sei";

export function InputSei({
  value,
  onChange,
  placeholder = "26.000107-4",
  ...props
}: Omit<React.ComponentProps<typeof Input>, "value" | "onChange"> & {
  value: string;
  onChange: (valor: string) => void;
}) {
  return (
    <Input
      {...props}
      inputMode="numeric"
      maxLength={11}
      placeholder={placeholder}
      className={`tabular font-mono ${props.className ?? ""}`}
      value={value}
      onChange={(e) => onChange(mascararSei(e.target.value))}
    />
  );
}
