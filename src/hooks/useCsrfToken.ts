import { useEffect, useState } from 'react';

type CsrfState = {
    token: string | null;
    error: string | null;
};

export function useCsrfToken(): CsrfState {
    const [state, setState] = useState<CsrfState>({ token: null, error: null });

    useEffect(() => {
        let active = true;

        async function fetchToken() {
            try {
                const response = await fetch('/api/csrf', { method: 'GET' });
                if (!response.ok) {
                    throw new Error('csrf_fetch_failed');
                }
                const data = await response.json();
                if (active) {
                    setState({ token: data.token ?? null, error: null });
                }
            } catch {
                if (active) {
                    setState({ token: null, error: 'csrf_fetch_failed' });
                }
            }
        }

        fetchToken();

        return () => {
            active = false;
        };
    }, []);

    return state;
}
