import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const styles = cva(
  "inline-flex items-center justify-center gap-2 rounded-control font-medium whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-55",
  {
    variants: {
      variant: {
        primary: "bg-brand text-white not-disabled:hover:bg-brand-strong",
        secondary: "border border-control bg-white text-ink not-disabled:hover:bg-frost",
        quiet: "text-brand not-disabled:hover:bg-brand-tint",
        danger: "border border-danger bg-white text-danger not-disabled:hover:bg-danger-tint",
      },
      size: {
        // 44px for client pages, 36px for dense admin pages.
        default: "h-11 px-4 text-body",
        compact: "h-9 px-3 text-ui",
      },
    },
    defaultVariants: { variant: "primary", size: "default" },
  },
);

type ButtonStyle = VariantProps<typeof styles> & { className?: string };

export function buttonStyles({ variant, size, className }: ButtonStyle = {}) {
  return cn(styles({ variant, size }), className);
}

type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof styles> & {
    /** While set, the button is busy and shows this text, e.g. "Saving…". */
    pendingLabel?: string;
  };

export function Button({
  variant,
  size,
  className,
  pendingLabel,
  children,
  disabled,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className={buttonStyles({ variant, size, className })}
      disabled={disabled || !!pendingLabel}
      aria-busy={pendingLabel ? true : undefined}
    >
      {pendingLabel ?? children}
    </button>
  );
}
