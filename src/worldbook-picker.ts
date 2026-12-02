import { readPreferences } from './preferences';
import type { Host } from './types';

type WorldbookSources = Record<string, string[]>;
let nextPickerId = 0;

function button(label: string, action: () => void, className = '') {
  const result = document.createElement('button');
  result.type = 'button';
  result.className = className;
  result.textContent = label;
  result.addEventListener('click', action);
  return result;
}

function connect(select: HTMLSelectElement, title: string, sources: () => WorldbookSources, inspect?: (name: string) => void) {
  const jq = (window as any).jQuery;
  const root = document.createElement('div');
  root.className = 'prw-world-picker';
  const summary = document.createElement('div');
  summary.className = 'prw-world-selected';
  const popup = document.createElement('div');
  popup.className = 'prw-world-popup';
  popup.hidden = true;
  const supportsPopover = typeof popup.showPopover === 'function';
  const dialog = select.closest('dialog');
  const inline = !!dialog && !supportsPopover;
  if (inline) popup.classList.add('prw-world-popup-inline');
  if (supportsPopover) popup.setAttribute('popover', 'manual');
  const viewport = window.visualViewport;
  const toolbar = document.createElement('div');
  toolbar.className = 'prw-world-toolbar';
  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = '搜索世界书';
  search.setAttribute('aria-label', search.placeholder);
  search.hidden = true;
  const searchButton = button('搜索', () => {
    search.hidden = false;
    searchButton.hidden = true;
    search.focus({ preventScroll: true });
  });
  const list = document.createElement('div');
  list.id = 'prw-world-options-' + (select.id || `binding-${++nextPickerId}`);
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', title);
  if (select.multiple) list.setAttribute('aria-multiselectable', 'true');
  list.className = 'prw-world-options';
  const toggle = button(title, () => popup.hidden ? open() : close());
  toggle.className = 'prw-world-toggle';
  toggle.setAttribute('aria-haspopup', 'listbox');
  toggle.setAttribute('aria-controls', list.id);
  toggle.setAttribute('aria-expanded', 'false');
  toolbar.append(searchButton, search, button('收起', () => close(true)));
  popup.append(toolbar, list);
  root.append(summary, toggle);
  (supportsPopover || inline ? root : document.body).append(popup);
  select.classList.add('prw-world-picker-native');
  const adjacent = select.nextElementSibling;
  (adjacent?.classList.contains('select2-container') ? adjacent : select).after(root);

  let positionFrame = 0;
  const resizeObserver = new ResizeObserver(schedulePosition);

  function position() {
    positionFrame = 0;
    const anchor = toggle.getBoundingClientRect();
    if (!anchor.width || !anchor.height) { close(); return; }

    const margin = 8;
    const gap = 4;
    const viewportWidth = viewport?.width ?? document.documentElement.clientWidth;
    const leftEdge = (viewport?.offsetLeft ?? 0) + margin;
    const rightEdge = leftEdge + viewportWidth - 2 * margin;
    const topEdge = (viewport?.offsetTop ?? 0) + margin;
    const bottomEdge = topEdge + (viewport?.height ?? window.innerHeight) - 2 * margin;
    const below = bottomEdge - anchor.bottom - gap;
    const above = anchor.top - gap - topEdge;
    const width = Math.min(Math.max(anchor.width, 320), rightEdge - leftEdge);
    const left = viewportWidth < 600 ? leftEdge : Math.max(leftEdge, Math.min(anchor.left, rightEdge - width));
    const useFullHeight = Math.max(above, below) < 180 || anchor.top >= bottomEdge || anchor.bottom <= topEdge;
    const openAbove = !useFullHeight && below < 420 && above > below;
    const height = useFullHeight ? bottomEdge - topEdge : openAbove ? above : below;
    const top = useFullHeight ? topEdge : openAbove ? anchor.top - gap : anchor.bottom + gap;

    Object.assign(popup.style, {
      left: `${left}px`, width: `${viewportWidth < 600 ? rightEdge - leftEdge : width}px`,
      top: `${top}px`, maxHeight: `${Math.min(height, 420)}px`,
    });
    popup.classList.toggle('prw-world-popup-above', openAbove);
  }
  function schedulePosition() {
    if (!popup.hidden && !positionFrame) positionFrame = requestAnimationFrame(position);
  }
  function onScroll(event: Event) {
    if (event.target !== list) schedulePosition();
  }
  function close(focus = false) {
    if (popup.hidden) return;
    if (supportsPopover && popup.matches(':popover-open')) popup.hidePopover();
    popup.hidden = true;
    search.hidden = true;
    searchButton.hidden = false;
    search.value = '';
    toggle.setAttribute('aria-expanded', 'false');
    cancelAnimationFrame(positionFrame);
    positionFrame = 0;
    resizeObserver.disconnect();
    window.removeEventListener('resize', schedulePosition);
    window.removeEventListener('scroll', onScroll, true);
    viewport?.removeEventListener('resize', schedulePosition);
    viewport?.removeEventListener('scroll', schedulePosition);
    if (focus) toggle.focus({ preventScroll: true });
  }
  function open() {
    if (!popup.hidden) return;
    document.dispatchEvent(new CustomEvent('prw:world-picker-open', { detail: root }));
    popup.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    render();
    list.scrollTop = 0;
    if (supportsPopover) popup.showPopover({ source: toggle });
    if (inline) return;
    position();
    if (popup.hidden) return;
    resizeObserver.observe(toggle);
    const drawer = dialog || root.closest('#WorldInfo');
    if (drawer) resizeObserver.observe(drawer);
    window.addEventListener('resize', schedulePosition);
    window.addEventListener('scroll', onScroll, true);
    viewport?.addEventListener('resize', schedulePosition);
    viewport?.addEventListener('scroll', schedulePosition);
  }
  function pick(option: HTMLOptionElement) {
    const selected = [...select.selectedOptions].map(value => value.value).filter(Boolean);
    const values = select.multiple
      ? (option.selected ? selected.filter(value => value !== option.value) : [...selected, option.value])
      : [option.value];
    for (const choice of select.options) choice.selected = values.includes(choice.value);
    // SillyTavern uses both native and jQuery change handlers for these selects.
    select.dispatchEvent(new Event('change', { bubbles: true }));
    if (!select.multiple) close(true);
  }
  function render(focusValue?: string) {
    const selected = [...select.selectedOptions].filter(option => option.value);
    summary.replaceChildren();
    if (select.multiple) {
      for (const option of selected.slice(0, 3)) {
        summary.append(button(option.text, () => inspect ? inspect(option.text) : open(), 'prw-world-chip'));
      }
      const label = inspect ? '选择世界书' : title;
      toggle.textContent = selected.length > 3 ? `${label} · ${inspect ? '已启用' : '已选'} ${selected.length} 本` : label;
    } else {
      toggle.textContent = selected[0]?.text || title;
    }
    toggle.title = toggle.textContent;
    toggle.setAttribute('aria-label', title);
    if (popup.hidden) return;
    const active = sources();
    const globals = new Set([...document.querySelectorAll<HTMLOptionElement>('#world_info option:checked')].map(option => option.text));
    const tags = (name: string) => [...(globals.has(name) ? ['全局'] : []),
      ...(Object.hasOwn(active, name) ? active[name].filter(tag => tag !== '全局') : [])];
    const query = search.value.trim().toLowerCase();
    const options = [...select.options].filter(option => !option.hidden && !option.disabled && (option.value
      ? option.text.toLowerCase().includes(query) : !query && !select.multiple));
    const bookTags = new Map(options.map(option => [option, tags(option.text)]));
    options.sort((a, b) => Number(!!bookTags.get(b)?.length) - Number(!!bookTags.get(a)?.length));
    const fragment = document.createDocumentFragment();
    let focusOption: HTMLButtonElement | undefined;
    for (const option of options) {
      const control = button(option.value ? option.text : '清除选择', () => {
        pick(option);
        if (select.multiple) render(option.value);
      }, 'prw-world-option');
      const label = document.createElement('span');
      label.textContent = control.textContent;
      const badge = document.createElement('small');
      badge.textContent = bookTags.get(option)?.join(' · ') ?? '';
      control.replaceChildren(label, badge);
      control.setAttribute('role', 'option');
      control.setAttribute('aria-selected', String(option.selected));
      if (option.value === focusValue) focusOption = control;
      fragment.append(control);
    }
    if (!options.length) fragment.append('没有匹配的世界书');
    const scroll = list.scrollTop;
    list.replaceChildren(fragment);
    list.scrollTop = scroll;
    focusOption?.focus({ preventScroll: true });
  }
  const update = () => render();
  const onDialogClose = () => close();
  dialog?.addEventListener('close', onDialogClose);
  const outside = (event: PointerEvent) => {
    const target = event.target as Node;
    if (!root.contains(target) && !popup.contains(target)) close();
  };
  const other = (event: Event) => { if ((event as CustomEvent).detail !== root) close(); };
  const onKey = (event: KeyboardEvent) => {
    if (popup.hidden) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); return; }
    if (event.key === 'Tab' && !event.shiftKey && event.target === toggle) {
      event.preventDefault();
      (search.hidden ? searchButton : search).focus({ preventScroll: true });
      return;
    }
    if (event.key === 'Tab' && event.shiftKey && (event.target === searchButton || event.target === search)) {
      event.preventDefault();
      toggle.focus({ preventScroll: true });
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const options = [...list.querySelectorAll('button')];
    if (!options.length) return;
    const index = options.indexOf(document.activeElement as HTMLButtonElement);
    const next = index < 0 ? (event.key === 'ArrowDown' ? 0 : options.length - 1)
      : Math.max(0, Math.min(options.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)));
    event.preventDefault();
    options[next].focus();
  };
  root.addEventListener('keydown', onKey);
  if (!root.contains(popup)) popup.addEventListener('keydown', onKey);
  search.addEventListener('input', () => { list.scrollTop = 0; render(); });
  document.addEventListener('pointerdown', outside, true);
  document.addEventListener('prw:world-picker-open', other);
  document.addEventListener('prw:world-picker-sources', update);
  if (jq) jq(select).on('change.prwWorldPicker', update);
  else select.addEventListener('change', update);
  const observer = new MutationObserver(update);
  observer.observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'selected', 'hidden'] });
  render();
  return () => {
    close();
    if (jq) jq(select).off('change.prwWorldPicker', update);
    else select.removeEventListener('change', update);
    observer.disconnect();
    dialog?.removeEventListener('close', onDialogClose);
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('prw:world-picker-open', other);
    document.removeEventListener('prw:world-picker-sources', update);
    select.classList.remove('prw-world-picker-native');
    popup.remove();
    root.remove();
  };
}

function watchWorldbookDialogs(sources: () => WorldbookSources) {
  const pickers = [
    { selector: 'select.character_world_info_selector', multiple: false, title: '选择主要世界书' },
    { selector: 'select.character_extra_world_info_selector', multiple: true, title: '选择附加世界书' },
    { selector: 'select.chat_world_info_selector', multiple: false, title: '选择聊天世界书' },
    { selector: 'select.persona_world_info_selector', multiple: false, title: '选择人设世界书' },
    { selector: 'select#move_entry_target_select', multiple: false, title: '选择目标世界书' },
  ];
  const dialogs = new Map<HTMLDialogElement, (() => void)[]>();
  function attach(dialog: HTMLDialogElement) {
    if (dialogs.has(dialog)) return;
    const cleanups = [];
    for (const { selector, multiple, title } of pickers) {
      const select = dialog.querySelector<HTMLSelectElement>(selector);
      if (select?.multiple === multiple) cleanups.push(connect(select, title, sources));
    }
    if (cleanups.length) dialogs.set(dialog, cleanups);
  }
  // SillyTavern mounts each populated worldbook dialog directly under body.
  const observer = new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.removedNodes) {
        if (!(node instanceof HTMLDialogElement)) continue;
        dialogs.get(node)?.forEach(cleanup => cleanup());
        dialogs.delete(node);
      }
      for (const node of record.addedNodes) {
        if (node instanceof HTMLDialogElement && node.isConnected) attach(node);
      }
    }
  });
  observer.observe(document.body, { childList: true });
  document.querySelectorAll<HTMLDialogElement>('body > dialog').forEach(attach);
  return () => {
    observer.disconnect();
    dialogs.forEach(cleanups => cleanups.forEach(cleanup => cleanup()));
    dialogs.clear();
  };
}

export function installWorldbookPicker(host: Host) {
  let stop: (() => void)[] = [];
  let active: WorldbookSources = Object.create(null);
  let generation = 0;
  function updateSources() {
    const token = ++generation;
    void host.activeWorldbooks?.().then(value => {
      if (token !== generation) return;
      active = value;
      document.dispatchEvent(new Event('prw:world-picker-sources'));
    }).catch(() => {});
  }
  function configure() {
    stop.forEach(cleanup => cleanup());
    stop = [];
    generation++;
    if (!readPreferences().worldbookPicker) return;
    const sources = () => active;
    stop.push(watchWorldbookDialogs(sources));
    const global = document.querySelector<HTMLSelectElement>('#world_info');
    const editor = document.querySelector<HTMLSelectElement>('#world_editor_select');
    updateSources();
    if (!global?.multiple || !editor || editor.multiple) return;
    const show = (name: string) => {
      const option = [...editor.options].find(option => option.value && option.text === name);
      if (!option || option.selected) return;
      editor.value = option.value;
      const jq = (window as any).jQuery;
      if (jq) jq(editor).trigger('change');
      else editor.dispatchEvent(new Event('change', { bubbles: true }));
    };
    stop.push(connect(global, '全局启用世界书', sources, show), connect(editor, '选择世界书查看条目', sources, show));
  }
  const context = window.SillyTavern?.getContext?.();
  const chatChanged = context?.eventTypes?.CHAT_CHANGED;
  const onOpen = () => { if (stop.length) updateSources(); };
  if (chatChanged) context.eventSource?.on?.(chatChanged, onOpen);
  document.addEventListener('prw:world-picker-open', onOpen);
  document.addEventListener('prw:worldbook-preference', configure);
  configure();
  return () => {
    generation++;
    stop.forEach(cleanup => cleanup());
    if (chatChanged) context.eventSource?.removeListener?.(chatChanged, onOpen);
    document.removeEventListener('prw:world-picker-open', onOpen);
    document.removeEventListener('prw:worldbook-preference', configure);
  };
}
