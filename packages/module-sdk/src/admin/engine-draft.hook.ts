import type { EngineField } from '@kromatv/client/modules';
import { useState } from 'react';
import type { EngineChoice } from './engines.hook';

type Values = Record<string, string>;

const isFilled = (field: EngineField, values: Values): boolean =>
  !field.required || Boolean(values[field.key]?.trim());

export interface EngineDraft {
  engine: EngineChoice | undefined;
  pickEngine: (id: string) => void;
  name: string;
  setName: (name: string) => void;
  fields: EngineField[];
  values: Values;
  setField: (key: string, value: string) => void;
  complete: boolean;
}

/** What is typed into the add form. The name is shared, and the fields are kept
 *  by ENGINE: one typed for Transmission does not ride along in a qBittorrent
 *  submit, and switching back does not lose it. */
export function useEngineDraft(engines: readonly EngineChoice[]): EngineDraft {
  const [picked, setPicked] = useState<string>();
  const [name, setName] = useState('');
  const [drafts, setDrafts] = useState<Record<string, Values>>({});
  const engine = engines.find(({ id }) => id === picked) ?? engines[0];
  const { id = '', fields = [] }: Partial<EngineChoice> = engine ?? {};
  const values = drafts[id] ?? {};
  const setField = (key: string, value: string) =>
    setDrafts((all) => ({ ...all, [id]: { ...all[id], [key]: value } }));
  const complete =
    engine !== undefined && name.trim() !== '' && fields.every((field) => isFilled(field, values));
  return { engine, pickEngine: setPicked, name, setName, fields, values, setField, complete };
}
