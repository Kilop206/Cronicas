import type { NarrativeKind } from '../../api';

export const narrativeHeading: Record<NarrativeKind, string> = {
  sessions: 'Sessões', documents: 'Documentos e pistas', wiki: 'Enciclopédia',
  journal: 'Diário', timeline: 'Linha do tempo', quests: 'Missões'
};
