/** Arquivos de `public/`. Com o jogo em `/conspiration/`, o caminho precisa do prefixo. */
export const asset = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;
