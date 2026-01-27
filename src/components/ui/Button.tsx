import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { Loader2 } from "lucide-react"

import { cn } from "@/lib/utils"
import { createLogger } from "@/lib/utils/logger"

const logger = createLogger('ui-button')

const buttonVariants = cva(
    "inline-flex items-center justify-center whitespace-nowrap rounded-lg text-sm font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:scale-95",
    {
        variants: {
            variant: {
                default: "bg-primary text-primary-foreground hover:bg-primary/90",
                destructive:
                    "bg-destructive text-destructive-foreground hover:bg-destructive/90",
                outline:
                    "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
                secondary:
                    "bg-secondary text-secondary-foreground hover:bg-secondary/80",
                ghost: "hover:bg-accent hover:text-accent-foreground",
                link: "text-primary underline-offset-4 hover:underline",
                // Custom V4 Variants
                cosmic: "bg-gradient-to-tr from-violet-600 to-indigo-600 text-white hover:shadow-[0_0_25px_rgba(124,58,237,0.5)] border border-white/10 hover:brightness-110",
                manga: "bg-background text-foreground border-2 border-foreground hover:translate-x-[-3px] hover:translate-y-[-3px] hover:shadow-[3px_3px_0px_currentColor]",
                glass: "bg-white/10 backdrop-blur-md border border-white/20 hover:bg-white/20 text-foreground",
                primary: "bg-primary text-primary-foreground hover:bg-primary/90" // Backward compat alias
            },
            size: {
                default: "h-10 px-4 py-2",
                sm: "h-9 rounded-md px-3",
                lg: "h-11 rounded-md px-8 text-base",
                icon: "h-10 w-10",
                xl: "h-12 px-8 text-lg rounded-xl"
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
    isLoading?: boolean
    icon?: React.ElementType | React.ReactNode
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant, size, asChild = false, isLoading, icon: Icon, children, ...props }, ref) => {
        const childCount = React.Children.count(children);
        const safeAsChild = asChild && childCount === 1;
        const Comp = safeAsChild ? Slot : "button";

        const renderIcon = () => {
            if (!Icon) return null;
            // If it's a valid React Element (e.g. <User />), render it
            if (React.isValidElement(Icon)) return Icon;
            // If it's a component/function (e.g. User), render it as a component
            if (typeof Icon === 'function' || typeof Icon === 'object') {
                const IconComp = Icon as React.ElementType;
                return <IconComp className="h-4 w-4" />;
            }
            return null;
        };

        // Accessibility Check (Dev only)
        if (process.env.NODE_ENV === 'development') {
            if (size === 'icon' && !props['aria-label']) {
                logger.warn('Accessibility: icon button missing aria-label');
            }
        }

        if (process.env.NODE_ENV === 'development' && asChild && !safeAsChild) {
            logger.warn('Button asChild expects a single child element.');
        }

        return (
            <Comp
                className={cn(buttonVariants({ variant, size, className }))}
                ref={ref}
                disabled={isLoading || props.disabled}
                {...props}
            >
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {!isLoading && Icon && <span className="mr-2 flex items-center">{renderIcon()}</span>}
                {children}
            </Comp>
        )
    }
)
Button.displayName = "Button"

export { Button, buttonVariants }
