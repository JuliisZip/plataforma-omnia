import type {
  Atividade,
  AtividadeDetalhada,
} from "../types/atividade.types";

export const mockAtividades: Atividade[] = [
  {
    id: "1",
    titulo: "Ciclo da água — adaptado para TDAH",
    disciplina: "Ciências",
    nivelEnsino: "Fundamental I",
    tempoEstimadoMinutos: 15,
    atipicidade: "tdah",
    status: "em_analise",
    enviadaEm: "2026-07-14T13:30:00.000Z",
  },
  {
    id: "2",
    titulo: "Leitura guiada — apoio para dislexia",
    disciplina: "Português",
    nivelEnsino: "Fundamental I",
    tempoEstimadoMinutos: 20,
    atipicidade: "dislexia",
    status: "em_analise",
    enviadaEm: "2026-07-12T15:00:00.000Z",
  },
  {
    id: "3",
    titulo: "Frações visuais",
    disciplina: "Matemática",
    nivelEnsino: "Fundamental I",
    tempoEstimadoMinutos: 25,
    atipicidade: "tdah",
    status: "ajustes_solicitados",
    enviadaEm: "2026-07-10T14:00:00.000Z",
  },
  {
    id: "4",
    titulo: "Cores e emoções",
    disciplina: "Artes",
    nivelEnsino: "Fundamental I",
    tempoEstimadoMinutos: 10,
    atipicidade: "tea",
    status: "validada",
    enviadaEm: "2026-07-07T11:20:00.000Z",
  },
  {
    id: "5",
    titulo: "Mapa-múndi tátil",
    disciplina: "Geografia",
    nivelEnsino: "Fundamental II",
    tempoEstimadoMinutos: 30,
    atipicidade: "geral",
    status: "rascunho",
    enviadaEm: "2026-07-05T09:00:00.000Z",
  },
];

const DETALHES_PADRAO = {
  descricao:
    "Atividade pedagógica adaptada para oferecer uma experiência de aprendizagem mais acessível, organizada e previsível para os estudantes.",

  objetivosAprendizagem: [
    "Compreender os principais conceitos apresentados na atividade.",
    "Participar ativamente da proposta utilizando diferentes formas de aprendizagem.",
    "Desenvolver autonomia durante a execução das etapas.",
  ],

  instrucoesAplicacao: [
    "Apresente o objetivo da atividade antes de iniciar.",
    "Explique cada etapa utilizando instruções curtas e objetivas.",
    "Permita que os alunos realizem pausas quando necessário.",
    "Ao final, reserve alguns minutos para feedback e discussão.",
  ],

  anexos: [
    {
      id: "anexo-1",
      nome: "Guia de aplicação.pdf",
      tipo: "PDF",
      tamanho: "1,2 MB",
    },
    {
      id: "anexo-2",
      nome: "Material de apoio.pdf",
      tipo: "PDF",
      tamanho: "860 KB",
    },
  ],
};

export const mockAtividadesDetalhadas: AtividadeDetalhada[] =
  mockAtividades.map((atividade) => ({
    ...atividade,
    ...DETALHES_PADRAO,

    solicitacaoAjuste:
      atividade.status === "ajustes_solicitados"
        ? {
            id: "ajuste-1",

            categorias: [
              "Clareza das instruções",
              "Carga cognitiva",
            ],

            ajustesObrigatorios:
              "As instruções apresentam muitas informações simultaneamente. Divida a segunda etapa em partes menores e utilize comandos mais curtos e objetivos.",

            sugestaoPratica:
              "Apresente uma instrução por vez e inclua uma pausa entre as etapas para que o aluno possa confirmar a conclusão antes de continuar.",

            solicitadoPor:
              "Equipe de Curadoria Omnia",

            solicitadoEm:
              "2026-07-15T14:30:00.000Z",
          }
        : undefined,

    descricao:
      atividade.id === "1"
        ? "Esta atividade apresenta o ciclo da água por meio de etapas curtas, recursos visuais e momentos de participação. A proposta foi estruturada para reduzir a sobrecarga de informações e favorecer a manutenção da atenção durante o aprendizado."
        : DETALHES_PADRAO.descricao,

    validadaPor:
      atividade.status === "validada"
        ? "Equipe de Curadoria Omnia"
        : undefined,

    validadaEm:
      atividade.status === "validada"
        ? "2026-07-08T14:00:00.000Z"
        : undefined,
  }));