import { describe, expect, it } from 'vitest';
import { analisarDadosPessoais } from '../src/modules/assistente/filtro-dados-pessoais.js';
import { preverFonteExterna } from '../src/modules/assistente/fonte-externa/previa.js';
import { bloqueioDeContexto, derivarTermosExternos, MAXIMO_DE_TERMOS, palavraPermitida } from '../src/modules/assistente/fonte-externa/termos-permitidos.js';

// Lista de palavras permitidas (a barreira principal da saída para a fonte externa) e filtro de saúde. Funções puras, sem banco e sem rede.
describe('derivarTermosExternos: só palavras da lista, na forma canônica', () => {
  it.each([
    ['frações e porcentagens', ['fração', 'porcentagem']],
    ['interpretação de textos', ['interpretação', 'texto']],
    ['fotossíntese', ['fotossíntese']],
    ['sistema solar', ['sistema', 'solar']],
    ['ciclo da água', ['ciclo', 'água']],
    ['regiões do Brasil', ['região', 'brasil']],
    ['Brasil colônia', ['brasil', 'colônia']],
    ['equações do primeiro grau', ['equação', 'primeiro', 'grau']],
    ['geometria plana', ['geometria', 'plana']],
    ['alfabetização e dislexia', ['alfabetização', 'dislexia']],
    ['estratégias inclusivas para TDAH em sala de aula', ['estratégia', 'inclusiva', 'tdah', 'sala', 'aula']],
    ['ensino de matemática para estudantes autistas', ['ensino', 'matemática', 'estudante', 'autista']],
    ['adaptação curricular', ['adaptação', 'curricular']],
    ['avaliação formativa', ['avaliação', 'formativa']],
    ['aprendizagem baseada em projetos', ['aprendizagem', 'baseada', 'projeto']],
    ['gamificação na educação', ['gamificação', 'educação']],
    ['leitura no ensino fundamental', ['leitura', 'ensino', 'fundamental']],
    ['educação ambiental', ['educação', 'ambiental']],
    ['ciências no ensino fundamental', ['ciência', 'ensino', 'fundamental']],
    ['tecnologia assistiva na escola', ['tecnologia', 'assistiva', 'escola']],
  ])('%s', (busca, esperado) => {
    const { termos } = derivarTermosExternos(busca);
    // a forma canônica é a da lista (singular/ com acento): compara pelo conjunto, sem depender da ordem de plurais
    expect(termos.map((t) => t.normalize('NFD').replace(/\p{M}/gu, ''))).toEqual(esperado.map((t) => t.normalize('NFD').replace(/\p{M}/gu, '')));
  });

  it('aceita sem acento, maiúsculas e plural', () => {
    expect(derivarTermosExternos('FRACOES e Equacoes').termos).toEqual(['fração', 'equação']);
    expect(palavraPermitida('Animais')).toBe('animal');
    expect(palavraPermitida('jovens')).toBeUndefined();
  });

  it('descarta nomes, escolas, turmas, números e palavras desconhecidas, só contando', () => {
    const r = derivarTermosExternos('atividade de frações para o João Pedro da Escola Machado de Assis turma 6B 2024');
    expect(r.termos).toEqual(['atividade', 'fração', 'escola']);
    expect(r.termos.join(' ')).not.toMatch(/jo[aã]o|pedro|machado|assis|6b|2024/i);
    expect(r.naoEnviados).toBeGreaterThanOrEqual(5);
  });

  it('nunca devolve e-mail, telefone, CPF, UUID ou URL', () => {
    for (const t of ['ana@escola.exemplo frações', '(11) 91234-5678 decimal', '529.982.247-25 área', '123e4567-e89b-12d3-a456-426614174000 reta', 'https://x.exemplo/a?b=1 ângulo']) {
      const { termos } = derivarTermosExternos(t);
      expect(termos.join(' ')).toMatch(/^[\p{L} ]*$/u);
      expect(termos.join(' ')).not.toMatch(/@|\d|http|exemplo|escola\.|\./);
    }
  });

  it(`limita a ${MAXIMO_DE_TERMOS} termos sem repetição`, () => {
    const r = derivarTermosExternos('fração fração decimal ângulo área reta função gráfico tabela média mediana probabilidade');
    expect(r.termos).toHaveLength(MAXIMO_DE_TERMOS);
    expect(new Set(r.termos).size).toBe(r.termos.length);
    expect(r.naoEnviados).toBeGreaterThan(0);
  });

  it('palavras de saúde gerais não estão na lista', () => {
    for (const p of ['saúde', 'doença', 'remédio', 'laudo', 'diagnóstico', 'ritalina', 'medicação', 'hospital', 'sintoma']) expect(palavraPermitida(p), p).toBeUndefined();
  });
});

describe('bloqueioDeContexto e preverFonteExterna', () => {
  it.each([
    'atividade para meu aluno com dificuldade',
    'minha filha tem dificuldade em frações',
    'para a minha turma de frações',
    'aluno meu precisa de reforço',
    'turma 6B frações',
    'atividade para o 6ºB',
    'criança de 8 anos de idade com dificuldade em leitura',
    'aluno de 9 anos frações',
    'matrícula do aluno',
    'o aluno chamado Pedro precisa de atividade',
  ])('bloqueia contexto pessoal: %s', (busca) => {
    expect(bloqueioDeContexto(busca)).toBe('contexto_pessoal');
    expect(preverFonteExterna(busca)).toMatchObject({ disponivel: false, termos: [], bloqueio: 'contexto_pessoal' });
  });

  it.each([
    'frações e porcentagens no 6º ano',
    'estratégias inclusivas para TDAH em sala de aula',
    'ensino de matemática para estudantes autistas',
    'atividades para alunos com dislexia',
    'de 1 a 5 anos educação infantil',
  ])('não bloqueia tema de estudo: %s', (busca) => {
    expect(bloqueioDeContexto(busca)).toBeNull();
    expect(preverFonteExterna(busca).disponivel).toBe(true);
  });

  it('nome provável bloqueia; palavra conhecida com inicial maiúscula não', () => {
    expect(preverFonteExterna('atividades de frações para o João')).toMatchObject({ disponivel: false, bloqueio: 'nome_provavel', termos: [] });
    expect(preverFonteExterna('leitura com Maria Souza')).toMatchObject({ disponivel: false, bloqueio: 'nome_provavel' });
    expect(preverFonteExterna('regiões do Brasil').disponivel).toBe(true);
    expect(preverFonteExterna('teorema de Pitágoras').disponivel).toBe(true);
    expect(preverFonteExterna('Idade Média e feudalismo').disponivel).toBe(true);
  });

  it('sem nenhuma palavra permitida: termos_insuficientes', () => {
    expect(preverFonteExterna('xyz qwerty')).toMatchObject({ disponivel: false, bloqueio: 'termos_insuficientes', termos: [] });
  });

  it('a prévia nunca devolve o texto digitado, só a contagem', () => {
    const p = preverFonteExterna('frações zzzsegredozzz');
    expect(JSON.stringify(p)).not.toContain('zzzsegredozzz');
    expect(p.naoEnviados).toBe(1);
  });
});

describe('filtro de saúde de uma pessoa (categoria saude)', () => {
  it.each([
    'meu aluno com TDAH precisa de atividade',
    'minha filha autista e leitura',
    'o aluno que tem dislexia e frações',
    'aluno diagnosticado com TEA',
    'laudo do aluno para adaptação',
    'prontuário médico da criança',
    'CID F84 atividade',
    'cid-10 f90 adaptação',
    'aluno medicado com ritalina',
    'ele tem epilepsia e precisa de atividade',
    'receita médica do aluno',
    'atestado médico leitura',
    'AÇÃO PARA O ALUNO TOMANDO RISPERIDONA',
    'minha aluna com depressão e matemática',
    'nosso estudante surdo precisa de material',
  ])('recusa: %s', (busca) => {
    const v = analisarDadosPessoais(busca);
    expect(v.recusa?.categoria, busca).toBe('saude');
    expect(v.recusa?.orientacao).toContain('informação de saúde de uma pessoa');
    expect(v.recusa?.orientacao).not.toMatch(/TDAH|ritalina|risperidona|F84/i); // a orientação cita só a categoria, nunca o trecho
  });

  it.each([
    'estratégias inclusivas para TDAH em sala de aula',
    'ensino de matemática para estudantes autistas',
    'atividades para alunos com dislexia',
    'alfabetização e dislexia',
    'avaliação diagnóstica de leitura',
    'tratamento de água',
    'saúde e alimentação saudável no ensino fundamental',
    'síndrome de Down e inclusão escolar',
    'adaptação curricular para deficiência intelectual',
    'tecnologia assistiva na escola',
    'o diagnóstico da aprendizagem',
    'cidade e campo',
    'cid é um nome de rio',
    'insulina e açúcar no corpo humano',
  ])('não recusa tema de estudo: %s', (busca) => {
    expect(analisarDadosPessoais(busca).recusa, busca).toBeNull();
  });

  it('categorias antigas continuam com a mesma precedência (e-mail antes de saúde)', () => {
    expect(analisarDadosPessoais('laudo ana@escola.exemplo').recusa?.categoria).toBe('email');
  });
});
