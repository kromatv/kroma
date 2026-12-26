import { apiErrorText, type KromaClient } from '@kromatv/client';
import type { FlowResult, ProviderId, SignInAdmin } from '@kromatv/client/sso';
import { useAdminHost } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { useEffect, useRef, useState } from 'react';
import {
  emptyProvider,
  isDirty,
  type MethodForm,
  moved,
  type ProviderForm,
  type SignInForm,
  toForm,
  toSave,
  withProvider,
} from '#admin/shared/sign-in/sign-in-form';
import type { PresetCatalog } from '#admin/shared/sign-in/sign-in-presets';

/** What the page knows of the server's sign-in: the form as saved and as
 *  edited, the redirect URIs to register and the presets it can start from. */
export interface SignInState {
  saved: SignInForm;
  form: SignInForm;
  redirectUris: readonly string[];
  catalog: PresetCatalog;
}

/** Where the last save or test stands: nothing to say, in flight, done, or
 *  refused. */
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

/** A test sign-in's result, with the provider it was run at. */
export interface TestOutcome {
  provider: ProviderId;
  result: FlowResult;
}

type Change = (next: (was: SignInState) => SignInForm) => void;

function stateOf(config: SignInAdmin): SignInState {
  const saved = toForm(config);
  return { saved, form: saved, redirectUris: config.redirectUris, catalog: config.presets };
}

function useServerState({ client, load }: Readonly<{ client: KromaClient; load: boolean }>) {
  const [state, setState] = useState<SignInState | null>(null);
  useEffect(() => {
    let current = true;
    const read = load ? client.sso.config() : null;
    read?.then(
      (config) => current && setState(stateOf(config)),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [client, load]);
  const reload = () =>
    client.sso.config().then(
      (config) => setState(stateOf(config)),
      () => undefined,
    );
  return { state, setState, reload };
}

function useSaveStatus() {
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  return {
    status,
    error,
    settle: (next: SaveStatus) => {
      setStatus(next);
      setError(null);
    },
    fail: (message: string) => {
      setStatus('error');
      setError(message);
    },
  };
}

type SaveNotes = ReturnType<typeof useSaveStatus>;

function useMethodEdits(change: Change, opened: string | null) {
  const seq = useRef(0);
  const [openKey, setOpenKey] = useState(opened);
  const edit = (next: (methods: MethodForm[]) => MethodForm[]) =>
    change((was) => ({ methods: next(was.form.methods) }));
  const editOne = (key: string, next: (method: MethodForm) => MethodForm) =>
    edit((methods) => methods.map((method) => (method.key === key ? next(method) : method)));
  return {
    openKey,
    open: (key: string) => setOpenKey(key),
    close: () => setOpenKey(null),
    move: (index: number, by: -1 | 1) => edit((methods) => moved(methods, index, by)),
    remove: (key: string) => edit((methods) => methods.filter((other) => other.key !== key)),
    setEnabled: (key: string, enabled: boolean) => editOne(key, (one) => ({ ...one, enabled })),
    patch: (key: string, patch: Partial<ProviderForm>) =>
      edit((methods) =>
        methods.map((one) => (one.kind === 'oidc' && one.key === key ? { ...one, ...patch } : one)),
      ),
    addProvider: () => {
      const added = emptyProvider(`draft-${seq.current++}`);
      edit((methods) => withProvider(methods, added));
      setOpenKey(added.key);
    },
    follow: (before: SignInForm, after: SignInForm) => {
      const at = before.methods.findIndex((method) => method.key === openKey);
      setOpenKey(after.methods[at]?.key ?? null);
    },
  };
}

interface SaveOptions {
  client: KromaClient;
  setState: (state: SignInState) => void;
  notes: SaveNotes;
  follow: (before: SignInForm, after: SignInForm) => void;
}

function useSave({ client, setState, notes, follow }: Readonly<SaveOptions>) {
  const t = useT();
  return async (form: SignInForm) => {
    notes.settle('saving');
    try {
      await client.sso.save(toSave(form));
      const fresh = stateOf(await client.sso.config());
      setState(fresh);
      follow(form, fresh.form);
      notes.settle('saved');
    } catch (error) {
      notes.fail(apiErrorText(error, t('jobs.saveFailed')));
    }
  };
}

interface TestOptions {
  testSignIn: (provider: ProviderId) => Promise<FlowResult | null>;
  arrived: TestOutcome | null;
  reload: () => Promise<void>;
  notes: SaveNotes;
}

function useTestSignIn({ testSignIn, arrived, reload, notes }: TestOptions) {
  const t = useT();
  const [testing, setTesting] = useState<string | null>(null);
  const [outcome, setOutcome] = useState(arrived);
  const test = async ({ key, id }: ProviderForm) => {
    if (!id) {
      return;
    }
    setTesting(key);
    notes.settle('idle');
    try {
      const result = await testSignIn(id);
      if (result) {
        setOutcome({ provider: id, result });
        await reload();
      }
    } catch (error) {
      notes.fail(apiErrorText(error, t('admin.signInTestFailed')));
    } finally {
      setTesting(null);
    }
  };
  return { testing, outcome, test };
}

interface DraftOptions {
  load: boolean;
  testSignIn: TestOptions['testSignIn'];
  arrived: TestOutcome | null;
}

/** The sign-in methods as the page edits them, from the server's until
 *  saved: the edits, which provider is open, the save, and the test sign-in
 *  that `testSignIn` runs, whose result shows on its provider after the one
 *  the page `arrived` with. Nothing is asked of the server until `load`. */
export function useSignInDraft({ load, testSignIn, arrived }: Readonly<DraftOptions>) {
  const { client } = useAdminHost();
  const { state, setState, reload } = useServerState({ client, load });
  const notes = useSaveStatus();
  const change: Change = (next) => {
    setState((was) => was && { ...was, form: next(was) });
    notes.settle('idle');
  };
  const edits = useMethodEdits(change, arrived ? `provider-${arrived.provider}` : null);
  const save = useSave({ client, setState, notes, follow: edits.follow });
  const tests = useTestSignIn({ testSignIn, arrived, reload, notes });
  const unsaved = state !== null && isDirty(state.form, state.saved);
  const cancel = () => change((was) => was.saved);
  return {
    state,
    unsaved,
    status: notes.status,
    error: notes.error,
    save,
    cancel,
    ...edits,
    ...tests,
  };
}

/** The sign-in page's state, as `useSignInDraft` keeps it. */
export type SignInDraft = ReturnType<typeof useSignInDraft>;
