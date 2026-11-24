import { cn } from "@/lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="skeleton"
      className={cn("block animate-pulse motion-reduce:animate-none rounded-md bg-accent", className)}
      {...props}
    />
  )
}

export { Skeleton }
