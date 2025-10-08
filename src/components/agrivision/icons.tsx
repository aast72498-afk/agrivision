import { cn } from "@/lib/utils";

export const AgriVisionLogo = ({ className, ...props }: React.SVGProps<SVGSVGElement>) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={cn("w-6 h-6", className)}
    {...props}
  >
    <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
    <path d="M5.5 12.5c-1.5 0-2.5-1-2.5-2.5s1-2.5 2.5-2.5 2.5 1 2.5 2.5" />
    <path d="M18.5 12.5c1.5 0 2.5-1 2.5-2.5s-1-2.5-2.5-2.5-2.5 1-2.5 2.5" />
    <path d="M12 22V12" />
  </svg>
);

export const AgriBotIcon = ({ className, ...props }: React.SVGProps<SVGSVGElement>) => (
    <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={cn("w-6 h-6", className)}
        {...props}
    >
        <path d="M15 7h2a5 5 0 0 1 0 10h-2" />
        <path d="M9 7H7a5 5 0 0 0 0 10h2" />
        <path d="M8 17V7" />
        <path d="M16 17V7" />
        <path d="M9 12h6" />
        <path d="m3 11 1.5-1.5" />
        <path d="m21 11-1.5-1.5" />
        <path d="m12 5.5 1.5-1.5" />
        <path d="m12 5.5-1.5-1.5" />
    </svg>
  );
