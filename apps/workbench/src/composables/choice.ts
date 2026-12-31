/** A single tab stop per radio/tab group, including filtered lists. */
export function moveChoice(e: KeyboardEvent) {
  const dir = ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : ['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : 0;
  if (!dir && e.key !== 'Home' && e.key !== 'End') return;
  const group = e.currentTarget as HTMLElement;
  const choices = [...group.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
  const i = choices.indexOf(e.target as HTMLButtonElement);
  if (i < 0) return;
  e.preventDefault();
  const index = dir ? (i + dir + choices.length) % choices.length : e.key === 'Home' ? 0 : choices.length - 1;
  choices[index].focus();
  choices[index].click();
}
