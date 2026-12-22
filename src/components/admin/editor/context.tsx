'use client';
import { createContext, useContext } from 'react';
import type { EdCollection, EdPage, EdProduct } from '@/lib/theme/editor-data';

export type EditorData = {
  products: EdProduct[];
  collections: EdCollection[];
  pages: EdPage[];
  storeName: string;
  /** colors of the theme, offered as swatches in every color picker */
  swatches: { color: string; label: string }[];
  /** images already used by the store (quick re-use in the image picker) */
  library: string[];
};

const C = createContext<EditorData | null>(null);
export const EditorDataProvider = C.Provider;
export function useEditorData() {
  const v = useContext(C);
  if (!v) throw new Error('useEditorData outside the editor');
  return v;
}
