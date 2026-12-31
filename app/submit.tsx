"use client";
import { useFormStatus } from "react-dom";
/** Shows that something is happening and blocks a second click, which would start the work again. */
export default function Submit({ children, busy, className = "go", ...rest }: { children: React.ReactNode; busy: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) { const { pending } = useFormStatus(); return <button className={className} disabled={pending} {...rest}>{pending ? busy : children}</button>; }
