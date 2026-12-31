import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  meta?: string;
}

interface SelectMenuProps {
  ariaLabel: string;
  value: string;
  options: SelectOption[];
  icon: ReactNode;
  active?: boolean;
  onChange: (value: string) => void;
  className?: string;
  align?: 'left' | 'right';
}

export function SelectMenu({
  ariaLabel,
  value,
  options,
  icon,
  active = false,
  onChange,
  className = '',
  align = 'right',
}: SelectMenuProps) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<{
    maxHeight: number;
    openUp: boolean;
  }>({ maxHeight: 288, openUp: false });
  const rootRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;

    const updatePlacement = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
      const available = openUp ? spaceAbove : spaceBelow;
      setMenuStyle({
        openUp,
        maxHeight: Math.max(120, Math.min(288, Math.floor(available))),
      });
    };

    updatePlacement();

    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };

    window.addEventListener('resize', updatePlacement);
    window.addEventListener('scroll', updatePlacement, true);
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('resize', updatePlacement);
      window.removeEventListener('scroll', updatePlacement, true);
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative min-w-0 ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex h-[38px] w-full items-center justify-between gap-2 rounded-lg border bg-white px-2.5 text-xs font-medium transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none sm:text-[13px] ${
          active
            ? 'border-blue-300 text-blue-900'
            : 'border-slate-200 text-slate-700 hover:border-slate-300'
        }`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="shrink-0 text-slate-400" aria-hidden="true">
            {icon}
          </span>
          <span className="truncate">{selected?.label}</span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
            open ? 'rotate-180 text-blue-600' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={ariaLabel}
          style={{ maxHeight: `${menuStyle.maxHeight}px` }}
          className={`absolute z-30 min-w-[210px] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg ring-1 ring-slate-900/5 ${
            menuStyle.openUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          } ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <li key={opt.value || '__all__'} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-xs transition sm:text-[13px] ${
                    isSelected
                      ? 'bg-blue-50 font-semibold text-blue-900'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Check
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isSelected ? 'text-blue-700 opacity-100' : 'opacity-0'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{opt.label}</span>
                  </span>
                  {opt.meta && (
                    <span
                      className={`shrink-0 text-[11px] tabular-nums ${
                        isSelected ? 'text-blue-700' : 'text-slate-400'
                      }`}
                    >
                      {opt.meta}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
