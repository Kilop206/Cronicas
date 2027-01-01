export const PUBLIC_ORIGIN = 'https://cronicas-bsy.pages.dev';
export const HOME_DESCRIPTION = 'Prepare sessões de RPG de mesa, crie fichas digitais e consulte os registros da sua campanha.';

const pages: Record<string, string> = {
  '/login': 'Entrar', '/register': 'Criar conta', '/forgot-password': 'Recuperar acesso',
  '/reset-password': 'Redefinir senha', '/notifications': 'Notificações', '/help':'Central de ajuda', '/compendium':'Compêndios', '/dashboard': 'Visão geral', '/search': 'Pesquisa',
  '/characters': 'Minhas fichas', '/campaigns': 'Campanhas', '/campaigns/new': 'Nova campanha', '/worlds': 'Universos',
  '/systems': 'Sistemas', '/systems/new': 'Novo sistema', '/profile': 'Meu perfil', '/settings': 'Preferências', '/settings/privacidade': 'Privacidade da conta',
  '/privacy': 'Política de Privacidade', '/terms': 'Termos de Uso', '/cookies': 'Cookies e privacidade',
  '/error': 'Não foi possível abrir a página'
};
const sections: Record<string, string> = {
  characters: 'Personagens', npcs: 'NPCs', sessions: 'Sessões', documents: 'Documentos',
  settings:'Configurações', members:'Participantes', wiki: 'Mundo da campanha', encounters: 'Encontros', room: 'Transmissão',
  journal: 'Diário', timeline: 'Linha do tempo', quests: 'Missões', screen: 'Escudo do mestre'
};

// Only product labels belong in metadata: never include names, search terms or tokens.
export function pageMetadata(path: string) {
  if (path === '/') return { title: 'Crônicas — Campanhas, fichas e mundos para RPG de mesa', description: HOME_DESCRIPTION, known: true, public: true };
  let label = pages[path];
  const campaign = /^\/campaigns\/[^/]+(?:\/([^/]+))?$/.exec(path);
  if (campaign && !label) label = campaign[1] ? sections[campaign[1]] : 'Campanha';
  if (/^\/homebrews(?:\/[^/]+)?$/.test(path)) label = 'Homebrews';
  if (/^\/fichas-publicas\/[^/]+$/.test(path)) label = 'Ficha pública';
  if (/^\/characters\/[^/]+$/.test(path)) label = 'Ficha de personagem';
  if (/^\/worlds\/[^/]+$/.test(path)) label = 'Universo';
  if (!label && /^\/systems\/[^/]+$/.test(path)) label = 'Editar sistema';
  if (/^\/invites\/[^/]+$/.test(path)) label = 'Convite de campanha';
  if (/^\/obs\/[^/]+$/.test(path)) label = 'Portrait para OBS';
  if (/^\/obs-camera\/[^/]+\/[^/]+$/.test(path)) label = 'Câmera para OBS';
  return { title: `${label || 'Página não encontrada'} · Crônicas`, description: label ? `${label} no Crônicas, seu espaço para RPG de mesa.` : 'O endereço solicitado não foi encontrado no Crônicas.', known: !!label, public: false };
}
