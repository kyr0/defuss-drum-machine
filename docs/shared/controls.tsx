import type { RenderInput } from 'defuss-morph';

export function MachineNav({ active, href808, href909 }: {
  active: '808' | '909'; href808: string; href909: string;
}) {
  return <nav class="dm-machine-nav" aria-label="Drum machines">
    <a href={href808} aria-current={active === '808' ? 'page' : undefined}>DM-808</a>
    <a href={href909} aria-current={active === '909' ? 'page' : undefined}>DM-909</a>
  </nav>;
}

export function StepButton({ index, active, onClick, id, className, label, children }: {
  index: number; active: boolean; onClick?: (event: MouseEvent) => void; id?: string;
  className?: string; label?: string; children?: RenderInput;
}) {
  return <button id={id} type="button" class={className} data-step={index}
    data-quarter={index >> 2} aria-pressed={String(active)} aria-label={label || `Step ${index + 1}`}
    onClick={onClick}>{children != null && (!Array.isArray(children) || children.length > 0) ? children : index + 1}</button>;
}
