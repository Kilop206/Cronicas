import type { CthulhuOccupationDefinition, CthulhuOccupationSlot, SheetCellValue, SheetBlock, SheetLayout, SheetPage, SystemField } from './api';


export interface SheetTemplate {
  id: string;
  version: number;
  rulesetVersion: string | null;
  name: string;
  summary: string;
  sourceUrl: string;
  fields: SystemField[];
  layout: SheetLayout;
  cthulhuOccupations?: CthulhuOccupationDefinition;
}

export const FM_ATTRIBUTES = [['forca','Força'],['destreza','Destreza'],['constituicao','Constituição'],['inteligencia','Inteligência'],['sabedoria','Sabedoria'],['presenca','Presença']] as const;
export const FM_CLASSES = [
  {id:'lutador',label:'Lutador',hp:12,gain:6,die:10,energy:4,page:49},
  {id:'combate',label:'Especialista em Combate',hp:12,gain:6,die:10,energy:4,page:63},
  {id:'tecnica',label:'Especialista em Técnica',hp:10,gain:5,die:8,energy:6,page:78},
  {id:'controlador',label:'Controlador',hp:10,gain:5,die:8,energy:5,page:90},
  {id:'suporte',label:'Suporte',hp:10,gain:5,die:8,energy:5,page:102},
  {id:'restringido',label:'Restringido',hp:16,gain:7,die:12,energy:4,page:114}
];
export const FM_ORIGINS = [{id:'inato',label:'Inato',page:27},{id:'herdado',label:'Herdado',page:28},{id:'derivado',label:'Derivado',page:32},{id:'restringido',label:'Restringido',page:33},{id:'hibrido',label:'Feto Amaldiçoado Híbrido',page:34},{id:'sem_tecnica',label:'Sem Técnica',page:37},{id:'corpo_mutante',label:'Corpo Amaldiçoado Mutante',page:39}];
export const FM_SKILLS = [
  ['acrobacia','Acrobacia','destreza'],['atletismo','Atletismo','forca'],['direcao','Direção †','sabedoria'],['enganacao','Enganação','presenca'],
  ['feiticaria','Feitiçaria *','inteligencia'],['furtividade','Furtividade','destreza'],['historia','História','inteligencia'],['intimidacao','Intimidação','presenca'],
  ['intuicao','Intuição','sabedoria'],['investigacao','Investigação','inteligencia'],['medicina','Medicina *','sabedoria'],['ocultismo','Ocultismo','sabedoria'],
  ['oficio_1','Ofício I *','inteligencia'],['oficio_2','Ofício II *','inteligencia'],['percepcao','Percepção','sabedoria'],['performance','Performance','presenca'],
  ['persuasao','Persuasão','presenca'],['prestidigitacao','Prestidigitação *','destreza'],['sobrevivencia','Sobrevivência †','sabedoria'],['tecnologia','Tecnologia','inteligencia'],['teologia','Teologia †','inteligencia']
] as const;
export const FM_SAVES = [['astucia','Astúcia','inteligencia'],['fortitude','Fortitude','constituicao'],['integridade','Integridade','constituicao'],['reflexos','Reflexos','destreza'],['vontade','Vontade','sabedoria']] as const;
export const FM_APTITUDES = [['aura','Aura · AU'],['controle','Controle e Leitura · CL'],['barreira','Barreira · BAR'],['dominio','Domínio · DOM'],['reversa','Energia Reversa · ER']] as const;
export const FM_DAMAGE = ['cortante','perfurante','impacto','acido','congelante','chocante','queimante','sonico','alma','reversa','energetico','psiquico','radiante','necrotico','venenoso'];
export const FM_ABILITIES = [
  ['energia_reversa','Energia Reversa'],['cura_amplificada','Cura Amplificada'],['tracado_alma','Compreende o traçado da alma'],['tecnicas_barreira','Técnicas de Barreira'],
  ['expansao_incompleta','Expansão Incompleta'],['expansao_completa','Expansão Completa'],['acerto_garantido','Acerto Garantido'],['expansao_sem_barreiras','Expansão Sem Barreiras'],
  ['canalizar_golpe','Canalizar em Golpe'],['canalizacao_avancada','Canalização Avançada'],['canalizacao_maxima','Canalização Máxima'],['cobrir_se','Cobrir-se'],['cobertura_avancada','Cobertura Avançada'],
  ['paredes_resistentes','Paredes Resistentes'],['barreira_rapida','Barreira Rápida'],['dominio_simples','Domínio Simples'],['raio_negro','Raio Negro'],['faiscas_negras','Abençoado pelas Faíscas Negras'],['tecnica_maxima','Técnica Máxima']
] as const;
const number = (key:string,label:string,section:string,initial=0,min=0,max=9999,formula:string|null=null):SystemField => ({key,label,section,type:'number',span:3,min,max,options:null,defaultValue:formula?null:initial,formula});
const text = (key:string,label:string,section:string,long=false):SystemField => ({key,label,section,type:long?'longtext':'text',span:long?12:6,min:null,max:null,options:null});
const select = (key:string,label:string,section:string,options:string[],initial=options[0]):SystemField => ({key,label,section,type:'select',span:4,min:null,max:null,options,defaultValue:initial});
type Column = [string,string,'text'|'number'|'boolean'];
const table = (key:string,label:string,section:string,columns:Column[],defaultValue:Record<string,SheetCellValue>[]=[]):SystemField => ({key,label,section,type:'table',span:12,min:null,max:null,options:null,columns:columns.map(([key,label,type])=>({key,label,type})),defaultValue});
const fields:SystemField[] = [
  number('nivel','Nível','Identidade',1,1,20), select('origem','Origem','Identidade',FM_ORIGINS.map(v=>v.id)), select('especializacao','Especialização inicial','Identidade',FM_CLASSES.map(v=>v.id)),
  text('cla','Clã / linhagem','Identidade'), text('grau','Grau','Identidade'), number('experiencia','Experiência','Identidade'),
  select('heranca_cla','Herança mecânica de clã (Herdado)','Identidade',['nenhuma','gojo','inumaki','kamo','zenin']),
  select('atributo_tecnica','Atributo da técnica','Identidade',FM_ATTRIBUTES.map(v=>v[0]),'sabedoria'), select('atributo_especializacao','Atributo da especialização','Identidade',FM_ATTRIBUTES.map(v=>v[0]),'forca'),
  select('natureza','Natureza do corpo','Identidade',['humano','maldicao','construto']),
  ...FM_ATTRIBUTES.flatMap(([key,label])=>[number(key,label,'Atributos',10,0,30),number('mod_'+key,'Modificador de '+label,'Modificadores',0,-5,10,`floordiv(${key} - 10, 2)`)]),
  number('bonus_treinamento','Bônus de treinamento','Combate',2,2,6,'2 + floordiv(nivel - 1, 4)'),
  number('bonus_defesa','Outros bônus de Defesa','Combate',0,-99,999), number('bonus_uniforme','Uniforme: bônus de Defesa','Combate',0,0,99),
  number('penalidade_uniforme','Uniforme: penalidade de DES','Combate',0,0,99), number('penalidade_escudo','Escudo: penalidade de DES','Combate',0,0,99),
  number('defesa','Defesa base','Combate',10,0,999,'10 + mod_destreza + floordiv(nivel, 2) + bonus_defesa + bonus_uniforme'),
  number('deslocamento','Deslocamento base (m)','Combate',9,0,999), number('bonus_iniciativa','Outros bônus de Iniciativa','Combate',0,-99,999),
  select('defesa_restrita','Restringido: atributo adicional na Defesa','Combate',['forca','constituicao']),
  number('iniciativa','Iniciativa base','Combate',0,-99,999,'mod_destreza + bonus_iniciativa'),
  number('bonus_atencao','Outros bônus de Atenção','Combate',0,-99,999),
  number('bonus_cd','Outros bônus de CD','Combate',0,-99,999),
  select('foco_tecnica','Foco Amaldiçoado (Técnica 10)','Perfil Amaldiçoado',['nenhum','destruicao','economia','refino']),
  {key:'manobras_lutador',label:'Manobras de Empolgação aprendidas (2; +1 em 6/12/18)',section:'Progressão',type:'list',span:12,min:null,max:null,options:null,defaultValue:[]},
  number('bonus_pv','PV adicionais (origem, talentos ou rolagens)','Combate',0,-999,999), number('bonus_pe','PE/Estamina adicionais (passivos e escolhas)','Combate',0,-999,999),
  number('carga_meios','Carga em meios espaços (2 = 1 espaço)','Combate',0,0,999),
  table('pericias','Perícias: 0 não treinado, 1 treinado, 2 mestre','Perícias',[['chave','Perícia','text'],['treino','Treino','number'],['outros','Outros bônus','number']],FM_SKILLS.map(([chave])=>({chave,treino:0,outros:0}))),
  table('resistencias','Testes de resistência','Perícias',[['chave','Resistência','text'],['treino','Treino','number'],['outros','Outros bônus','number']],FM_SAVES.map(([chave])=>({chave,treino:0,outros:0}))),
  text('oficios','Especialidades dos Ofícios I e II','Perícias'),
  ...FM_APTITUDES.map(([key,label])=>number('apt_'+key,label,'Perfil Amaldiçoado',0,0,5)),
  {key:'aptidoes',label:'Aptidões com suporte mecânico (identificadores)',section:'Perfil Amaldiçoado',type:'list',span:12,min:null,max:null,options:null,defaultValue:[]},
  {key:'imunidades_condicao',label:'Imunidades a condições',section:'Combate',type:'list',span:12,min:null,max:null,options:null,defaultValue:[]},
  text('tecnica','Técnica Amaldiçoada','Perfil Amaldiçoado'),text('funcionamento','Funcionamento básico','Perfil Amaldiçoado',true),
  table('feiticos','Feitiços','Técnicas',[['nome','Nome','text'],['nivel','Nível','number'],['tipo','Tipo','text'],['acao','Ação','text'],['duracao','Duração','text'],['dados','Dados do efeito','text'],['reducao','Redução de custo','number']]),
  table('armas','Armas e ataques','Combate',[['nome','Arma','text'],['atributo','Atributo','text'],['dados','Dano durante ataque','text'],['apos','Dano após ataque','text'],['treinado','Treinado','boolean'],['margem','Margem crítica','number'],['acao','Ação','text'],['municao','Munição (−1 livre)','number']]),
  table('defesas','Defesas por tipo e fonte','Combate',[['tipo','Tipo','text'],['efeito','Efeito','text'],['valor','RD fixa','number'],['fonte','Fonte','text']]),
  table('multiclasse','Níveis por especialização (vazio = classe única)','Progressão',[['classe','Especialização','text'],['nivel','Nível','number']]),
  table('criacao_atributos','Criação guiada: valores base e bônus de origem','Progressão',[['chave','Atributo','text'],['base_valor','Valor base','number'],['bonus','Bônus de origem','number']]),
  table('votos','Votos de Restrição','Progressão',[['nome','Voto','text'],['tipo','Tipo','text'],['peso','Peso','text'],['beneficio','Benefício','text'],['maleficio','Malefício','text'],['duracao','Duração','text']]),
  table('treinamentos','Treinamentos em interlúdios','Progressão',[['linha','Linha','text'],['etapa','Etapa','number'],['focos','Focos usados','number'],['beneficios','Benefícios aplicados','text']]),
  table('invocacoes','Invocações','Invocações',[['nome','Nome','text'],['grau','Grau','text'],['pv','PV atuais','number'],['pv_max','PV máximos','number'],['defesa','Defesa','number'],['ativa','Ativa','boolean'],['detalhes','Ações e traços','text']]),
  text('dominio_perfil','Expansão: efeitos, barreiras e acerto garantido','Técnicas',true),text('nucleos','Corpo Mutante: três núcleos, atributos e recursos','Progressão',true),
  text('aspectos','Personalidade, ideais, ligações e complicações','Crônica',true),text('ferimentos','Ferimentos Complexos, membros e cicatrização','Crônica',true),
  table('estado_regras','Estado persistido das regras','Regras',[['chave','Indicador','text'],['valor','Valor','number']])
];
const fmResource=(key:string,title:string,maxKey?:string):SheetBlock=>({id:'recurso_'+key,kind:'resource',key,title,text:null,span:6,...(maxKey?{maxKey}:{}),style:'accent'});
const fieldBlock=(field:SystemField):SheetBlock=>({id:'campo_'+field.key,kind:'field',key:field.key,title:field.label,text:null,span:field.span||6,style:field.section==='Atributos'?'score':field.section==='Perícias'?'compact':'panel'});
const collection=(id:string,kind:SheetBlock['kind'],span=12):SheetBlock=>({id,kind,span,title:null,key:null,text:null,style:'plain'});
const page=(id:string,title:string,sections:string[],extras:SheetBlock[]=[])=>({id,title,blocks:[...extras,...fields.filter(f=>sections.includes(f.section)).map(fieldBlock)]});
export const FM_TEMPLATE:SheetTemplate = {
  id:'feiticeiros_maldicoes',version:1,rulesetVersion:'2.5.2',name:'Feiticeiros & Maldições 2.5.2',
  summary:'Ficha jujutsu com alma, PE/Estamina, testes, condições, feitiços e domínios. Referência ao Livro 2.5.2 e Grimório v1.',
  sourceUrl:'',fields,
  layout:{accentColor:'#a491e5',skin:'archive',headerLabel:'CRÔNICAS / ARQUIVO JUJUTSU',fontStyle:'modern',density:'compact',pages:[
    page('feiticeiro','Feiticeiro',['Identidade','Atributos','Modificadores'],[collection('identidade','identity',8),collection('retrato','portrait',4),fmResource('health','PV'),fmResource('mana','PE / Estamina')]),
    page('confronto','Confronto',['Combate']), page('pericias','Perícias e resistências',['Perícias']),page('perfil','Perfil Amaldiçoado',['Perfil Amaldiçoado','Técnicas']),
    page('progresso','Progressão e invocações',['Progressão','Invocações']),page('arquivo','Arquivo',['Crônica','Regras'],[collection('inventario','inventory'),collection('habilidades','abilities'),collection('historico','history')])
  ]}
};

const numberField = (key: string, label: string, section: string, initial = 0, rollExpression: string | null = null, formula: string | null = null, span = 3): SystemField =>
  ({ key, label, section, type: 'number', min: null, max: null, options: null, span, defaultValue: formula ? null : initial, formula, rollExpression });
const textField = (key: string, label: string, section: string, span = 6): SystemField =>
  ({ key, label, section, type: 'text', min: null, max: null, options: null, span });
const longField = (key: string, label: string, section: string): SystemField =>
  ({ key, label, section, type: 'longtext', min: null, max: null, options: null, span: 12 });
const listField = (key: string, label: string, section: string): SystemField =>
  ({ key, label, section, type: 'list', min: null, max: null, options: null, span: 12 });
const tableField = (key: string, label: string, section: string, columns: [string, string, 'text' | 'number' | 'boolean' | 'dice'][]): SystemField =>
  ({ key, label, section, type: 'table', min: null, max: null, options: null, span: 12,
    columns: columns.map(([columnKey, columnLabel, type]) => ({ key: columnKey, label: columnLabel, type })) });
const ruleStateField = (): SystemField => ({ ...tableField('estado_regras', 'Estado das regras', 'Regras', [['chave', 'Indicador', 'text'], ['valor', 'Valor', 'number']]), defaultValue: [] });
const weaponField = (system: 'dnd' | 'coc' | 'other'): SystemField => ({ ...tableField('ataques_regras', 'Ataques, dano e munição', 'Regras', [
  ['nome', 'Ataque', 'text'], ['base', system === 'dnd' ? 'Modificador (ex.: mod_forca)' : system === 'coc' ? 'Perícia (ex.: per_lutar)' : 'Perícia (ex.: per_luta)', 'text'], ['dano', 'Dano base', 'text'], ['dano_extra', system === 'coc' ? 'Extra (vazio: bônus de dano corpo a corpo)' : 'Dano extra', 'text'],
  ...(system === 'coc' ? [['empala', 'Empala', 'boolean'], ['tipo', 'corpo / distancia', 'text'], ['falha', 'Mau funcionamento', 'number']] as [string, string, 'text' | 'number' | 'boolean'][] : system === 'dnd' ? [['treinado', 'Proficiente', 'boolean'], ['bonus', 'Bônus de ataque', 'number'], ['tipo', 'Tipo de ataque', 'text']] as [string, string, 'text' | 'number' | 'boolean'][] : [['margem', 'Margem (2–20)', 'number'], ['multiplicador', 'Crítico (2–5)', 'number']] as [string, string, 'number'][]),
  ['municao', 'Munição (−1: livre)', 'number']
]), defaultValue: [] });

const block = (id: string, kind: SheetBlock['kind'], title: string, span: number, key: string | null = null, style: SheetBlock['style'] = 'panel'): SheetBlock =>
  ({ id, kind, title, span, key, text: null, style });
const resource = (key: 'health' | 'mana' | 'sanity', title: string, span: number) => block(`recurso_${key}`, 'resource', title, span, key, 'accent');
const identity = (span = 8) => block('identidade', 'identity', 'Personagem', span, null, 'plain');
const portrait = (span = 4) => block('retrato', 'portrait', 'Retrato', span);
const inventory = () => block('colecao_inventario', 'inventory', 'Inventário', 12, null, 'plain');
const abilities = () => block('colecao_habilidades', 'abilities', 'Habilidades e poderes', 12, null, 'plain');
const history = () => block('colecao_historico', 'history', 'Histórico do personagem', 12, null, 'plain');
const highlight = (key: string, span = 3) => block(`campo_${key}`, 'field', '', span, key, 'accent');
const note = (id: string, title: string, text: string): SheetBlock => ({ ...block(id, 'note', title, 12, null, 'plain'), text });
type PageSpec = { id: string; title: string; items: (string | SheetBlock)[] };
type FieldPresentation = Record<string, { style: SheetBlock['style']; span: number }>;

function makeLayout(fields: SystemField[], specs: PageSpec[], skin: SheetLayout['skin'], accentColor: string, headerLabel: string, presentation: FieldPresentation): SheetLayout {
  const byKey = new Map(fields.map(field => [field.key, field]));
  const pages: SheetPage[] = specs.map(spec => ({ id: spec.id, title: spec.title, blocks: spec.items.map(item => {
    if (typeof item !== 'string') return item;
    const field = byKey.get(item);
    if (!field) throw new Error(`Campo ${item} não existe no modelo`);
    const display = presentation[field.section];
    return block(`campo_${item}`, 'field', field.label, display?.span || field.span || 6, item, display?.style || 'panel');
  }) }));
  if (fields.some(field => field.key === 'estado_regras')) pages[pages.length - 1].blocks.push(block('estado_regras', 'field', 'Estado das regras', 12, 'estado_regras', 'compact'));
  if (fields.some(field => field.key === 'ataques_regras')) pages[pages.length - 1].blocks.push(block('ataques_regras', 'field', 'Ataques, dano e munição', 12, 'ataques_regras', 'compact'));
  return { accentColor, skin, headerLabel, pages };
}

const sectionKeys = (fields: SystemField[], section: string) => fields.filter(field => field.section === section).map(field => field.key);

const orderSkills: [string, string, string][] = [
  ['acrobacia', 'Acrobacia', 'agilidade'], ['adestramento', 'Adestramento', 'presenca'], ['artes', 'Artes', 'presenca'],
  ['atletismo', 'Atletismo', 'forca'], ['ciencias', 'Ciências', 'intelecto'], ['crime', 'Crime', 'agilidade'],
  ['atualidades', 'Atualidades', 'intelecto'], ['pilotagem', 'Pilotagem', 'agilidade'],
  ['profissao_1', 'Profissão I', 'intelecto'], ['profissao_2', 'Profissão II', 'intelecto'],
  ['diplomacia', 'Diplomacia', 'presenca'], ['enganacao', 'Enganação', 'presenca'], ['fortitude', 'Fortitude', 'vigor'],
  ['furtividade', 'Furtividade', 'agilidade'], ['iniciativa', 'Iniciativa', 'agilidade'], ['intimidacao', 'Intimidação', 'presenca'],
  ['intuicao', 'Intuição', 'presenca'], ['investigacao', 'Investigação', 'intelecto'], ['luta', 'Luta', 'forca'],
  ['medicina', 'Medicina', 'intelecto'], ['ocultismo', 'Ocultismo', 'intelecto'], ['percepcao', 'Percepção', 'presenca'],
  ['pontaria', 'Pontaria', 'agilidade'], ['reflexos', 'Reflexos', 'agilidade'], ['religiao', 'Religião', 'presenca'],
  ['sobrevivencia', 'Sobrevivência', 'intelecto'], ['tatica', 'Tática', 'intelecto'], ['tecnologia', 'Tecnologia', 'intelecto'],
  ['vontade', 'Vontade', 'presenca']
];
const orderFields: SystemField[] = [
  weaponField('other'),
  ruleStateField(),
  tableField('idiomas_regras', 'Idiomas de Estudos do Outro Lado', 'Progressão', [
    ['nome', 'Idioma', 'text'], ['familia', 'Família', 'text'], ['pagos', 'Pontos gastos', 'number'],
    ['estudados', 'Graus por estudo', 'number'], ['nativo', 'Nativo gratuito', 'boolean'], ['sucessos', 'Sucessos', 'number']
  ]),
  textField('aparencia', 'Aparência', 'Identidade'), textField('afinidade', 'Afinidade', 'Identidade'),
  { key: 'classe_regra', label: 'Classe para recursos', section: 'Identidade', type: 'select', options: ['combatente', 'especialista', 'ocultista'], span: 3, min: null, max: null, defaultValue: null },
  longField('vinculos', 'Vínculos e histórico', 'Identidade'),
  listField('condicoes', 'Condições e estados', 'Combate'),
  listField('proficiencias', 'Proficiências', 'Combate'),
  tableField('ataques', 'Ataques', 'Combate', [['nome', 'Ataque', 'text'], ['teste', 'Teste', 'dice'], ['dano', 'Dano', 'text'], ['especial', 'Especial', 'text']]),
  tableField('rituais', 'Rituais', 'Paranormal', [['nome', 'Ritual', 'text'], ['elemento', 'Elemento', 'text'], ['custo', 'Custo', 'text'], ['efeito', 'Efeito', 'text']]),
  textField('protecao', 'Proteção', 'Combate'), longField('resistencias', 'Resistências', 'Combate'),
  numberField('carga_atual', 'Espaços usados', 'Inventário'), numberField('carga_limite', 'Limite de carga', 'Inventário'),
  numberField('iniciativa', 'Iniciativa', 'Combate'),
  textField('origem', 'Origem', 'Identidade'), textField('classe', 'Classe', 'Identidade'), textField('trilha', 'Trilha', 'Identidade'),
  numberField('nex', 'NEX (%)', 'Progressão'), numberField('deslocamento', 'Deslocamento', 'Combate'),
  numberField('equip_defesa', 'Bônus do equipamento', 'Combate'), numberField('outros_defesa', 'Outros bônus de defesa', 'Combate'),
  numberField('defesa', 'Defesa', 'Combate', 0, null, '10 + agilidade + equip_defesa + outros_defesa'),
  numberField('bloqueio', 'Bloqueio', 'Combate'), numberField('esquiva', 'Esquiva', 'Combate'),
  ...([['agilidade', 'Agilidade'], ['intelecto', 'Intelecto'], ['vigor', 'Vigor'], ['presenca', 'Presença'], ['forca', 'Força']] as const)
    .map(([key, label]) => numberField(key, label, 'Atributos', 1, `{${key}}d20kh1`)),
  ...orderSkills.map(([key, label, attribute]) => numberField(`per_${key}`, label, 'Perícias', 0, `{${attribute}}d20kh1+{per_${key}}`)),
  { ...tableField('pericias_detalhes', 'Treino e outros modificadores', 'Perícias', [['chave', 'Perícia', 'text'], ['treino', 'Treino', 'number'], ['outros', 'Outros', 'number']]),
    defaultValue: orderSkills.map(([key]) => ({ chave: `per_${key}`, treino: 0, outros: 0 })) }
];

const dndAbilities: [string, string][] = [['forca', 'Força'], ['destreza', 'Destreza'], ['constituicao', 'Constituição'], ['inteligencia', 'Inteligência'], ['sabedoria', 'Sabedoria'], ['carisma', 'Carisma']];
const dndSkills: [string, string, string][] = [
  ['acrobacia', 'Acrobacia', 'destreza'], ['adestrar_animais', 'Adestrar Animais', 'sabedoria'], ['arcanismo', 'Arcanismo', 'inteligencia'],
  ['atletismo', 'Atletismo', 'forca'], ['atuacao', 'Atuação', 'carisma'], ['enganacao', 'Enganação', 'carisma'],
  ['furtividade', 'Furtividade', 'destreza'], ['historia', 'História', 'inteligencia'], ['intuicao', 'Intuição', 'sabedoria'],
  ['intimidacao', 'Intimidação', 'carisma'], ['investigacao', 'Investigação', 'inteligencia'], ['medicina', 'Medicina', 'sabedoria'],
  ['natureza', 'Natureza', 'inteligencia'], ['percepcao', 'Percepção', 'sabedoria'], ['persuasao', 'Persuasão', 'carisma'],
  ['prestidigitacao', 'Prestidigitação', 'destreza'], ['religiao', 'Religião', 'inteligencia'], ['sobrevivencia', 'Sobrevivência', 'sabedoria']
];
const dndFields: SystemField[] = [
  weaponField('dnd'),
  ruleStateField(),
  { ...tableField('defesas_dano', 'Resistências, imunidades e vulnerabilidades', 'Defesas', [['tipo','Tipo de dano','text'],['efeito','Efeito','text'],['condicao','Condição de aplicação','text'],['fonte','Fonte','text']]), defaultValue:[] },
  textField('alinhamento', 'Alinhamento', 'Identidade'),
  listField('condicoes', 'Conditions', 'Combate'),
  listField('magias_preparadas', 'Magias preparadas ou conhecidas', 'Magias'),
  textField('classe', 'Classe', 'Identidade'), textField('subclasse', 'Subclasse', 'Identidade'), textField('especie', 'Raça', 'Identidade'), textField('antecedente', 'Antecedente', 'Identidade'),
  { ...numberField('nivel', 'Nível', 'Progressão', 1), min: 1, max: 20 }, numberField('experiencia', 'Experiência', 'Progressão'),
  numberField('proficiencia', 'Bônus de proficiência', 'Progressão', 0, null, '2 + floordiv(nivel - 1, 4)'),
  numberField('classe_armadura', 'Classe de armadura', 'Combate', 10), numberField('iniciativa', 'Iniciativa', 'Combate', 0, '1d20+{iniciativa}'),
  numberField('deslocamento', 'Deslocamento', 'Combate'), numberField('pontos_temporarios', 'Pontos de vida temporários', 'Combate'),
  ...dndAbilities.flatMap(([key, label]) => [numberField(key, label, 'Atributos', 10), numberField(`mod_${key}`, `Mod. ${label}`, 'Modificadores', 0, `1d20+{mod_${key}}`, `floordiv(${key} - 10, 2)`)]),
  ...dndAbilities.flatMap(([key, label]) => [
    { ...numberField(`treino_res_${key}`, `Treino: ${label}`, 'Resistências'), min: 0, max: 2 },
    numberField(`res_${key}`, `Resistência: ${label}`, 'Resistências', 0, `1d20+{res_${key}}`, `mod_${key} + proficiencia * treino_res_${key}`)
  ]),
  ...dndSkills.flatMap(([key, label, attribute]) => [
    { ...numberField(`treino_per_${key}`, `Treino: ${label}`, 'Perícias'), min: 0, max: 2 },
    numberField(`per_${key}`, label, 'Perícias', 0, `1d20+{per_${key}}`, `mod_${attribute} + proficiencia * treino_per_${key}`)
  ]),
  textField('dados_vida', 'Hit Dice', 'Combate'),
  { ...numberField('salvaguardas_sucesso', 'Death Saves: sucessos', 'Combate'), min: 0, max: 3 },
  { ...numberField('salvaguardas_falha', 'Death Saves: falhas', 'Combate'), min: 0, max: 3 },
  textField('atributo_conjuracao', 'Spellcasting Ability', 'Magias'),
  numberField('cd_magias', 'Spell Save DC', 'Magias'),
  numberField('ataque_magico', 'Spell Attack Bonus', 'Magias'),
  ...Array.from({ length: 9 }, (_, index) => numberField(`espacos_magia_${index + 1}`, `Spell Slots - nível ${index + 1}`, 'Magias')),
  textField('moedas', 'Moedas', 'Equipamento')
];

const t20Skills: [string, string, string][] = [
  ['acrobacia', 'Acrobacia', 'destreza'], ['adestramento', 'Adestramento', 'carisma'], ['atletismo', 'Atletismo', 'forca'], ['atuacao', 'Atuação', 'carisma'],
  ['cavalgar', 'Cavalgar', 'destreza'], ['conhecimento', 'Conhecimento', 'inteligencia'], ['cura', 'Cura', 'sabedoria'], ['diplomacia', 'Diplomacia', 'carisma'],
  ['enganacao', 'Enganação', 'carisma'], ['fortitude', 'Fortitude', 'constituicao'], ['furtividade', 'Furtividade', 'destreza'], ['guerra', 'Guerra', 'inteligencia'],
  ['iniciativa', 'Iniciativa', 'destreza'], ['intimidacao', 'Intimidação', 'carisma'], ['intuicao', 'Intuição', 'sabedoria'], ['investigacao', 'Investigação', 'inteligencia'],
  ['jogatina', 'Jogatina', 'carisma'], ['ladinagem', 'Ladinagem', 'destreza'], ['luta', 'Luta', 'forca'], ['misticismo', 'Misticismo', 'inteligencia'],
  ['nobreza', 'Nobreza', 'inteligencia'], ['oficio', 'Ofício', 'inteligencia'], ['percepcao', 'Percepção', 'sabedoria'], ['pontaria', 'Pontaria', 'destreza'],
  ['reflexos', 'Reflexos', 'destreza'], ['religiao', 'Religião', 'sabedoria'], ['sobrevivencia', 'Sobrevivência', 'sabedoria'], ['vontade', 'Vontade', 'sabedoria']
];
const t20Fields: SystemField[] = [
  weaponField('other'),
  ruleStateField(),
  listField('condicoes', 'Condições', 'Combate'),
  tableField('ataques', 'Ataques', 'Combate', [['nome', 'Ataque', 'text'], ['bonus', 'Bônus', 'number'], ['dano', 'Dano', 'text']]),
  textField('raca', 'Raça', 'Identidade'), textField('origem', 'Origem', 'Identidade'), textField('classe', 'Classe', 'Identidade'), textField('divindade', 'Divindade', 'Identidade'),
  { ...numberField('nivel', 'Nível', 'Progressão', 1), min: 1, max: 20 }, numberField('experiencia', 'Experiência', 'Progressão'),
  numberField('bonus_treinamento', 'Bônus de treinamento', 'Progressão', 0, null, '2 + 2 * min(1, floordiv(nivel, 7)) + 2 * min(1, floordiv(nivel, 15))'),
  numberField('bonus_armadura', 'Bônus da armadura', 'Combate'), numberField('bonus_escudo', 'Bônus do escudo', 'Combate'), numberField('outros_defesa', 'Outros bônus de Defesa', 'Combate'),
  numberField('defesa', 'Defesa', 'Combate', 0, null, '10 + destreza + bonus_armadura + bonus_escudo + outros_defesa'), numberField('deslocamento', 'Deslocamento', 'Combate'),
  ...([['forca', 'Força'], ['destreza', 'Destreza'], ['constituicao', 'Constituição'], ['inteligencia', 'Inteligência'], ['sabedoria', 'Sabedoria'], ['carisma', 'Carisma']] as const)
    .map(([key, label]) => numberField(key, label, 'Atributos', 0, `1d20+{${key}}`)),
  ...t20Skills.flatMap(([key, label, attribute]) => [
    { ...numberField(`treino_per_${key}`, `Treinado: ${label}`, 'Treinamento'), min: 0, max: 1 },
    numberField(`per_${key}`, label, 'Perícias', 0, `1d20+{per_${key}}`, `floordiv(nivel, 2) + ${attribute} + bonus_treinamento * treino_per_${key}`)
  ])
];

const cocCharacteristics: [string, string][] = [
  ['forca', 'Força (STR)'], ['constituicao', 'Constituição (CON)'], ['tamanho', 'Tamanho (SIZ)'], ['destreza', 'Destreza (DEX)'],
  ['aparencia', 'Aparência (APP)'], ['educacao', 'Educação (EDU)'], ['inteligencia', 'Inteligência (INT)'], ['poder', 'Poder (POW)']
];
const cocSkills: [string, string][] = [
  ['antropologia', 'Antropologia'], ['arqueologia', 'Arqueologia'], ['biblioteca', 'Biblioteca'],
  ['charm', 'Charme'], ['contabilidade', 'Contabilidade'], ['direito', 'Direito'],
  ['escutar', 'Escutar'], ['esquivar', 'Esquivar'], ['furtividade', 'Furtividade'], ['historia', 'História'],
  ['intimidar', 'Intimidar'], ['lutar', 'Lutar (Briga)'], ['medicina', 'Medicina'], ['mundo_natural', 'Mundo Natural'],
  ['ocultismo', 'Ocultismo'], ['persuadir', 'Persuadir'], ['psicologia', 'Psicologia'], ['rastrear', 'Rastrear'],
  ['encontrar', 'Encontrar'], ['disfarce', 'Disfarce'], ['labia', 'Lábia'], ['idioma_nativo', 'Idioma nativo'],
  ['idioma_estrangeiro', 'Outro idioma (escolhido)'], ['fotografia', 'Arte/Ofício (Fotografia)'], ['primeiros_socorros', 'Primeiros Socorros'],
  ['biologia', 'Ciência (Biologia)'], ['farmacia', 'Ciência (Farmácia)'], ['latim', 'Idioma (Latim)'], ['psicanalise', 'Psicanálise'], ['avaliacao', 'Avaliação']
];
const occupationSlot = (id: string, label: string, skills: string[] | null = null): CthulhuOccupationSlot => ({id, label, skills: skills?.map(key => `per_${key}`) || null});
const fixedSlots = (...keys: string[]) => keys.map(key => occupationSlot(key, cocSkills.find(([id]) => id === key)?.[1] || key, [key]));
const freeSlots = (count: number) => Array.from({length: count}, (_, index) => occupationSlot(`livre_${index + 1}`, `Escolha livre ${index + 1}`));
const privateInvestigatorSlots = () => [...fixedSlots('fotografia', 'disfarce', 'direito', 'biblioteca'), occupationSlot('interpessoal', 'Uma perícia interpessoal', ['charm','labia','intimidar','persuadir']), ...fixedSlots('psicologia', 'encontrar'), ...freeSlots(1)];
const cocOccupations: CthulhuOccupationDefinition = {
  skills: Object.entries({antropologia:'1', arqueologia:'1', biblioteca:'20', charm:'15', contabilidade:'5', direito:'5', escutar:'20', esquivar:'floordiv(destreza, 2)', furtividade:'20', historia:'5', intimidar:'15', lutar:'25', medicina:'1', mundo_natural:'10', ocultismo:'5', persuadir:'10', psicologia:'10', rastrear:'10', encontrar:'25', disfarce:'5', labia:'5', idioma_nativo:'educacao', idioma_estrangeiro:'1', fotografia:'5', primeiros_socorros:'30', biologia:'1', farmacia:'1', latim:'1', psicanalise:'1', avaliacao:'5'}).map(([key, formula]) => ({key:`per_${key}`, formula})),
  occupations: [
    {id:'professor', name:'Professor', points:'educacao * 4', creditMin:20, creditMax:70, slots:[...fixedSlots('biblioteca','idioma_estrangeiro','idioma_nativo','psicologia'), ...freeSlots(4)]},
    {id:'bibliotecario', name:'Bibliotecário', points:'educacao * 4', creditMin:9, creditMax:35, slots:[...fixedSlots('contabilidade','biblioteca','idioma_estrangeiro','idioma_nativo'), ...freeSlots(4)]},
    {id:'investigador_destreza', name:'Investigador privado · Destreza', points:'educacao * 2 + destreza * 2', creditMin:9, creditMax:30, slots:privateInvestigatorSlots()},
    {id:'investigador_forca', name:'Investigador privado · Força', points:'educacao * 2 + forca * 2', creditMin:9, creditMax:30, slots:privateInvestigatorSlots()},
    {id:'medico', name:'Médico', points:'educacao * 4', creditMin:30, creditMax:80, slots:[...fixedSlots('primeiros_socorros','latim','medicina','psicologia','biologia','farmacia'), ...freeSlots(2)]}
  ], skillCap:null, personalCredit:false
};
const cocFields: SystemField[] = [
  weaponField('coc'),
  ruleStateField(),
  { ...tableField('criacao_pericias', 'Distribuição inicial de pontos', 'Criação', [['chave','Perícia','text'],['base','Base','number'],['ocupacao','Profissionais','number'],['interesse','Interesses','number']]), defaultValue:[] },
  { ...tableField('criacao_escolhas', 'Escolhas ocupacionais', 'Criação', [['slot','Escolha','text'],['pericia','Perícia','text']]), defaultValue:[] },
  textField('ocupacao_regra', 'Identificador da ocupação', 'Criação'), textField('ocupacao_versao', 'Versão da distribuição', 'Criação'),
  numberField('sorte', 'Sorte', 'Progressão', 0, '1d100'),
  longField('contatos', 'Contatos e notas', 'Identidade'),
  listField('condicoes', 'Condições e consequências', 'Investigação'),
  listField('desenvolvimento', 'Desenvolvimento', 'Progressão'),
  textField('ocupacao', 'Ocupação', 'Identidade'), textField('local', 'Residência', 'Identidade'), textField('epoca', 'Época', 'Identidade'),
  numberField('idade', 'Idade', 'Identidade'), numberField('credito', 'Crédito', 'Progressão'),
  numberField('pv_inicial', 'PV inicial sugerido', 'Valores derivados', 0, null, 'floordiv(constituicao + tamanho, 10)'),
  numberField('pm_inicial', 'PM inicial sugerido', 'Valores derivados', 0, null, 'floordiv(poder, 5)'),
  numberField('san_inicial', 'SAN inicial sugerida', 'Valores derivados', 0, null, 'poder'),
  ...cocCharacteristics.flatMap(([key, label]) => [
    numberField(key, label, 'Características', 0, '1d100'),
    numberField(`${key}_metade`, `${label} · metade`, 'Limiares', 0, null, `floordiv(${key}, 2)`),
    numberField(`${key}_quinto`, `${label} · quinto`, 'Limiares', 0, null, `floordiv(${key}, 5)`)
  ]),
  ...cocSkills.map(([key, label]) => numberField(`per_${key}`, label, 'Perícias', 0, '1d100'))
];

export const SHEET_TEMPLATES: SheetTemplate[] = [
  FM_TEMPLATE,
  { id: 'ordem_paranormal', version: 8, rulesetVersion: '1.3', name: 'Ordem Paranormal RPG', summary: 'Painel de agente com atributos, perícias detalhadas, recursos, defesa, ataques e rituais.', sourceUrl: 'https://jamboeditora.com.br/wp-content/uploads/woocommerce_uploads/2023/02/jamboeditora-ordem-paranormal-ficha-de-personagem-oeuvst.pdf', fields: orderFields,
    layout: makeLayout(orderFields, [
      { id: 'dossie', title: 'Dossiê do agente', items: [identity(), portrait(), ...sectionKeys(orderFields, 'Identidade'), 'nex', resource('health', 'PV', 4), resource('mana', 'PE', 4), resource('sanity', 'SAN', 4), highlight('defesa', 4), 'bloqueio', 'esquiva', 'iniciativa', 'deslocamento', 'equip_defesa', 'outros_defesa'] },
      { id: 'aptidoes', title: 'Aptidões e ação', items: [note('nota_aptidoes', 'Rolagens', 'Ajuste os atributos e bônus de perícia conforme sua mesa.'), ...sectionKeys(orderFields, 'Atributos'), ...orderSkills.filter(([, , attribute]) => ['agilidade', 'forca', 'vigor'].includes(attribute)).map(([key]) => `per_${key}`)] },
      { id: 'investigacao', title: 'Investigação e presença', items: [...orderSkills.filter(([, , attribute]) => ['intelecto', 'presenca'].includes(attribute)).map(([key]) => `per_${key}`), 'pericias_detalhes', 'idiomas_regras'] },
      { id: 'arsenal', title: 'Arsenal e rituais', items: ['protecao', 'resistencias', 'proficiencias', 'ataques', 'condicoes', 'rituais', 'carga_atual', 'carga_limite', inventory(), abilities()] },
      { id: 'registros', title: 'Registros', items: [history()] }
    ], 'investigation', '#9b8bc0', 'CRÔNICAS / DOSSIÊ DO AGENTE', { Atributos: { style: 'score', span: 3 }, Perícias: { style: 'compact', span: 6 } }) },
  { id: 'dnd_5e', version: 5, rulesetVersion: '2014', name: 'D&D 5e (2014)', summary: 'Atributos, perícias, recursos de classe, Fúria e processamento de dano por tipo da edição 2014.', sourceUrl: '', fields: dndFields,
    layout: makeLayout(dndFields, [
      { id: 'aventura', title: 'Personagem e combate', items: [identity(), portrait(), ...sectionKeys(dndFields, 'Identidade'), 'nivel', 'experiencia', highlight('proficiencia', 4), resource('health', 'Pontos de vida', 8), highlight('classe_armadura', 4), 'iniciativa', 'deslocamento', 'pontos_temporarios', 'dados_vida', 'salvaguardas_sucesso', 'salvaguardas_falha', 'condicoes'] },
      { id: 'aptidoes', title: 'Atributos e resistências', items: [...dndAbilities.flatMap(([key]) => [key, `mod_${key}`]), ...dndAbilities.flatMap(([key]) => [`treino_res_${key}`, `res_${key}`])] },
      { id: 'pericias', title: 'Perícias e treino', items: [note('nota_treino', 'Treino', 'Use 0 para nenhum, 1 para proficiência e 2 para especialização. Os bônus são recalculados.'), ...dndSkills.flatMap(([key]) => [`treino_per_${key}`, `per_${key}`])] },
      { id: 'equipamento', title: 'Equipamento e defesas', items: ['moedas', 'defesas_dano', inventory()] },
      { id: 'recursos', title: 'Características e magias', items: [...sectionKeys(dndFields, 'Magias'), abilities()] },
      { id: 'jornada', title: 'Jornada', items: [history()] }
    ], 'fantasy', '#b56d63', 'CRÔNICAS / AVENTURA', { Atributos: { style: 'score', span: 3 }, Modificadores: { style: 'score', span: 3 }, Resistências: { style: 'compact', span: 6 }, Perícias: { style: 'compact', span: 6 } }) },
  { id: 'tormenta20', version: 4, rulesetVersion: 'jogo-do-ano-2024-v1.3', name: 'Tormenta20 — Jogo do Ano', summary: 'Raça, origem, classe, atributos, PV, PM, Defesa e perícias calculadas.', sourceUrl: 'https://jamboeditora.com.br/wp-content/uploads/2023/06/Tormenta20-Resumo-de-Regras.pdf', fields: t20Fields,
    layout: makeLayout(t20Fields, [
      { id: 'heroi', title: 'Herói de Arton', items: [identity(), portrait(), ...sectionKeys(t20Fields, 'Identidade'), 'nivel', 'experiencia', 'bonus_treinamento', resource('health', 'PV', 6), resource('mana', 'PM', 6), highlight('defesa', 6), 'deslocamento', 'bonus_armadura', 'bonus_escudo', 'outros_defesa'] },
      { id: 'combate', title: 'Atributos e combate', items: [...sectionKeys(t20Fields, 'Atributos'), 'ataques', 'condicoes', ...t20Skills.slice(0, 10).flatMap(([key]) => [`treino_per_${key}`, `per_${key}`])] },
      { id: 'oficios', title: 'Conhecimentos e ofícios', items: [note('nota_pericias', 'Perícias', 'Total = metade do nível + atributo + treino. Outros bônus podem ser configurados no editor.'), ...t20Skills.slice(10).flatMap(([key]) => [`treino_per_${key}`, `per_${key}`])] },
      { id: 'poderes', title: 'Poderes e magias', items: [abilities()] },
      { id: 'mochila', title: 'Mochila', items: [inventory()] },
      { id: 'cronica', title: 'Crônica', items: [history()] }
    ], 'mythic', '#be825d', 'CRÔNICAS / LENDA', { Atributos: { style: 'score', span: 4 }, Perícias: { style: 'compact', span: 6 } }) },
  { id: 'call_of_cthulhu_7e', version: 6, rulesetVersion: '7e', name: 'Call of Cthulhu 7e', summary: 'Criação por características, idade, ocupação e interesses; investigação e desenvolvimento.', sourceUrl: 'https://www.chaosium.com/call-of-cthulhu-keeper-rulebook-hardcover/', fields: cocFields, cthulhuOccupations: cocOccupations,
    layout: makeLayout(cocFields, [
      { id: 'investigador', title: 'Arquivo do investigador', items: [identity(), portrait(), ...sectionKeys(cocFields, 'Identidade'), 'credito', 'sorte', 'desenvolvimento', resource('health', 'PV', 4), resource('sanity', 'SAN', 4), resource('mana', 'Magia', 4), ...sectionKeys(cocFields, 'Valores derivados')] },
      { id: 'caracteristicas', title: 'Características e limiares', items: [note('nota_limiares', 'Valores percentuais', 'Metade e quinto são calculados a partir de cada característica.'), ...cocCharacteristics.flatMap(([key]) => [key, `${key}_metade`, `${key}_quinto`])] },
      { id: 'pericias', title: 'Perícias', items: sectionKeys(cocFields, 'Perícias') },
      { id: 'criacao', title: 'Criação por ocupação', items: [...sectionKeys(cocFields, 'Criação')] },
      { id: 'pertences', title: 'Pertences e conhecimentos', items: [inventory(), abilities()] },
      { id: 'anotacoes', title: 'Anotações', items: ['condicoes', history()] }
    ], 'archive', '#748d85', 'CRÔNICAS / ARQUIVO DO INVESTIGADOR', { Características: { style: 'score', span: 4 }, Limiares: { style: 'compact', span: 4 }, Perícias: { style: 'compact', span: 6 } }) }
];
