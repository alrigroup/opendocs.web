<!--
  Copyright (c) 2026 ALRIGROUP and its affiliates.
  Engineered and maintained by ALRI Development.

  Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
-->
<script setup lang="ts">
import { ref } from 'vue';
import type { Block } from '../../types/arod';
import { isSafeImage, safeHref } from '../../utils/sanitize';

defineProps<{ blocks: Block[] }>();

const copied = ref<number | null>(null);

async function copyCode(code: string, index: number): Promise<void> {
  try {
    await navigator.clipboard.writeText(code);
    copied.value = index;
    setTimeout(() => {
      if (copied.value === index) copied.value = null;
    }, 1600);
  } catch {
    copied.value = null;
  }
}

const calloutClasses: Record<string, string> = {
  note: 'border-sky-500/25 bg-sky-500/5',
  tip: 'border-emerald-500/25 bg-emerald-500/5',
  warning: 'border-amber-500/25 bg-amber-500/5',
  caution: 'border-rose-500/25 bg-rose-500/5',
};

const methodClasses: Record<string, string> = {
  GET: 'border-emerald-500/30 text-emerald-700 dark:text-emerald-400',
  POST: 'border-sky-500/30 text-sky-700 dark:text-sky-400',
  PUT: 'border-amber-500/30 text-amber-700 dark:text-amber-400',
  PATCH: 'border-violet-500/30 text-violet-700 dark:text-violet-400',
  DELETE: 'border-rose-500/30 text-rose-700 dark:text-rose-400',
};

function calloutClass(variant: string): string {
  return calloutClasses[variant] ?? calloutClasses.note;
}

function methodClass(method: string): string {
  return methodClasses[method] ?? 'border-line-strong text-body';
}

function lineRange(block: Extract<Block, { type: 'source_ref' }>): string {
  if (!block.line_start) return block.file;
  if (block.line_end && block.line_end !== block.line_start) {
    return `${block.file}:${block.line_start}-${block.line_end}`;
  }
  return `${block.file}:${block.line_start}`;
}
</script>

<template>
  <div class="doc-prose space-y-5">
    <template v-for="(block, index) in blocks" :key="index">
      <h3
        v-if="block.type === 'heading' && block.level <= 3"
        :id="`block-${index}`"
        class="scroll-mt-28 pt-2 text-xl font-semibold text-strong"
      >
        {{ block.text }}
      </h3>
      <h4
        v-else-if="block.type === 'heading'"
        :id="`block-${index}`"
        class="scroll-mt-28 pt-2 text-lg font-semibold text-strong"
      >
        {{ block.text }}
      </h4>

      <p v-else-if="block.type === 'paragraph'" class="text-[15px] text-muted">
        {{ block.text }}
      </p>

      <div
        v-else-if="block.type === 'callout'"
        :class="['rounded-xl border px-4 py-3 text-sm', calloutClass(block.variant)]"
      >
        <p v-if="block.title" class="mb-1 font-semibold text-strong">{{ block.title }}</p>
        <p class="whitespace-pre-line text-muted">{{ block.text }}</p>
      </div>

      <figure v-else-if="block.type === 'code'" class="overflow-hidden rounded-xl border border-line">
        <figcaption
          class="flex items-center gap-2 border-b border-line bg-surface px-3 py-2 font-mono text-[11px] text-faint"
        >
          <span>{{ block.filename ?? (block.language || 'code') }}</span>
          <span class="ml-auto rounded border border-line px-1.5 py-0.5 text-[10px] uppercase tracking-wide">
            {{ block.language || 'text' }}
          </span>
          <button
            type="button"
            class="rounded border border-line px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted transition-colors hover:text-strong print:hidden"
            @click="copyCode(block.code, index)"
          >
            {{ copied === index ? 'copied' : 'copy' }}
          </button>
        </figcaption>
        <pre class="overflow-x-auto bg-surface-strong px-3 py-3 text-[12.5px] leading-relaxed text-body"><code>{{ block.code }}</code></pre>
      </figure>

      <div v-else-if="block.type === 'table'" class="overflow-x-auto rounded-xl border border-line">
        <table class="w-full border-collapse text-left text-sm">
          <thead class="bg-surface">
            <tr>
              <th
                v-for="(header, cellIndex) in block.headers"
                :key="cellIndex"
                class="border-b border-line px-3 py-2 font-medium text-body"
              >
                {{ header }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, rowIndex) in block.rows" :key="rowIndex" class="border-b border-line last:border-0">
              <td v-for="(cell, cellIndex) in row" :key="cellIndex" class="px-3 py-2 text-muted">
                {{ cell }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <ul v-else-if="block.type === 'list' && !block.ordered" class="list-disc space-y-1.5 pl-5 text-[15px] text-muted">
        <li v-for="(item, itemIndex) in block.items" :key="itemIndex">{{ item }}</li>
      </ul>
      <ol v-else-if="block.type === 'list'" class="list-decimal space-y-1.5 pl-5 text-[15px] text-muted">
        <li v-for="(item, itemIndex) in block.items" :key="itemIndex">{{ item }}</li>
      </ol>

      <div v-else-if="block.type === 'api_endpoint'" class="rounded-xl border border-line px-3 py-2.5">
        <div class="flex flex-wrap items-center gap-2">
          <span :class="['rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold', methodClass(block.method)]">
            {{ block.method }}
          </span>
          <code class="font-mono text-[12.5px] text-strong">{{ block.path }}</code>
        </div>
        <p v-if="block.description" class="mt-1.5 text-sm text-faint">{{ block.description }}</p>
      </div>

      <p v-else-if="block.type === 'source_ref'" class="text-sm">
        <span class="text-faint">Source: </span>
        <a
          v-if="safeHref(block.github_url)"
          :href="safeHref(block.github_url) ?? undefined"
          target="_blank"
          rel="noreferrer noopener"
          class="font-mono text-[12.5px] text-sky-700 dark:text-sky-400 underline decoration-sky-400/30 underline-offset-2 hover:decoration-sky-400"
        >
          {{ lineRange(block) }}
        </a>
        <span v-else class="font-mono text-[12.5px] text-muted">{{ lineRange(block) }}</span>
      </p>

      <figure v-else-if="block.type === 'image' && isSafeImage(block.src)" class="space-y-2">
        <img
          :src="block.src"
          :alt="block.alt"
          loading="lazy"
          referrerpolicy="no-referrer"
          class="w-full rounded-xl border border-line"
        />
        <figcaption v-if="block.caption" class="text-center text-xs text-faint">
          {{ block.caption }}
        </figcaption>
      </figure>

      <hr v-else-if="block.type === 'divider'" class="border-line" />
    </template>
  </div>
</template>
