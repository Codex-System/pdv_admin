import { useEffect, useState } from 'react';

import { api } from '../api';
import { useTheme } from '../theme';

// Uso atual de um limite do plano (ex.: "2 de 3 usuários ativos no plano"). Recarrega quando "version" muda.
export function PlanUsage({ limitKey, usageKey, singular, plural, version }) {
    const { isDarkMode } = useTheme();

    const [plan, setPlan] = useState(null);

    useEffect(() => {
        let active = true;

        api('/conta/plano')
            .then((data) => active && setPlan(data))
            .catch(() => active && setPlan(null));

        return () => {
            active = false;
        };
    }, [version]);

    if (!plan) return null;

    const used = plan.uso?.[usageKey] ?? 0;

    const limit = plan.limites?.[limitKey];

    const full = limit != null && used >= limit;

    const label = (n) => (n === 1 ? singular : plural);

    return (
        <p
            className={`text-sm ${full ? 'text-blue-400' : ''}`}
            style={full ? undefined : { color: isDarkMode ? '#9ca3af' : '#64748b' }}
        >
            {limit == null
                ? `${used} ${label(used)} (sem limite no plano)`
                : `${used} de ${limit} ${label(limit)} no plano${full ? ' — limite atingido. Faça upgrade para ter mais.' : ''}`}
        </p>
    );
}
