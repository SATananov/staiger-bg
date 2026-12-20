"use client";
import type { ButtonHTMLAttributes } from "react";
export function ConfirmSubmit({ message, onClick, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { message: string }) {
  return <button {...props} type="submit" onClick={(event) => {
    onClick?.(event);
    if (!event.defaultPrevented && !window.confirm(message)) event.preventDefault();
  }}/>;
}
