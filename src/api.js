import { navigateTo } from './navigation';

const API_URL = import.meta.env.VITE_API_URL;

const DASH_URL = import.meta.env.VITE_DASH_URL;

const LOGIN_URL = import.meta.env.VITE_LOGIN_URL;

const PDV_URL = import.meta.env.VITE_PDV_URL;

const TOKENS_KEY = 'admin_tokens';

export const GENERIC_ERROR = 'Algo deu errado. Tente novamente.';

// O login envia os tokens no fragmento (#) da URL: guardamos e limpamos a barra de endereço
export function captureTokensFromUrl() {
    const params = new URLSearchParams(window.location.hash.slice(1));

    const access = params.get('access');

    const refresh = params.get('refresh');

    if (access && refresh) {
        localStorage.setItem(TOKENS_KEY, JSON.stringify({ access, refresh }));

        window.history.replaceState(
            null,
            '',
            window.location.pathname + window.location.search
        );
    }
}

// Volta da página de cadastro da Stripe: ?pix=retorno|renovar&recebedor=ID. Lê uma vez e limpa a barra de endereço.
export function capturePixReturnFromUrl() {
    const params = new URLSearchParams(window.location.search);

    const mode = params.get('pix');

    const recebedorId = Number(params.get('recebedor'));

    if (!params.has('pix')) return null;

    window.history.replaceState(null, '', window.location.pathname + window.location.hash);

    if (!['retorno', 'renovar'].includes(mode) || !Number.isInteger(recebedorId) || recebedorId <= 0) return null;

    return { mode, recebedorId };
}

export function getTokens() {
    try {
        return JSON.parse(localStorage.getItem(TOKENS_KEY));
    } catch {
        return null;
    }
}

export function logout() {
    localStorage.removeItem(TOKENS_KEY);

    navigateTo(LOGIN_URL);
}

function saveTokens(data) {
    localStorage.setItem(
        TOKENS_KEY,
        JSON.stringify({
            access: data.accessToken,
            refresh: data.refreshToken,
        })
    );
}

// Volta para o PDV com a sessão atual, no fragmento (#) como faz o login
export function goToPdv() {
    const tokens = getTokens();

    if (!tokens?.access || !tokens?.refresh) {
        logout();
        return;
    }

    const params = new URLSearchParams({
        access: tokens.access,
        refresh: tokens.refresh,
    });

    navigateTo(`${PDV_URL}#${params}`);
}

export class ApiError extends Error {
    constructor(message, status, action = null) {
        super(message);

        this.status = status;

        // Ex.: FAZER_UPGRADE, ASSINAR_PLANO (ADR-0012 da API)
        this.action = action;
    }
}

let refreshInProgress = null;

// Várias chamadas podem receber 401 ao mesmo tempo: todas aguardam o mesmo refresh
export function refreshTokens() {
    const tokens = getTokens();

    if (!tokens?.refresh) return Promise.resolve(false);

    refreshInProgress ??= fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: tokens.refresh }),
    })
        .then(async (res) => {
            if (!res.ok) return false;

            saveTokens(await res.json());

            return true;
        })
        .catch(() => false)
        .finally(() => {
            refreshInProgress = null;
        });

    return refreshInProgress;
}

export function friendlyMessage(status, data) {
    if (status === 400 && data?.Fields) {
        const [first] = Object.values(data.Fields);

        return first ?? 'Verifique os dados informados.';
    }

    if (status === 403) {
        return 'Você não tem permissão para acessar esta área.';
    }

    // Falha ao falar com a Stripe: a API já manda a orientação
    if (status === 502 && data?.Message) {
        return data.Message;
    }

    if (status === 503) {
        return 'O serviço está indisponível no momento. Tente novamente em instantes.';
    }

    // Recurso não encontrado, limite do plano e assinatura já vêm com mensagem pronta em português
    if ([402, 404, 409, 422].includes(status) && data?.Message) {
        return data.Message;
    }

    return GENERIC_ERROR;
}

async function request(baseUrl, path, { method = 'GET', body } = {}, canRefresh = true) {
    const tokens = getTokens();

    let res;

    try {
        res = await fetch(`${baseUrl}${path}`, {
            method,
            headers: {
                ...(body ? { 'Content-Type': 'application/json' } : {}),
                ...(tokens?.access
                    ? { Authorization: `Bearer ${tokens.access}` }
                    : {}),
            },
            body: body ? JSON.stringify(body) : undefined,
        });
    } catch {
        throw new ApiError(
            'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
            0
        );
    }

    if (res.status === 401) {
        if (canRefresh && (await refreshTokens())) {
            return request(baseUrl, path, { method, body }, false);
        }

        logout();

        throw new ApiError('Sua sessão expirou. Faça login novamente.', 401);
    }

    if (res.status === 204) return null;

    const data = await res.json().catch(() => null);

    if (res.ok) return data;

    throw new ApiError(friendlyMessage(res.status, data), res.status, data?.Acao ?? null);
}

// API principal (SistemaDeEstoque): sessão, lojas, plano
export function api(path, options) {
    return request(API_URL, path, options);
}

// Serviço de dashboards (ms-dash-pdv): indicadores de vendas
export function dash(path, params = {}) {
    const query = new URLSearchParams(
        Object.entries(params).filter(([, value]) => value != null && value !== '')
    ).toString();

    return request(DASH_URL, query ? `${path}?${query}` : path);
}

// Caixas, usuários e estoque valem para a loja do token: o administrador troca de loja pedindo tokens novos
export async function switchStore(lojaId) {
    saveTokens(await api('/auth/loja-ativa', { method: 'POST', body: { lojaId } }));
}

export async function fetchSession() {
    const me = await api('/auth/me');

    // Só ADMIN e GERENTE acessam o painel; o plano diz o que os dashboards liberam
    if (!['ADMIN', 'GERENTE'].includes(me.role)) {
        return { me, plan: null, stores: [] };
    }

    const plan = await api('/conta/plano');

    // O ADMIN escolhe entre as lojas da conta; o GERENTE vê só a dele
    const stores = me.role === 'ADMIN' ? await api('/lojas') : [];

    return { me, plan, stores };
}
