import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { animate } from "animejs"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 relative overflow-hidden" +
" hover-elevate active-elevate-2",
  {
    variants: {
      variant: {
        default:
           // @replit: no hover, and add primary border
           "bg-primary text-primary-foreground border border-primary-border",
        destructive:
          "bg-destructive text-destructive-foreground shadow-sm border-destructive-border",
        outline:
          // @replit Shows the background color of whatever card / sidebar / accent background it is inside of.
          // Inherits the current text color. Uses shadow-xs. no shadow on active
          // No hover state
          " border [border-color:var(--button-outline)] shadow-xs active:shadow-none ",
        secondary:
          // @replit border, no hover, no shadow, secondary border.
          "border bg-secondary text-secondary-foreground border border-secondary-border ",
        // @replit no hover, transparent border
        ghost: "border border-transparent",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        // @replit changed sizes
        default: "min-h-9 px-4 py-2",
        sm: "min-h-8 rounded-md px-3 text-xs",
        lg: "min-h-10 rounded-md px-8",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, onClick, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"

    const handleClick = React.useCallback(
      (e: React.MouseEvent<HTMLButtonElement>) => {
        const el = e.currentTarget
        if (el && !el.disabled) {
          // Dramatic scale bounce
          try {
            const a1 = animate(el, {
              scale: [1, 0.80, 1.12, 0.96, 1],
              duration: 500,
              ease: "outElastic",
            })
            if (a1 && typeof (a1 as any).finished?.catch === "function") {
              (a1 as any).finished.catch(() => {})
            }
          } catch {}

          // Ripple burst from click point
          try {
            const ripple = document.createElement("span")
            const rect = el.getBoundingClientRect()
            const size = Math.max(rect.width, rect.height) * 2.8
            Object.assign(ripple.style, {
              position: "absolute",
              width: `${size}px`,
              height: `${size}px`,
              borderRadius: "50%",
              left: `${e.clientX - rect.left - size / 2}px`,
              top: `${e.clientY - rect.top - size / 2}px`,
              background: "rgba(255,255,255,0.45)",
              pointerEvents: "none",
              zIndex: "10",
            })
            el.appendChild(ripple)
            const a2 = animate(ripple, { scale: [0, 1.6], opacity: [0.6, 0], duration: 550, ease: "outQuart" })
            if (a2 && typeof (a2 as any).finished?.catch === "function") {
              (a2 as any).finished.catch(() => {})
            }
            setTimeout(() => ripple.remove(), 600)
          } catch {}
        }
        onClick?.(e)
      },
      [onClick]
    )

    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        onClick={asChild ? onClick : handleClick}
        data-no-global-anim
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
