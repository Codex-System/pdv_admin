// Isolado em um módulo para que a navegação possa ser simulada nos testes
export function navigateTo(url) {
    window.location.assign(url);
}
