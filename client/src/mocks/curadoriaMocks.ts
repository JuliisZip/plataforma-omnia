import type {
  AtividadeRevisaoCuradoria,
  ItemFilaCuradoria,
} from "../types/curadoria.types";

export const mockFilaCuradoria:
  ItemFilaCuradoria[] = [
    {
      id: "curadoria-1",
      atividadeId: "1",
      titulo:
        "Ciclo da água — adaptado para TDAH",
      professorNome: "Ana Martins",
      disciplina: "Ciências",
      atipicidade: "tdah",
      enviadoEm:
        "2026-07-23T14:30:00.000Z",
      quantidadeReenvios: 0,
    },

    {
      id: "curadoria-2",
      atividadeId: "2",
      titulo:
        "Leitura guiada — apoio para dislexia",
      professorNome: "Carlos Mendes",
      disciplina: "Português",
      atipicidade: "dislexia",
      enviadoEm:
        "2026-07-22T16:00:00.000Z",
      quantidadeReenvios: 0,
    },

    {
      id: "curadoria-3",
      atividadeId: "6",
      titulo:
        "Rotina visual e organização diária",
      professorNome: "Fernanda Alves",
      disciplina: "Projeto de Vida",
      atipicidade: "tea",
      enviadoEm:
        "2026-07-21T10:20:00.000Z",
      quantidadeReenvios: 0,
    },

    {
      id: "curadoria-4",
      atividadeId: "7",
      titulo:
        "Sequência lógica com apoio visual",
      professorNome: "Marcos Ribeiro",
      disciplina: "Matemática",
      atipicidade: "tdah",
      enviadoEm:
        "2026-07-20T13:15:00.000Z",
      quantidadeReenvios: 0,
    },
  ];

export const mockAtividadesRevisao:
  AtividadeRevisaoCuradoria[] = [
    {
      ...mockFilaCuradoria[0],

      nivelEnsino:
        "Fundamental I",

      tempoEstimadoMinutos: 15,

      descricao:
        "Atividade sobre o ciclo da água estruturada em etapas curtas e apoiada por recursos visuais para favorecer a manutenção da atenção.",

      objetivosAprendizagem: [
        "Identificar as principais etapas do ciclo da água.",
        "Compreender os processos de evaporação, condensação e precipitação.",
        "Relacionar o conteúdo a situações observadas no cotidiano.",
      ],

      instrucoesAplicacao: [
        "Apresentar o conteúdo visualmente antes de iniciar a atividade.",
        "Explicar uma etapa do ciclo da água por vez.",
        "Realizar pequenas pausas entre as etapas.",
        "Finalizar com uma atividade breve de associação.",
      ],

      adaptacoesPropostas: [
        "Instruções divididas em blocos curtos.",
        "Uso de recursos visuais para apoiar a compreensão.",
        "Redução de estímulos simultâneos.",
        "Possibilidade de pausas durante a execução.",
      ],

      anexos: [
        {
          id: "anexo-curadoria-1",
          nome:
            "Guia de aplicação.pdf",
          tipo: "PDF",
          tamanho: "1,2 MB",
        },
      ],

      observacoesProfessor:
        "A atividade foi adaptada para uma turma com diferentes níveis de atenção. Sugiro avaliar especialmente o número de etapas.",
    },

    {
      ...mockFilaCuradoria[1],

      nivelEnsino:
        "Fundamental I",

      tempoEstimadoMinutos: 20,

      descricao:
        "Atividade de leitura guiada com organização visual e apoio à identificação progressiva das informações principais do texto.",

      objetivosAprendizagem: [
        "Desenvolver compreensão textual.",
        "Identificar informações principais.",
        "Estimular autonomia durante a leitura.",
      ],

      instrucoesAplicacao: [
        "Apresentar o texto em blocos menores.",
        "Realizar a leitura de cada trecho separadamente.",
        "Permitir tempo adicional quando necessário.",
      ],

      adaptacoesPropostas: [
        "Textos divididos em blocos curtos.",
        "Maior espaçamento entre linhas.",
        "Destaques visuais moderados.",
      ],

      anexos: [],

      observacoesProfessor:
        "Gostaria de validar se a quantidade de informação apresentada em cada etapa está adequada.",
    },

    {
      ...mockFilaCuradoria[2],

      nivelEnsino:
        "Fundamental II",

      tempoEstimadoMinutos: 20,

      descricao:
        "Atividade visual voltada à organização e compreensão de rotinas diárias.",

      objetivosAprendizagem: [
        "Reconhecer etapas de uma rotina.",
        "Organizar tarefas em sequência.",
        "Promover maior previsibilidade das atividades.",
      ],

      instrucoesAplicacao: [
        "Apresentar as imagens disponíveis.",
        "Solicitar a organização das etapas.",
        "Conversar sobre possíveis mudanças de rotina.",
      ],

      adaptacoesPropostas: [
        "Apoio visual permanente.",
        "Sequência previsível.",
        "Instruções objetivas.",
      ],

      anexos: [],

      observacoesProfessor:
        "A proposta será utilizada inicialmente em pequenos grupos.",
    },

    {
      ...mockFilaCuradoria[3],

      nivelEnsino:
        "Fundamental II",

      tempoEstimadoMinutos: 25,

      descricao:
        "Atividade de matemática baseada na organização de sequências com suporte visual.",

      objetivosAprendizagem: [
        "Identificar padrões.",
        "Organizar elementos em sequência lógica.",
        "Desenvolver raciocínio lógico.",
      ],

      instrucoesAplicacao: [
        "Apresentar os elementos da sequência.",
        "Solicitar a identificação do padrão.",
        "Permitir a reorganização visual dos itens.",
      ],

      adaptacoesPropostas: [
        "Divisão da tarefa em etapas.",
        "Apoio visual.",
        "Redução de informações simultâneas.",
      ],

      anexos: [],

      observacoesProfessor:
        "A atividade foi planejada para permitir execução gradual.",
    },
  ];