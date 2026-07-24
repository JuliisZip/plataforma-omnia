import type {
  Atividade,
  AtividadeDetalhada,
} from "../types/atividade.types";

export const mockAtividades: Atividade[] = [
  {
    id: "1",
    titulo:
      "Ciclo da água — adaptado para TDAH",
    disciplina: "Ciências",
    nivelEnsino: "Fundamental I",
    tempoEstimadoMinutos: 15,
    atipicidade: "tdah",
    status: "em_analise",
    enviadaEm:
      "2026-07-14T10:00:00.000Z",
  },

  {
    id: "2",
    titulo:
      "Leitura guiada — apoio para dislexia",
    disciplina: "Português",
    nivelEnsino: "Fundamental I",
    tempoEstimadoMinutos: 20,
    atipicidade: "dislexia",
    status: "em_analise",
    enviadaEm:
      "2026-07-12T15:30:00.000Z",
  },

  {
    id: "3",
    titulo: "Frações visuais",
    disciplina: "Matemática",
    nivelEnsino: "Fundamental I",
    tempoEstimadoMinutos: 25,
    atipicidade: "tdah",
    status: "em_analise",
    enviadaEm:
      "2026-07-14T12:00:00.000Z",
  },

  {
    id: "4",
    titulo: "Cores e emoções",
    disciplina: "Artes",
    nivelEnsino: "Fundamental I",
    tempoEstimadoMinutos: 10,
    atipicidade: "tea",
    status: "validada",
    enviadaEm:
      "2026-07-08T11:00:00.000Z",
  },

  {
    id: "5",
    titulo: "Mapa-múndi tátil",
    disciplina: "Geografia",
    nivelEnsino: "Fundamental II",
    tempoEstimadoMinutos: 30,
    atipicidade: "geral",
    status: "rascunho",
    enviadaEm:
      "2026-07-15T09:00:00.000Z",
  },
];

const DETALHES_PADRAO = {
  descricao:
    "Atividade pedagógica inclusiva estruturada em etapas objetivas, com recursos de apoio e orientações para facilitar a participação dos alunos.",

  objetivosAprendizagem: [
    "Compreender os principais conceitos apresentados na atividade.",
    "Estimular a participação e a autonomia durante a execução.",
    "Relacionar o conteúdo estudado a situações do cotidiano.",
  ],

  instrucoesAplicacao: [
    "Apresente o objetivo da atividade de maneira clara e objetiva.",
    "Organize os materiais necessários antes de iniciar.",
    "Explique uma etapa por vez e confirme a compreensão dos alunos.",
    "Acompanhe a execução e ofereça apoio quando necessário.",
    "Finalize retomando os principais aprendizados.",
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
      nome: "Material de apoio.png",
      tipo: "Imagem",
      tamanho: "850 KB",
    },
  ],
};

export const mockAtividadesDetalhadas:
  AtividadeDetalhada[] =
  mockAtividades.map((atividade) => ({
    ...atividade,
    ...DETALHES_PADRAO,

    descricao:
      atividade.id === "1"
        ? "Esta atividade apresenta o ciclo da água por meio de etapas curtas, recursos visuais e momentos de participação. A proposta foi estruturada para reduzir a sobrecarga de informações e favorecer a manutenção da atenção durante o aprendizado."
        : atividade.id === "2"
          ? "Atividade de leitura guiada organizada em blocos menores, com espaçamento ampliado e apoio para a identificação das informações principais do texto."
          : atividade.id === "3"
            ? "Atividade de matemática com representações visuais de frações, utilizando figuras divididas em partes iguais para facilitar a compreensão dos conceitos."
            : atividade.id === "4"
              ? "Atividade artística voltada ao reconhecimento e à expressão das emoções por meio das cores, com apoio visual e instruções objetivas."
              : atividade.id === "5"
                ? "Atividade de geografia que utiliza recursos táteis para apoiar a identificação dos continentes e a compreensão da organização do mapa-múndi."
                : DETALHES_PADRAO.descricao,

    objetivosAprendizagem:
      atividade.id === "1"
        ? [
            "Identificar as principais etapas do ciclo da água.",
            "Compreender os processos de evaporação, condensação e precipitação.",
            "Relacionar o ciclo da água a situações observadas no cotidiano.",
          ]
        : atividade.id === "2"
          ? [
              "Desenvolver a compreensão textual.",
              "Identificar as informações principais do texto.",
              "Estimular maior autonomia durante a leitura.",
            ]
          : atividade.id === "3"
            ? [
                "Reconhecer uma fração como parte de um todo.",
                "Relacionar representações numéricas e visuais.",
                "Comparar frações simples utilizando figuras.",
              ]
            : atividade.id === "4"
              ? [
                  "Identificar diferentes emoções.",
                  "Relacionar cores a sentimentos e experiências.",
                  "Estimular a expressão emocional por meio da arte.",
                ]
              : atividade.id === "5"
                ? [
                    "Identificar os continentes no mapa-múndi.",
                    "Reconhecer diferentes posições e formatos por meio do tato.",
                    "Desenvolver a percepção espacial.",
                  ]
                : DETALHES_PADRAO.objetivosAprendizagem,

    instrucoesAplicacao:
      atividade.id === "1"
        ? [
            "Apresente uma ilustração completa do ciclo da água.",
            "Explique uma etapa por vez, utilizando frases curtas.",
            "Faça uma pequena pausa entre as etapas.",
            "Peça aos alunos que relacionem cada imagem ao processo correspondente.",
            "Finalize retomando a sequência completa do ciclo.",
          ]
        : atividade.id === "2"
          ? [
              "Apresente o texto dividido em pequenos blocos.",
              "Realize a leitura de cada trecho separadamente.",
              "Destaque somente as palavras essenciais.",
              "Faça perguntas breves após cada parte.",
              "Permita tempo adicional quando necessário.",
            ]
          : atividade.id === "3"
            ? [
                "Apresente figuras divididas em partes iguais.",
                "Explique a relação entre o número de partes e a fração.",
                "Peça aos alunos que identifiquem as partes destacadas.",
                "Compare duas representações visuais.",
                "Finalize com uma atividade curta de associação.",
              ]
            : atividade.id === "4"
              ? [
                  "Apresente cartões com diferentes cores.",
                  "Converse brevemente sobre as emoções relacionadas a cada cor.",
                  "Peça aos alunos que escolham uma cor para representar como se sentem.",
                  "Permita que expressem a resposta por fala, desenho ou seleção visual.",
                  "Finalize reforçando que todas as emoções podem ser comunicadas.",
                ]
              : atividade.id === "5"
                ? [
                    "Disponibilize o mapa tátil em uma superfície estável.",
                    "Apresente os continentes de forma gradual.",
                    "Permita a exploração tátil livre antes das perguntas.",
                    "Oriente a identificação de cada região.",
                    "Finalize retomando a posição dos continentes.",
                  ]
                : DETALHES_PADRAO.instrucoesAplicacao,

    anexos:
      atividade.id === "5"
        ? [
            {
              id: "anexo-mapa-1",
              nome:
                "Guia do mapa tátil.pdf",
              tipo: "PDF",
              tamanho: "980 KB",
            },
          ]
        : DETALHES_PADRAO.anexos,

    validadaPor:
      atividade.status === "validada"
        ? "Equipe de Curadoria Omnia"
        : undefined,

    validadaEm:
      atividade.status === "validada"
        ? "2026-07-08T14:00:00.000Z"
        : undefined,
  }));