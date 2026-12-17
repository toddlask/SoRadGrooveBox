import { Slider as SliderPrimitive } from "@animate-ui/react/primitives/base-ui/slider"
import { cn } from "cn"

function sliderValues(
  value: number | readonly number[] | undefined,
  defaultValue: number | readonly number[] | undefined,
  min: number,
): readonly number[] {
  if (typeof value === "number") return [value]
  if (Array.isArray(value)) return value
  if (typeof defaultValue === "number") return [defaultValue]
  if (Array.isArray(defaultValue)) return defaultValue
  return [min]
}

function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ...props
}: SliderPrimitive.Root.Props) {
  const values = sliderValues(value, defaultValue, min)

  return (
    <SliderPrimitive.Root
      className={cn("data-horizontal:w-full data-vertical:h-full", className)}
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      thumbAlignment="edge"
      {...props}
    >
      <SliderPrimitive.Control className="relative flex w-full touch-none items-center select-none data-disabled:opacity-50 data-vertical:h-full data-vertical:min-h-40 data-vertical:w-auto data-vertical:flex-col">
        <SliderPrimitive.Track
          data-slot="slider-track"
          className="relative grow overflow-hidden rounded-full bg-muted select-none data-horizontal:h-1.5 data-horizontal:w-full data-vertical:h-full data-vertical:w-1.5"
        >
          <SliderPrimitive.Indicator
            data-slot="slider-range"
            className="bg-primary select-none data-horizontal:h-full data-vertical:w-full"
          />
        </SliderPrimitive.Track>
        {values.map((_, index) => (
          <SliderPrimitive.Thumb
            data-slot="slider-thumb"
            key={index}
            aria-label={values.length === 1 ? ariaLabel : undefined}
            aria-labelledby={values.length === 1 ? ariaLabelledBy : undefined}
            className="relative block size-4 shrink-0 rounded-full border border-zinc-300 bg-white shadow-[0_0_10px_rgba(255,255,255,0.35)] ring-ring/50 transition-[color,box-shadow] select-none after:absolute after:-inset-3 hover:ring-3 focus-visible:ring-3 focus-visible:outline-hidden active:ring-3 disabled:pointer-events-none disabled:opacity-50"
          />
        ))}
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  )
}

export { Slider }
