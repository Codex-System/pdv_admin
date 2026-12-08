import { useEffect, useState } from 'react';

import { dash } from './api';

// Busca um relatório do serviço de dashboards. Enquanto a resposta for de outros filtros, está carregando.
export function useDash(path, params) {
    const key = JSON.stringify([path, params]);

    const [state, setState] = useState({ key: null, data: null, error: null });

    useEffect(() => {
        let active = true;

        const [requestPath, requestParams] = JSON.parse(key);

        dash(requestPath, requestParams)
            .then((data) => active && setState({ key, data, error: null }))
            .catch((error) => active && setState({ key, data: null, error }));

        return () => {
            active = false;
        };
    }, [key]);

    const loading = state.key !== key;

    return { loading, data: loading ? null : state.data, error: loading ? null : state.error };
}
