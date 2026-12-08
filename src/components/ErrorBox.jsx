import { AlertCircle } from 'lucide-react';

// Erro de uma área do painel. O limite do plano aparece como convite para upgrade, não como falha.
export function ErrorBox({ error }) {
    // Limite do plano e conta em somente leitura são assunto do plano
    const upgrade = error.action === 'FAZER_UPGRADE' || error.action === 'ASSINAR_PLANO';

    return (
        <div
            className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${upgrade
                ? 'border-blue-600/50 bg-blue-600/10 text-blue-400'
                : 'border-red-600/50 bg-red-600/10 text-red-400'
                }`}
        >
            <AlertCircle className="w-4 h-4 shrink-0" />

            <span>{error.message}</span>
        </div>
    );
}
