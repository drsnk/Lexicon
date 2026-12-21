import React, { useMemo, useState } from 'react';
import { Calculator, Check, Copy, X } from 'lucide-react';
import type { PluginComponentProps } from '../types';

type Category = 'length' | 'mass' | 'pressure' | 'energy' | 'temp';

const UNITS: Record<Exclude<Category, 'temp'>, Record<string, number>> = {
  length: { m: 1, cm: 0.01, mm: 0.001, km: 1000, in: 0.0254, ft: 0.3048, mi: 1609.344, 'μm': 1e-6, nm: 1e-9 },
  mass: { kg: 1, g: 0.001, mg: 1e-6, lb: 0.45359237, oz: 0.028349523 },
  pressure: { Pa: 1, kPa: 1000, bar: 1e5, atm: 101325, mmHg: 133.322368, psi: 6894.757 },
  energy: { J: 1, kJ: 1000, cal: 4.184, kcal: 4184, eV: 1.602176634e-19, kWh: 3.6e6 },
};

const CONSTANTS: Array<{ sym: string; name: string; val: string }> = [
  { sym: 'c', name: 'Speed of light', val: '2.99792458×10⁸ m/s' },
  { sym: 'h', name: 'Planck constant', val: '6.62607015×10⁻³⁴ J·s' },
  { sym: 'kB', name: 'Boltzmann', val: '1.380649×10⁻²³ J/K' },
  { sym: 'NA', name: 'Avogadro', val: '6.02214076×10²³ mol⁻¹' },
  { sym: 'R', name: 'Gas constant', val: '8.3144626 J/(mol·K)' },
  { sym: 'G', name: 'Gravitation', val: '6.67430×10⁻¹¹ m³/(kg·s²)' },
  { sym: 'e', name: 'Elem. charge', val: '1.602176634×10⁻¹⁹ C' },
];

function convertTemp(value: number, from: string, to: string): number {
  let c = value;
  if (from === 'F') c = (value - 32) * (5 / 9);
  else if (from === 'K') c = value - 273.15;
  if (to === 'F') return c * (9 / 5) + 32;
  if (to === 'K') return c + 273.15;
  return c;
}

const UnitConverterPlugin: React.FC<PluginComponentProps> = ({ onClose }) => {
  const [tab, setTab] = useState<'convert' | 'const'>('convert');
  const [cat, setCat] = useState<Category>('length');
  const [inputVal, setInputVal] = useState('1');
  const [fromUnit, setFromUnit] = useState('m');
  const [toUnit, setToUnit] = useState('ft');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const unitList = cat === 'temp' ? ['C', 'F', 'K'] : Object.keys(UNITS[cat]);

  const resultStr = useMemo(() => {
    const n = parseFloat(inputVal);
    if (!Number.isFinite(n)) return '—';
    const out =
      cat === 'temp'
        ? convertTemp(n, fromUnit, toUnit)
        : (n * (UNITS[cat][fromUnit] ?? 1)) / (UNITS[cat][toUnit] ?? 1);
    if (out === 0) return '0';
    if (Math.abs(out) >= 1e6 || Math.abs(out) < 1e-4) return out.toExponential(4);
    return Number(out.toPrecision(6)).toString();
  }, [inputVal, cat, fromUnit, toUnit]);

  const copyText = (id: string, val: string) => {
    navigator.clipboard?.writeText(val).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1200);
    }, () => {});
  };

  return (
    <div className="flex flex-col">
      <div className="px-3 py-2 border-b border-metro-border bg-metro-bg flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-metro-ink">
          <Calculator className="w-3.5 h-3.5 text-metro-accent shrink-0" />
          <span>Units & Constants</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close unit converter"
          className="h-6 w-6 flex items-center justify-center rounded-[2px] text-metro-muted hover:text-metro-ink hover:bg-metro-surface-alt cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="h-8 grid grid-cols-2 border-b border-metro-border bg-metro-surface-alt text-[11px] font-semibold">
        <button
          type="button"
          onClick={() => setTab('convert')}
          className={`cursor-pointer border-r border-metro-border ${
            tab === 'convert' ? 'bg-metro-bg text-metro-accent' : 'text-metro-muted hover:text-metro-ink'
          }`}
        >
          Convert
        </button>
        <button
          type="button"
          onClick={() => setTab('const')}
          className={`cursor-pointer ${
            tab === 'const' ? 'bg-metro-bg text-metro-accent' : 'text-metro-muted hover:text-metro-ink'
          }`}
        >
          Constants
        </button>
      </div>

      {tab === 'convert' ? (
        <div className="p-3 space-y-2.5 bg-metro-surface">
          <div className="flex flex-wrap gap-1">
            {(['length', 'mass', 'pressure', 'energy', 'temp'] as Category[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setCat(c);
                  const list = c === 'temp' ? ['C', 'F', 'K'] : Object.keys(UNITS[c]);
                  setFromUnit(list[0]);
                  setToUnit(list[1] ?? list[0]);
                }}
                className={`h-6 px-2 border text-[10px] font-mono uppercase rounded-[2px] cursor-pointer ${
                  cat === c
                    ? 'border-metro-accent bg-metro-accent text-metro-accent-ink'
                    : 'border-metro-border bg-metro-bg text-metro-muted hover:text-metro-ink'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-[1fr_76px] gap-1.5">
            <input
              type="number"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              className="h-8 px-2 text-xs font-mono bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink"
            />
            <select
              value={fromUnit}
              onChange={(e) => setFromUnit(e.target.value)}
              className="h-8 px-1.5 text-xs font-mono bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink"
            >
              {unitList.map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-[1fr_76px_32px] gap-1.5 items-center">
            <div className="h-8 px-2 flex items-center text-xs font-mono font-semibold bg-metro-bg border border-metro-accent/50 rounded-[2px] text-metro-accent truncate">
              {resultStr}
            </div>
            <select
              value={toUnit}
              onChange={(e) => setToUnit(e.target.value)}
              className="h-8 px-1.5 text-xs font-mono bg-metro-bg border border-metro-border rounded-[2px] text-metro-ink"
            >
              {unitList.map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => copyText('res', `${resultStr} ${toUnit}`)}
              title="Copy result"
              className="h-8 w-8 border border-metro-border bg-metro-bg hover:border-metro-accent rounded-[2px] flex items-center justify-center cursor-pointer"
            >
              {copiedId === 'res' ? <Check className="w-3.5 h-3.5 text-metro-accent" /> : <Copy className="w-3.5 h-3.5 text-metro-muted" />}
            </button>
          </div>
        </div>
      ) : (
        <div className="divide-y divide-metro-border/70 bg-metro-bg max-h-64 overflow-y-auto">
          {CONSTANTS.map((c) => (
            <button
              key={c.sym}
              type="button"
              onClick={() => copyText(c.sym, `${c.sym} = ${c.val}`)}
              className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-metro-surface cursor-pointer"
            >
              <span className="min-w-0">
                <span className="font-mono font-bold text-xs text-metro-accent">{c.sym}</span>{' '}
                <span className="text-[11px] text-metro-muted">{c.name}</span>
              </span>
              <span className="flex items-center gap-1.5 text-[10.5px] font-mono text-metro-ink shrink-0">
                {c.val}
                {copiedId === c.sym && <Check className="w-3 h-3 text-metro-accent" />}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default UnitConverterPlugin;
