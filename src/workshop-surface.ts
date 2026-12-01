const styles: string[] = [];

export function registerWorkshopStyle(css: string) {
  styles.push(css);
}

export function workshopMount(host: HTMLElement, id?: string) {
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = styles.join('\n');
  const mount = document.createElement('div');
  mount.className = 'prw-surface';
  if (id) mount.id = id;
  shadow.append(style, mount);
  return mount;
}

export function focusedElement(): HTMLElement | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active instanceof HTMLElement ? active : null;
}
