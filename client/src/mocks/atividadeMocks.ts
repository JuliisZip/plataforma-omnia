/*
 * Arquivo responsável por armazenar as atividades simuladas do professor.
 *
 * Essas atividades são utilizadas enquanto o sistema estiver executando com
 * VITE_USE_MOCK=true.
 *
 * As atividades que também aparecem na Fila de Curadoria precisam possuir
 * o mesmo ID neste arquivo. Dessa forma, decisões como aprovação, recusa
 * e solicitação de ajustes podem refletir corretamente em Minhas Atividades.
 */

import type {
  Atividade,
  AtividadeDetalhada,
} from "../types/atividade.types";

/*
 * Lista principal de atividades exibidas em Minhas Atividades.
 */
export const mockAtividades:
  Atividade[] = [
    {
      id: "1",

      titulo:
        "Ciclo da água — adaptado para TDAH",

      disciplina:
        "Ciências",

      nivelEnsino:
        "Fundamental I",

      tempoEstimadoMinutos:
        15,

      atipicidade:
        "tdah",

      status:
        "em_analise",

      enviadaEm:
        "2026-07-14T10:00:00.000Z",
    },

    {
      id: "2",

      titulo:
        "Leitura guiada — apoio para dislexia",

      disciplina:
        "Português",

      nivelEnsino:
        "Fundamental I",

      tempoEstimadoMinutos:
        20,

      atipicidade:
        "dislexia",

      status:
        "em_analise",

      enviadaEm:
        "2026-07-12T15:30:00.000Z",
    },

    {
      id: "3",

      titulo:
        "Frações visuais",

      disciplina:
        "Matemática",

      nivelEnsino:
        "Fundamental I",

      tempoEstimadoMinutos:
        25,

      atipicidade:
        "tdah",

      status:
        "em_analise",

      enviadaEm:
        "2026-07-14T12:00:00.000Z",
    },

    {
      id: "4",

      titulo:
        "Cores e emoções",

      disciplina:
        "Artes",

      nivelEnsino:
        "Fundamental I",

      tempoEstimadoMinutos:
        10,

      atipicidade:
        "tea",

      status:
        "validada",

      enviadaEm:
        "2026-07-08T11:00:00.000Z",
    },

    {
      id: "5",

      titulo:
        "Mapa-múndi tátil",

      disciplina:
        "Geografia",

      nivelEnsino:
        "Fundamental II",

      tempoEstimadoMinutos:
        30,

      atipicidade:
        "geral",

      status:
        "rascunho",

      enviadaEm:
        "2026-07-15T09:00:00.000Z",
    },

    /*
     * Atividade compartilhada com a Fila de Curadoria.
     */
    {
      id: "6",

      titulo:
        "Rotina visual e organização diária",

      disciplina:
        "Projeto de Vida",

      nivelEnsino:
        "Fundamental II",

      tempoEstimadoMinutos:
        20,

      atipicidade:
        "tea",

      status:
        "em_analise",

      enviadaEm:
        "2026-07-21T10:20:00.000Z",
    },

    /*
     * Atividade compartilhada com a Fila de Curadoria.
     */
    {
      id: "7",

      titulo:
        "Sequência lógica com apoio visual",

      disciplina:
        "Matemática",

      nivelEnsino:
        "Fundamental II",

      tempoEstimadoMinutos:
        25,

      atipicidade:
        "tdah",

      status:
        "em_analise",

      enviadaEm:
        "2026-07-20T13:15:00.000Z",
    },
  ];

/*
 * Conteúdo padrão utilizado por atividades que não possuem
 * uma personalização específica nos mocks.
 */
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

      nome:
        "Guia de aplicação.pdf",

      tipo:
        "PDF",

      tamanho:
        "1,2 MB",
    },

    {
      id: "anexo-2",

      nome:
        "Material de apoio.png",

      tipo:
        "Imagem",

      tamanho:
        "850 KB",
    },
  ],
};

/*
 * Retorna a descrição específica de cada atividade.
 */
function getDescricaoAtividade(
  atividadeId: string,
): string {
  if (
    atividadeId === "1"
  ) {
    return "Esta atividade apresenta o ciclo da água por meio de etapas curtas, recursos visuais e momentos de participação. A proposta foi estruturada para reduzir a sobrecarga de informações e favorecer a manutenção da atenção durante o aprendizado.";
  }

  if (
    atividadeId === "2"
  ) {
    return "Atividade de leitura guiada organizada em blocos menores, com espaçamento ampliado e apoio para a identificação das informações principais do texto.";
  }

  if (
    atividadeId === "3"
  ) {
    return "Atividade de matemática com representações visuais de frações, utilizando figuras divididas em partes iguais para facilitar a compreensão dos conceitos.";
  }

  if (
    atividadeId === "4"
  ) {
    return "Atividade artística voltada ao reconhecimento e à expressão das emoções por meio das cores, com apoio visual e instruções objetivas.";
  }

  if (
    atividadeId === "5"
  ) {
    return "Atividade de geografia que utiliza recursos táteis para apoiar a identificação dos continentes e a compreensão da organização do mapa-múndi.";
  }

  if (
    atividadeId === "6"
  ) {
    return "Atividade visual voltada à organização e compreensão de rotinas diárias, utilizando apoio visual permanente e uma sequência previsível de tarefas.";
  }

  if (
    atividadeId === "7"
  ) {
    return "Atividade de matemática baseada na organização de sequências lógicas com suporte visual e divisão gradual das etapas.";
  }

  return DETALHES_PADRAO.descricao;
}

/*
 * Retorna os objetivos específicos de aprendizagem.
 */
function getObjetivosAtividade(
  atividadeId: string,
): string[] {
  if (
    atividadeId === "1"
  ) {
    return [
      "Identificar as principais etapas do ciclo da água.",

      "Compreender os processos de evaporação, condensação e precipitação.",

      "Relacionar o ciclo da água a situações observadas no cotidiano.",
    ];
  }

  if (
    atividadeId === "2"
  ) {
    return [
      "Desenvolver a compreensão textual.",

      "Identificar as informações principais do texto.",

      "Estimular maior autonomia durante a leitura.",
    ];
  }

  if (
    atividadeId === "3"
  ) {
    return [
      "Reconhecer uma fração como parte de um todo.",

      "Relacionar representações numéricas e visuais.",

      "Comparar frações simples utilizando figuras.",
    ];
  }

  if (
    atividadeId === "4"
  ) {
    return [
      "Identificar diferentes emoções.",

      "Relacionar cores a sentimentos e experiências.",

      "Estimular a expressão emocional por meio da arte.",
    ];
  }

  if (
    atividadeId === "5"
  ) {
    return [
      "Identificar os continentes no mapa-múndi.",

      "Reconhecer diferentes posições e formatos por meio do tato.",

      "Desenvolver a percepção espacial.",
    ];
  }

  if (
    atividadeId === "6"
  ) {
    return [
      "Reconhecer etapas de uma rotina.",

      "Organizar tarefas em sequência.",

      "Promover maior previsibilidade das atividades.",
    ];
  }

  if (
    atividadeId === "7"
  ) {
    return [
      "Identificar padrões.",

      "Organizar elementos em sequência lógica.",

      "Desenvolver raciocínio lógico.",
    ];
  }

  return (
    DETALHES_PADRAO
      .objetivosAprendizagem
  );
}

/*
 * Retorna as instruções específicas de aplicação.
 */
function getInstrucoesAtividade(
  atividadeId: string,
): string[] {
  if (
    atividadeId === "1"
  ) {
    return [
      "Apresente uma ilustração completa do ciclo da água.",

      "Explique uma etapa por vez, utilizando frases curtas.",

      "Faça uma pequena pausa entre as etapas.",

      "Peça aos alunos que relacionem cada imagem ao processo correspondente.",

      "Finalize retomando a sequência completa do ciclo.",
    ];
  }

  if (
    atividadeId === "2"
  ) {
    return [
      "Apresente o texto dividido em pequenos blocos.",

      "Realize a leitura de cada trecho separadamente.",

      "Destaque somente as palavras essenciais.",

      "Faça perguntas breves após cada parte.",

      "Permita tempo adicional quando necessário.",
    ];
  }

  if (
    atividadeId === "3"
  ) {
    return [
      "Apresente figuras divididas em partes iguais.",

      "Explique a relação entre o número de partes e a fração.",

      "Peça aos alunos que identifiquem as partes destacadas.",

      "Compare duas representações visuais.",

      "Finalize com uma atividade curta de associação.",
    ];
  }

  if (
    atividadeId === "4"
  ) {
    return [
      "Apresente cartões com diferentes cores.",

      "Converse brevemente sobre as emoções relacionadas a cada cor.",

      "Peça aos alunos que escolham uma cor para representar como se sentem.",

      "Permita que expressem a resposta por fala, desenho ou seleção visual.",

      "Finalize reforçando que todas as emoções podem ser comunicadas.",
    ];
  }

  if (
    atividadeId === "5"
  ) {
    return [
      "Disponibilize o mapa tátil em uma superfície estável.",

      "Apresente os continentes de forma gradual.",

      "Permita a exploração tátil livre antes das perguntas.",

      "Oriente a identificação de cada região.",

      "Finalize retomando a posição dos continentes.",
    ];
  }

  if (
    atividadeId === "6"
  ) {
    return [
      "Apresente as imagens disponíveis.",

      "Solicite a organização das etapas da rotina.",

      "Permita que os alunos reorganizem visualmente as tarefas.",

      "Converse sobre possíveis mudanças de rotina.",

      "Finalize retomando a sequência construída.",
    ];
  }

  if (
    atividadeId === "7"
  ) {
    return [
      "Apresente os elementos disponíveis na sequência.",

      "Solicite a identificação do padrão apresentado.",

      "Permita a reorganização visual dos itens.",

      "Apresente novas sequências gradualmente.",

      "Finalize retomando o padrão identificado.",
    ];
  }

  return (
    DETALHES_PADRAO
      .instrucoesAplicacao
  );
}

/*
 * Retorna os anexos específicos de cada atividade.
 */
function getAnexosAtividade(
  atividadeId: string,
) {
  if (
    atividadeId === "5"
  ) {
    return [
      {
        id:
          "anexo-mapa-1",

        nome:
          "Guia do mapa tátil.pdf",

        tipo:
          "PDF",

        tamanho:
          "980 KB",
      },
    ];
  }

  if (
    atividadeId === "6" ||
    atividadeId === "7"
  ) {
    return [];
  }

  return (
    DETALHES_PADRAO.anexos
  );
}

/*
 * Lista detalhada utilizada nas páginas de detalhes,
 * correção e aplicação das atividades.
 */
export const mockAtividadesDetalhadas:
  AtividadeDetalhada[] =
  mockAtividades.map(
    (atividade) => ({
      ...atividade,

      descricao:
        getDescricaoAtividade(
          atividade.id,
        ),

      objetivosAprendizagem:
        getObjetivosAtividade(
          atividade.id,
        ),

      instrucoesAplicacao:
        getInstrucoesAtividade(
          atividade.id,
        ),

      anexos:
        getAnexosAtividade(
          atividade.id,
        ),

      validadaPor:
        atividade.status ===
        "validada"
          ? "Equipe de Curadoria Omnia"
          : undefined,

      validadaEm:
        atividade.status ===
        "validada"
          ? "2026-07-08T14:00:00.000Z"
          : undefined,
    }),
  );