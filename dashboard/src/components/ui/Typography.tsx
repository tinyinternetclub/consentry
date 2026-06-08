import * as React from "react";
import { cn } from "../../lib/utils";

type TypographyVariant =
  | "hero"
  | "h1"
  | "h2"
  | "h3"
  | "lead"
  | "body"
  | "muted"
  | "small"
  | "code"
  | "state"
  | "stat";

type TypographyWeight = "light" | "normal" | "medium" | "semibold";
type TypographyState = "active" | "inactive";
type TypographySize = "default" | "sm" | "large";

const weightMap: Record<TypographyWeight, string> = {
  light: "font-light",
  normal: "font-normal",
  medium: "font-medium",
  semibold: "font-semibold",
};

const variantDefaults: Record<
  TypographyVariant,
  {
    as: React.ElementType;
    className: string;
    allowedWeights?: TypographyWeight[];
  }
> = {
  hero: {
    as: "h1",
    className:
      "font-normal text-neutral-900 dark:text-neutral-100 leading-tight break-all text-[18px] min-[400px]:text-[24px] sm:text-[22px]",
    allowedWeights: ["light", "normal", "medium"],
  },
  h1: {
    as: "h1",
    className:
      "font-normal text-neutral-900 dark:text-neutral-100 leading-tight tracking-tight text-[22px] min-[400px]:text-[25px] sm:text-[28px]",
    allowedWeights: ["light", "normal", "medium"],
  },
  h2: {
    as: "h2",
    className:
      "font-normal text-neutral-900 dark:text-neutral-100 break-all text-[14px] min-[400px]:text-[15px] sm:text-xl pb-2",
    allowedWeights: ["light", "normal", "medium", "semibold"],
  },
  h3: {
    as: "h3",
    className:
      "font-normal text-neutral-900 dark:text-neutral-100 leading break-all md:break-normal text-[14px] min-[400px]:text-[15px]",
    allowedWeights: ["normal", "medium", "semibold"],
  },
  lead: {
    as: "p",
    className:
      "font-normal text-neutral-600 dark:text-neutral-300 leading-[1.6] text-[13px] min-[400px]:text-sm  leading-2",
    allowedWeights: ["normal", "medium"],
  },
  body: {
    as: "p",
    className: "font-normal text-neutral-700 dark:text-neutral-400 leading-[2]",
    allowedWeights: ["normal", "medium"],
  },
  muted: {
    as: "p",
    className: "text-neutral-500 dark:text-neutral-400",
    allowedWeights: ["normal", "medium"],
  },
  small: {
    as: "p",
    className:
      "text-xs font-medium tracking-tight text-neutral-500 dark:text-neutral-400",
    allowedWeights: ["normal", "medium", "semibold"],
  },
  code: {
    as: "code",
    className:
      "text-[11px] bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-normal px-1 py-0.5 rounded font-mono",
    allowedWeights: ["normal", "medium"],
  },
  state: {
    as: "span",
    className: "text-neutral-500 dark:text-neutral-400 text-[13px]",
    allowedWeights: ["normal", "medium"],
  },
  stat: {
    as: "span",
    className:
      "text-2xl md:text-3xl font-light text-neutral-900 dark:text-neutral-100 leading-none",
    allowedWeights: ["light", "normal"],
  },
};

const bodySizes: Record<string, string> = {
  default: "text-[13px] min-[400px]:text-[14px]",
  sm: "text-[13px]",
};

const mutedSizes: Record<string, string> = {
  default: "text-[13px] min-[400px]:text-sm",
  sm: "text-xs",
};

const heroSizes: Record<string, string> = {
  default: "",
  large: "text-[20px] min-[400px]:text-[24px] sm:text-[24px]",
};

const stateSizes: Record<string, string> = {
  default: "text-[13px]",
  sm: "text-xs",
};

const stateStyles: Record<TypographyState, string> = {
  active: "opacity-50",
  inactive: "",
};

const uppercaseStyles: Partial<Record<TypographyVariant, string>> = {
  small: "uppercase tracking-wide leading-[1.15]",
};

interface TypographyProps extends React.HTMLAttributes<HTMLElement> {
  variant?: TypographyVariant;
  as?: React.ElementType;
  weight?: TypographyWeight;
  uppercase?: boolean;
  state?: TypographyState;
  size?: TypographySize;
}

const Typography = React.forwardRef<HTMLElement, TypographyProps>(
  (
    {
      className,
      variant = "body",
      as,
      weight,
      uppercase,
      state,
      size = "default",
      ...props
    },
    ref,
  ) => {
    const defaults = variantDefaults[variant];
    const Component = as ?? defaults.as;

    return (
      <Component
        ref={ref}
        className={cn(
          // Remove font-* from defaults when we're overriding it
          weight
            ? defaults.className.replace(/font-\w+/, "")
            : defaults.className,
          // Override weight if explicitly provided
          weight && weightMap[weight],
          // Body size variant
          variant === "body" && bodySizes[size],
          // Muted size variant
          variant === "muted" && mutedSizes[size],
          // Hero size variant
          variant === "hero" && size === "large" && heroSizes[size],
          // State size variant
          variant === "state" && stateSizes[size],
          // State active/inactive
          variant === "state" && state && stateStyles[state],
          // Uppercase label treatment for variants that opt into it
          uppercase && uppercaseStyles[variant],
          className,
        )}
        {...props}
      />
    );
  },
);
Typography.displayName = "Typography";

export { Typography, type TypographyProps, type TypographyVariant };
