<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { applyReplacements, planReplacements, searchDocument } from './search-replace';
import type { WorkDocument } from './types';
import { useWorkbench } from './workbench';

const props = defineProps<{ doc: WorkDocument }>();
const emit = defineEmits<{ close: [] }>();
const state = useWorkbench();
const dialog = ref<HTMLDialogElement>();
const query = ref(''), replacement = ref(''), message = ref('');
const page = ref(0), pageSize = 50;
const all = ref(false), exceptions = ref(new Set<number>());
const results = computed(() => searchDocument(props.doc, query.value));
const pages = computed(() => Math.ceil(results.value.total / pageSize));
const count = computed(() => all.value ? results.value.total - exceptions.value.size : exceptions.value.size);
const selected = (index: number) => all.value !== exceptions.value.has(index);
const rows = computed(() => {
  const start = page.value * pageSize, end = start + pageSize;
  const visible = [];
  for (const field of results.value.fields) {
    if (field.first >= end) break;
    for (let i = Math.max(0, start - field.first); i < Math.min(field.offsets.length, end - field.first); i++) {
      const at = field.offsets[i], after = at + query.value.length;
      visible.push({ id: field.first + i, name: field.entry.name, label: field.label, unused: field.entry.unused,
        before: (at > 40 ? '…' : '') + field.text.slice(Math.max(0, at - 40), at),
        after: field.text.slice(after, after + 40) + (after + 40 < field.text.length ? '…' : '') });
    }
  }
  return visible;
});
function selectAll(value: boolean) {
  all.value = value;
  exceptions.value.clear();
}
function toggle(index: number) {
  if (exceptions.value.has(index)) exceptions.value.delete(index);
  else exceptions.value.add(index);
}
watch(results, () => {
  selectAll(false);
  page.value = 0;
});
watch([results, replacement, count], () => { message.value = ''; });
function apply() {
  if (!count.value || query.value === replacement.value || state.busy) return;
  const n = count.value;
  try {
    const patches = planReplacements(results.value.fields, query.value, replacement.value, selected);
    state.change(() => {
      applyReplacements(patches);
      props.doc.dirty = true;
    });
  } catch (error) {
    message.value = error instanceof Error ? error.message : String(error);
    return;
  }
  if (state.error) {
    message.value = state.error;
    return;
  }
  state.notice = `已替换 ${n} 处，等待保存`;
  emit('close');
}
onMounted(() => dialog.value?.showModal());
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <dialog ref="dialog" class="sr-dialog" aria-labelledby="prw-sr-title"
    @keydown.esc.stop.prevent="emit('close')" @cancel.prevent="emit('close')">
    <header><div><strong id="prw-sr-title">搜索与替换</strong><small>{{ doc.ref.label }}</small></div>
      <button aria-label="关闭搜索与替换" @click="emit('close')">✕</button></header>
    <div class="sr-inputs">
      <label>查找文本<textarea v-model="query" autofocus rows="2" placeholder="输入原文，区分大小写"></textarea></label>
      <label>替换为<textarea v-model="replacement" rows="2" placeholder="留空可删除命中文字"></textarea></label>
    </div>
    <div class="sr-controls">
      <label class="compact-check"><input type="checkbox" :checked="count > 0 && count === results.total"
        :indeterminate="count > 0 && count < results.total" :disabled="!results.total"
        @change="selectAll(($event.target as HTMLInputElement).checked)" />全选结果</label>
      <small role="status">已选 {{ count }} / {{ results.total }} 处</small>
    </div>
    <div :key="page" class="sr-results">
      <small v-if="!rows.length">{{ query ? '没有匹配的文字' : '输入查找文本后显示结果' }}</small>
      <label v-for="row in rows" :key="row.id" class="sr-row" :class="{ chosen: selected(row.id) }">
        <input type="checkbox" :checked="selected(row.id)" @change="toggle(row.id)" />
        <span><strong>{{ row.name }}</strong><small> · {{ row.label }}{{ row.unused ? ' · 未加入列表' : '' }}</small>
          <span class="sr-context">{{ row.before }}<mark>{{ query }}</mark>{{ row.after }}</span>
          <span class="sr-preview">→ {{ replacement || '（删除）' }}</span>
        </span>
      </label>
    </div>
    <p v-if="message" role="alert">{{ message }}</p>
    <footer><div v-if="pages > 1" class="sr-pages">
      <button :disabled="page === 0" @click="page--">上一页</button><small>{{ page + 1 }} / {{ pages }}</small>
      <button :disabled="page + 1 >= pages" @click="page++">下一页</button>
    </div>
      <button class="primary" :disabled="!count || query === replacement || state.busy" @click="apply">替换所选（{{ count }}）</button>
    </footer>
  </dialog>
</template>

<style>
#prw-panel .sr-dialog[open] { display:flex; flex-direction:column; gap:12px; width:min(660px,calc(100% - 16px)); max-height:calc(100dvh - 24px); box-sizing:border-box; margin:auto; padding:16px; border:1px solid var(--prw-border); border-radius:10px; background:var(--prw-surface); color:var(--prw-text); overflow:auto; }
#prw-panel .sr-dialog::backdrop { background:var(--prw-shade); }
#prw-panel .sr-dialog :is(header,footer), #prw-panel :is(.sr-controls,.sr-pages) { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; }
#prw-panel .sr-dialog header > div { flex:1; min-width:0; overflow-wrap:anywhere; }
#prw-panel .sr-dialog header small { display:block; }
#prw-panel .sr-dialog small { color:var(--prw-muted); }
#prw-panel .sr-inputs { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; }
#prw-panel .sr-inputs label { display:grid; gap:4px; min-width:0; }
#prw-panel .sr-inputs textarea { width:100%; min-height:36px; resize:vertical; }
#prw-panel .sr-results { overflow:auto; min-height:48px; max-height:48dvh; overscroll-behavior:contain; }
#prw-panel .sr-row { display:flex; gap:8px; align-items:baseline; padding:8px; border-bottom:1px solid var(--prw-border); cursor:pointer; overflow-wrap:anywhere; }
#prw-panel .sr-row.chosen { background:var(--prw-hover); }
#prw-panel :is(.sr-context,.sr-preview) { display:block; white-space:pre-wrap; }
#prw-panel .sr-context mark { background:var(--prw-text); color:var(--prw-bg); }
#prw-panel .sr-preview { color:var(--prw-accent); }
#prw-panel .sr-dialog footer > .primary { margin-inline-start:auto!important; }
@media(max-width:500px) { #prw-panel .sr-inputs { grid-template-columns:1fr; } }
</style>
