'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

// Saves the current item after a short pause. One save runs at a time, so a new item
// is created once even when the content changes quickly. `signature` is the serialized
// item; equal signatures are not saved again.
export function useAutosave({ enabled, signature, delay = 900, save, onSaved }) {
  const [status, setStatus] = useState('');
  const idRef = useRef('');
  const savedSignature = useRef('');
  const chain = useRef(Promise.resolve());
  const saveRef = useRef(save);
  const onSavedRef = useRef(onSaved);
  const signatureRef = useRef(signature);
  const enabledRef = useRef(enabled);
  const alive = useRef(true);
  saveRef.current = save;
  onSavedRef.current = onSaved;
  signatureRef.current = signature;
  enabledRef.current = enabled;

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    if (!enabled || !signature || signature === savedSignature.current) return undefined;
    const timer = setTimeout(() => {
      chain.current = chain.current.then(async () => {
        const current = signatureRef.current;
        if (!alive.current || !enabledRef.current || !current || current === savedSignature.current) return;
        setStatus('saving');
        try {
          const result = await saveRef.current({ id: idRef.current });
          if (result?.id) idRef.current = result.id;
          savedSignature.current = current;
          if (!alive.current) return;
          setStatus('saved');
          if (result?.id) onSavedRef.current?.(result.id);
        } catch {
          if (alive.current) setStatus('error');
        }
      });
    }, delay);
    return () => clearTimeout(timer);
  }, [enabled, signature, delay]);

  // Call after a load or a reset. An item loaded from the account is not saved again.
  const adopt = useCallback((id, storedSignature = '') => {
    idRef.current = id || '';
    savedSignature.current = storedSignature || '';
    setStatus('');
  }, []);

  return { status, id: idRef, adopt };
}
