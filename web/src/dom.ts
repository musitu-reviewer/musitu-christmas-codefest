// DOM helpers. Text is always set as text nodes, never parsed as HTML.
import { ApiError } from './client.ts';

type Child = Node | string | null | false | undefined;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, attrs: Record<string, unknown> = {}, ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v !== null && v !== undefined) el.setAttribute(k, String(v));
  }
  el.append(...children.filter((c): c is Node | string => Boolean(c) || c === ''));
  return el;
}

let ids = 0;
export function field(label: string, control: HTMLElement, hint?: string): DocumentFragment {
  const id = control.id || `f${++ids}`;
  control.id = id;
  const out = document.createDocumentFragment();
  if (hint) control.setAttribute('aria-describedby', `${id}-hint`);
  out.append(h('label', { for: id }, label));
  if (hint) out.append(h('span', { class: 'hint', id: `${id}-hint` }, hint));
  out.append(control);
  return out;
}

export const options = (items: [string, string][], selected: string): HTMLOptionElement[] =>
  items.map(([value, label]) => h('option', { value, selected: value === selected }, label));

export function say(message: string, isError = false): void {
  const el = document.getElementById('status')!;
  el.className = isError ? 'error' : '';
  el.textContent = message;
}

/** Runs an action with the button disabled and reports the outcome. */
export async function act(button: HTMLButtonElement | null, work: () => Promise<string | void>): Promise<void> {
  if (button) button.disabled = true;
  try {
    const done = await work();
    if (done) say(done);
  } catch (e) {
    say(e instanceof ApiError ? e.message : 'Something went wrong. Check your connection and try again.', true);
  } finally {
    if (button) button.disabled = false;
  }
}

export const button = (label: string, run: () => Promise<string | void>, quiet = false): HTMLButtonElement => {
  const b = h('button', { type: 'button', class: quiet ? 'quiet' : '' }, label);
  b.addEventListener('click', () => void act(b, run));
  return b;
};

export function form(submitLabel: string, run: (data: FormData, submitter: HTMLButtonElement) => Promise<string | void>, ...children: Child[]): HTMLFormElement {
  const submit = h('button', { type: 'submit' }, submitLabel);
  const f = h('form', {}, ...children, h('div', { class: 'row' }, submit));
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const by = ((e as SubmitEvent).submitter as HTMLButtonElement | null) ?? submit;
    void act(by, () => run(new FormData(f), by));
  });
  return f;
}
