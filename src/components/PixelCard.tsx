import { formatIN } from "@/lib/demo-feed";

export type Pixel = {
  number: number;
  city: string;
  state: string;
  name?: string;
  note?: string;
  lon?: number;
  lat?: number;
};

export function PixelCard({ pixel }: { pixel: Pixel }) {
  return (
    <div className="gradient-hot rounded-3xl p-[1.5px]">
      <div className="surface-night rounded-3xl px-6 py-7 text-center">
        {/* brand badge (flag emoji shows as "IN" on Windows) */}
        <div className="gradient-hot mx-auto grid size-12 place-items-center rounded-full">
          <span className="size-3 rounded-full bg-primary-foreground shadow-[0_0_12px_3px_rgba(255,255,255,0.6)]" />
        </div>
        <p className="mt-3 text-[0.68rem] font-semibold tracking-[0.3em] text-muted-foreground">
          MY DOT ON INDIA
        </p>
        <p className="font-display text-gradient-hot mt-1 text-3xl font-bold">
          #{formatIN(pixel.number)}
        </p>
        <p className="mt-3 text-base font-semibold">{pixel.city}</p>
        <p className="text-sm text-muted-foreground">{pixel.state}</p>
        <div className="my-5 h-px bg-border" />
        <p className="font-display text-lg">“I'm on India's map.”</p>
        <p className="mt-1 text-sm text-muted-foreground">A small dot. A bigger tomorrow.</p>
      </div>
    </div>
  );
}
