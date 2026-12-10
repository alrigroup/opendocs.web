/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { useEffect, useRef } from 'react';
import { createApp, h, reactive } from 'vue';
import type { Block } from '../../types/arod';
import BlockStream from './BlockStream.vue';

interface BlockStreamHostProps {
  blocks: Block[];
}

/**
 * Bridge that mounts a Vue island inside the React shell.
 * Used for the documentation body so the reactive renderer stays isolated from app state.
 */
export function BlockStreamHost({ blocks }: BlockStreamHostProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef(reactive({ blocks }));

  useEffect(() => {
    stateRef.current.blocks = blocks;
  }, [blocks]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const state = stateRef.current;
    const app = createApp({ render: () => h(BlockStream, { blocks: state.blocks }) });
    app.mount(host);

    return () => {
      app.unmount();
      host.replaceChildren();
    };
  }, []);

  return <div ref={hostRef} />;
}
