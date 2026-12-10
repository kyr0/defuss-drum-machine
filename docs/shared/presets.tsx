// Preset lists shared by both panels: factory presets grouped by style, and the player's own presets, which live in
// this browser's localStorage and head the list under "User presets". One module, so the 808 page's chooser behaves
// as the 909's does (same grouping, stepping and naming rules), and a chosen pattern brings its style's sound preset on
// both. VERIFIED: tests/docs/browser.py and tests/docs/dm808.py step through the groups, save a user preset and find it
// again after a reload.
import { df$, type DfQuery } from 'defuss-query';

export const USER = 'User presets';
type Select = DfQuery<HTMLElement>;

/** The saved presets under `key`. They come from storage, not from the code, so a malformed entry is skipped. */
export function loadUser<I, T>(key: string, make: (entry: I) => T): T[] {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? '[]') as I[]).flatMap((item) => {
      try { return [make(item)]; } catch { return []; }
    });
  } catch {
    return [];
  }
}
/** Stores the player's presets; returns why it could not (storage disabled or full), or undefined. */
export function storeUser(key: string, items: unknown[]): string | undefined {
  try {
    localStorage.setItem(key, JSON.stringify(items));
    return undefined;
  } catch (e) {
    return `Could not store the preset on this device: ${e instanceof Error ? e.message : String(e)}`;
  }
}
/** Fills a select with one optgroup per group, User presets first; each option's value is the item's index. */
export function grouped<T extends { group: string }>(select: Select, items: T[], label: (item: T, index: number) => string) {
  const groups = new Map<string, number[]>([[USER, []]]);
  items.forEach((item, index) => {
    if (!groups.has(item.group)) groups.set(item.group, []);
    groups.get(item.group)!.push(index);
  });
  select.morph([...groups].filter(([, indices]) => indices.length).map(([group, indices]) =>
    <optgroup label={group}>{indices.map(i => <option value={String(i)}>{label(items[i], i)}</option>)}</optgroup>));
}
/** The option `by` places away from the selected one, in list order, wrapping around. */
export function stepOption(select: Select, by: number) {
  const values = select.find('option').map(o => Number((o as HTMLOptionElement).value));
  return values[(values.indexOf(Number(select.val())) + by + values.length) % values.length];
}
/** Saving under the name of an existing user preset replaces it; names compare without case. */
export const sameName = (name: string) => (item: { name: string; user?: boolean }) =>
  !!item.user && item.name.toLowerCase() === name.toLowerCase();

type Preset = { group: string; name: string; user?: boolean };
/** The sound preset a factory pattern of `style` goes with: the chosen one when it has that style, else the style's
 * first factory preset, else the chosen one. */
export function styleKit(kits: Preset[], chosen: number, style: string) {
  if (kits[chosen]?.group === style) return chosen;
  const at = kits.findIndex(kit => !kit.user && kit.group === style);
  return at < 0 ? chosen : at;
}
/** The question before a pattern replaces changed knobs: defuss-shadcn's alert dialog, which Escape and backdrop clicks
 * do not close, so the player answers it. */
export function SoundConfirm() {
  return <dialog id="sound-confirm" class="alert-dialog" role="alertdialog" aria-modal="true"
    aria-labelledby="sound-confirm-title" aria-describedby="sound-confirm-text">
    <div class="alert-dialog-content">
      <div class="alert-dialog-header">
        <h2 class="alert-dialog-title" id="sound-confirm-title">Replace your sound?</h2>
        <p class="alert-dialog-description" id="sound-confirm-text"></p>
      </div>
      <div class="alert-dialog-footer">
        <button type="button" class="btn" data-variant="outline" data-alert-dialog-close id="sound-confirm-keep">Keep my sound</button>
        <button type="button" class="btn" data-variant="destructive" data-alert-dialog-close id="sound-confirm-replace">Use</button>
      </div>
    </div>
  </dialog>;
}
/** Asks in SoundConfirm whether `kit` replaces the changed `current`; true for Use. The dialog's script closes it on
 * either button. The answer is the button clicked, not the close event, which came a round trip later (probe): a
 * pattern chosen in between would have been asked again. A dialog closed any other way keeps the sound. */
function confirmSound(pattern: string, current: string, kit: string) {
  const dialog = df$<HTMLDialogElement>('#sound-confirm');
  df$('#sound-confirm-text').text(`“${pattern}” comes with the sound preset “${kit}”. Your knob changes to “${current}” `
    + 'are not saved and would be lost. If you keep your sound, the next patterns keep it as well, until you choose a sound preset.');
  df$('#sound-confirm-replace').text(`Use ${kit}`);
  const element = dialog.get(0)!;
  return new Promise<boolean>(resolve => {
    const settle = (replace: boolean) => {
      dialog.off('click', answer);
      element.removeEventListener('close', closed);
      resolve(replace);
    };
    const answer = (event: Event) => {
      const button = (event.target as Element).closest('button');
      if (button) settle(button.id === 'sound-confirm-replace');
    };
    const closed = () => { if (!element.open) settle(false); }; // a late close event of an earlier question finds it open
    dialog.on('click', answer);
    element.addEventListener('close', closed);
    element.showModal();
  });
}
/**
 * A chosen factory pattern brings its style's sound preset (styleKit). Knobs changed since the last sound preset are
 * the player's work, so then SoundConfirm asks first; "Keep my sound" holds the sound until the player chooses a sound
 * preset (`chose`), so stepping through patterns does not ask at every one. User patterns have no style and keep it.
 * Why ask and not just keep the changed sound: the request is that a pattern comes with its sound, and only the
 * player knows whether the changes matter. VERIFIED: tests/docs/browser.py and tests/docs/dm808.py choose patterns
 * of other styles with and without changed knobs and answer the dialog both ways.
 */
export function soundFollower(machine: { kits: Preset[]; chosen: () => number; edited: () => boolean; apply: (index: number) => void }) {
  let held = false;
  return {
    async follow(pattern: Preset) {
      const chosen = machine.chosen(), kit = styleKit(machine.kits, chosen, pattern.group);
      if (pattern.user || held || kit === chosen) return;
      if (machine.edited() && !(await confirmSound(pattern.name, machine.kits[chosen].name, machine.kits[kit].name))) held = true;
      else machine.apply(kit);
    },
    chose() { held = false; },
  };
}
