import { ApiError, api, capturePixReturnFromUrl, captureTokensFromUrl, dash, fetchSession, getTokens, goToPdv, switchStore } from './api';
import { navigateTo } from './navigation';

jest.mock('./navigation', () => ({ navigateTo: jest.fn() }));

function resposta(status, body) {
    return Promise.resolve({
        ok: status >= 200 && status < 300,
        status,
        json: () =>
            body === undefined ? Promise.reject(new Error('sem corpo')) : Promise.resolve(body),
    });
}

function salvarTokens(access = 'access-1', refresh = 'refresh-1') {
    localStorage.setItem('admin_tokens', JSON.stringify({ access, refresh }));
}

beforeEach(() => {
    global.fetch = jest.fn();
    navigateTo.mockClear();
    localStorage.clear();
});

describe('captureTokensFromUrl', () => {
    test('guarda os tokens do fragmento e limpa a barra de endereço', () => {
        window.history.replaceState(null, '', '/#access=a1&refresh=r1');

        captureTokensFromUrl();

        expect(getTokens()).toEqual({ access: 'a1', refresh: 'r1' });
        expect(window.location.hash).toBe('');
    });
});

describe('capturePixReturnFromUrl', () => {
    test('lê a volta da Stripe e limpa a barra de endereço', () => {
        window.history.replaceState(null, '', '/?pix=retorno&recebedor=7');

        expect(capturePixReturnFromUrl()).toEqual({ mode: 'retorno', recebedorId: 7 });
        expect(window.location.search).toBe('');
    });

    test('ignora parâmetros inválidos e endereço sem volta da Stripe', () => {
        window.history.replaceState(null, '', '/?pix=outro&recebedor=abc');
        expect(capturePixReturnFromUrl()).toBeNull();
        expect(window.location.search).toBe('');

        expect(capturePixReturnFromUrl()).toBeNull();
    });
});

describe('dash', () => {
    test('chama o serviço de dashboards com o token e só os filtros preenchidos', async () => {
        salvarTokens();
        fetch.mockReturnValueOnce(resposta(200, { faturamento: 10 }));

        await dash('/dashboards/resumo', { data: '2026-12-08', lojaId: null });

        expect(fetch).toHaveBeenCalledWith('http://dash.test/dashboards/resumo?data=2026-12-08', {
            method: 'GET',
            headers: { Authorization: 'Bearer access-1' },
            body: undefined,
        });
    });

    test('renova o token na API principal e repete a chamada ao serviço de dashboards', async () => {
        salvarTokens();
        fetch
            .mockReturnValueOnce(resposta(401, {}))
            .mockReturnValueOnce(resposta(200, { accessToken: 'access-2', refreshToken: 'refresh-2' }))
            .mockReturnValueOnce(resposta(200, []));

        await dash('/dashboards/vendas-por-hora');

        expect(fetch.mock.calls[1][0]).toBe('http://api.test/auth/refresh');
        expect(fetch.mock.calls[2][1].headers).toEqual({ Authorization: 'Bearer access-2' });
        expect(getTokens()).toEqual({ access: 'access-2', refresh: 'refresh-2' });
    });

    test('volta ao login quando a sessão não pode ser renovada', async () => {
        salvarTokens();
        fetch.mockReturnValueOnce(resposta(401, {})).mockReturnValueOnce(resposta(401, {}));

        await expect(dash('/dashboards/resumo')).rejects.toMatchObject({ status: 401 });
        expect(navigateTo).toHaveBeenCalledWith('http://login.test');
        expect(getTokens()).toBeNull();
    });

    test('traz a ação de upgrade quando o plano não libera o período', async () => {
        salvarTokens();
        fetch.mockReturnValueOnce(resposta(422, {
            Message: 'Seu plano mostra os últimos 30 dias. Faça upgrade para ver um histórico maior.',
            Acao: 'FAZER_UPGRADE',
        }));

        const erro = await dash('/dashboards/vendas-por-dia').catch((e) => e);

        expect(erro).toBeInstanceOf(ApiError);
        expect(erro.action).toBe('FAZER_UPGRADE');
        expect(erro.message).toBe('Seu plano mostra os últimos 30 dias. Faça upgrade para ver um histórico maior.');
    });

    test.each([
        [500, { Message: 'NullPointerException em X' }, 'Algo deu errado. Tente novamente.'],
        [503, { Message: 'detalhe interno' }, 'O serviço está indisponível no momento. Tente novamente em instantes.'],
        [403, { Message: 'detalhe' }, 'Você não tem permissão para acessar esta área.'],
    ])('mostra mensagem amigável no status %s, sem detalhes técnicos', async (status, body, mensagem) => {
        salvarTokens();
        fetch.mockReturnValueOnce(resposta(status, body));

        await expect(dash('/dashboards/resumo')).rejects.toThrow(mensagem);
    });

    test('avisa quando não consegue falar com o servidor', async () => {
        fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));

        await expect(api('/auth/me')).rejects.toMatchObject({ status: 0 });
    });
});

describe('navegação entre painel e PDV', () => {
    test('abre o PDV com os tokens no fragmento', () => {
        salvarTokens();

        goToPdv();

        expect(navigateTo).toHaveBeenCalledWith('http://pdv.test#access=access-1&refresh=refresh-1');
    });

    test('sem sessão, volta para o login em vez de abrir o PDV', () => {
        goToPdv();

        expect(navigateTo).toHaveBeenCalledWith('http://login.test');
    });
});

describe('switchStore', () => {
    test('pede tokens da outra loja e passa a usá-los', async () => {
        salvarTokens();
        fetch.mockReturnValueOnce(resposta(200, { accessToken: 'access-loja2', refreshToken: 'refresh-loja2' }));

        await switchStore(2);

        expect(fetch).toHaveBeenCalledWith('http://api.test/auth/loja-ativa', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer access-1' },
            body: JSON.stringify({ lojaId: 2 }),
        });
        expect(getTokens()).toEqual({ access: 'access-loja2', refresh: 'refresh-loja2' });
    });
});

describe('fetchSession', () => {
    test('administrador carrega o plano e as lojas da conta', async () => {
        salvarTokens();
        fetch
            .mockReturnValueOnce(resposta(200, { role: 'ADMIN' }))
            .mockReturnValueOnce(resposta(200, { plano: 'REDE' }))
            .mockReturnValueOnce(resposta(200, [{ id: 1, nome: 'Centro' }]));

        const sessao = await fetchSession();

        expect(fetch.mock.calls.map(([url]) => url)).toEqual([
            'http://api.test/auth/me', 'http://api.test/conta/plano', 'http://api.test/lojas',
        ]);
        expect(sessao.stores).toEqual([{ id: 1, nome: 'Centro' }]);
    });

    test('gerente carrega o plano, mas não a lista de lojas', async () => {
        salvarTokens();
        fetch
            .mockReturnValueOnce(resposta(200, { role: 'GERENTE' }))
            .mockReturnValueOnce(resposta(200, { plano: 'BASICO' }));

        const sessao = await fetchSession();

        expect(fetch).toHaveBeenCalledTimes(2);
        expect(sessao.stores).toEqual([]);
    });

    test('operador não carrega nada além do próprio usuário', async () => {
        salvarTokens();
        fetch.mockReturnValueOnce(resposta(200, { role: 'OPERADOR' }));

        const sessao = await fetchSession();

        expect(fetch).toHaveBeenCalledTimes(1);
        expect(sessao.plan).toBeNull();
    });
});
