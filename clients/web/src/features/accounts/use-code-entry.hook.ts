import { useState } from 'react';
import { useAuth } from '#web/shared/lib/providers/auth';

export type CodeStatus = 'idle' | 'ok' | 'err';

export interface CodeEntryState {
  code: string;
  status: CodeStatus;
  busy: boolean;
  edit: (value: string) => void;
  submit: (value?: string) => Promise<void>;
  complete: (value: string) => void;
}

function useAuthorize() {
  const { client } = useAuth();
  const [status, setStatus] = useState<CodeStatus>('idle');
  const [busy, setBusy] = useState(false);

  const authorize = async (code: string) => {
    setBusy(true);
    setStatus('idle');
    try {
      await client.accounts.quickConnect.authorize(code);
      setStatus('ok');
    } catch {
      setStatus('err');
    } finally {
      setBusy(false);
    }
  };

  return { status, setStatus, busy, authorize };
}

export function useCodeEntry(initial: string): CodeEntryState {
  const [code, setCode] = useState(initial);
  const { status, setStatus, busy, authorize } = useAuthorize();

  const edit = (value: string) => {
    setCode(value);
    setStatus('idle');
  };

  const submit = async (value?: string) => {
    const typed = (value ?? code).trim();
    if (typed) {
      await authorize(typed);
    }
  };

  const complete = (value: string) => {
    if (value !== initial) {
      void submit(value);
    }
  };

  return { code, status, busy, edit, submit, complete };
}
