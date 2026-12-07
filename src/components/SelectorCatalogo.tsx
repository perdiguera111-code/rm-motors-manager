import { useMemo, useState } from "react";
import { Check, ChevronDown, Search, Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Props = {
  label: string;
  value: string;
  options: string[];
  placeholder: string;
  onChange: (value: string) => void;
  onSelect?: (value: string) => void;
  disabled?: boolean;
};

export function SelectorCatalogo({ label, value, options, placeholder, onChange, onSelect, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const term = (open ? query : value).trim().toLocaleLowerCase("es");
  const filtered = useMemo(
    () => options.filter((option) => option.toLocaleLowerCase("es").includes(term)).slice(0, 9),
    [options, term],
  );
  const exact = options.some((option) => option.toLocaleLowerCase("es") === term);

  function choose(option: string) {
    onChange(option);
    onSelect?.(option);
    setQuery("");
    setOpen(false);
  }

  return (
    <div className="relative min-w-0 space-y-2">
      <label className="text-sm font-bold">{label} <span className="text-red-600">*</span></label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-slate-500" />
        <Input
          value={open ? query : value}
          disabled={disabled}
          placeholder={placeholder}
          autoComplete="off"
          onFocus={() => { setQuery(value); setOpen(true); }}
          onChange={(event) => { setQuery(event.target.value); onChange(event.target.value); setOpen(true); }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
            if (event.key === "Enter" && query.trim()) {
              event.preventDefault();
              const match = filtered.find((item) => item.toLocaleLowerCase("es") === query.trim().toLocaleLowerCase("es"));
              choose(match ?? query.trim());
            }
          }}
          className="h-12 rounded-xl border-2 pl-11 pr-10 text-[15px] focus-visible:border-red-600 focus-visible:ring-red-600/20"
        />
        <ChevronDown className={cn("pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-500 transition-transform", open && "rotate-180")} />
      </div>
      {open && !disabled && (
        <div className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 text-slate-900 shadow-2xl">
          {filtered.map((option) => (
            <button
              key={option}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(option)}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors hover:bg-red-50 hover:text-red-700"
            >
              <span>{option}</span>
              {value.toLocaleLowerCase("es") === option.toLocaleLowerCase("es") && <Check className="size-4 text-red-600" />}
            </button>
          ))}
          {query.trim() && !exact && (
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(query.trim())}
              className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-slate-100 px-3 py-3 text-left text-sm font-semibold text-emerald-700 hover:bg-emerald-50"
            >
              <Sparkles className="size-4" />
              Usar “{query.trim()}” manualmente
            </button>
          )}
          {filtered.length === 0 && !query.trim() && <p className="px-3 py-4 text-sm text-slate-500">No hay opciones cargadas.</p>}
          <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => setOpen(false)} className="w-full rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-50">Cerrar lista</button>
        </div>
      )}
    </div>
  );
}
