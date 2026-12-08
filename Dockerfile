# ---- Build ----
FROM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .

# Variáveis do Vite são embutidas no build e ficam visíveis no navegador: só URLs públicas, nunca segredos
ARG VITE_API_URL
ARG VITE_DASH_URL
ARG VITE_LOGIN_URL
ARG VITE_PDV_URL
RUN test -n "$VITE_API_URL" && test -n "$VITE_DASH_URL" && test -n "$VITE_LOGIN_URL" && test -n "$VITE_PDV_URL" \
    || (echo "Informe VITE_API_URL, VITE_DASH_URL, VITE_LOGIN_URL e VITE_PDV_URL como build args" && exit 1)
RUN npm run build

# A CSP só permite chamadas para as origens da API e do serviço de dashboards (esquema + host, sem caminho)
RUN API_ORIGIN=$(echo "$VITE_API_URL" | sed -E 's#^(https?://[^/]+).*#\1#') \
    && DASH_ORIGIN=$(echo "$VITE_DASH_URL" | sed -E 's#^(https?://[^/]+).*#\1#') \
    && sed -e "s#__API_ORIGIN__#$API_ORIGIN#" -e "s#__DASH_ORIGIN__#$DASH_ORIGIN#" \
        security-headers.conf > /tmp/security-headers.conf

# ---- Runtime ----
# Imagem do nginx que roda sem root, na porta 8080
FROM nginxinc/nginx-unprivileged:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /tmp/security-headers.conf /etc/nginx/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 8080
