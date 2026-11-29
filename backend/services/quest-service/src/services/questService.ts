import { prisma } from "../lib/prisma.js";

export interface QuestOption {
  letter: string;
  text: string;
}

export interface QuestInput {
  statement: string;
  options: QuestOption[];
  correctOption: string;
  area?: string | null;
  source?: string | null;
}

interface Actor {
  id: string;
  role: string;
}

export class QuestService {
  static async importEnemQuestions(year: string = "2022") {
    const API_URL = `https://api.enem.dev/v1/exams/${year}/questions`;

    console.log(`[ENEM IMPORT] Iniciando importação do ano ${year}`);
    console.log(`[ENEM IMPORT] URL: ${API_URL}`);

    const response = await fetch(API_URL);

    if (!response.ok) {
      const errorBody = await response.text();

      console.error("[ENEM IMPORT] Erro na API externa:", {
        status: response.status,
        body: errorBody,
      });

      throw new Error(
        `Falha ao buscar questões da API enem.dev. Status: ${response.status}`
      );
    }

    const data = await response.json();

    // A API retorna as questões dentro da propriedade "questions"
    const questionsArray = Array.isArray(data)
      ? data
      : data?.questions;

    if (!Array.isArray(questionsArray)) {
      console.error("[ENEM IMPORT] Estrutura inesperada da API:", data);

      throw new Error(
        "A API enem.dev retornou uma estrutura de dados inválida."
      );
    }

    if (questionsArray.length === 0) {
      throw new Error(
        `Nenhuma questão encontrada para o ano ${year}.`
      );
    }

    console.log(
      `[ENEM IMPORT] ${questionsArray.length} questões recebidas`
    );

    // Normaliza os dados recebidos da API
    const questsToInsert = questionsArray.flatMap((item: any) => {
  const statement = [
    item.context,
    item.title,
  ]
    .filter((value: any) => typeof value === "string" && value.trim())
    .join("\n\n");

  const alternatives = Array.isArray(item.alternatives)
    ? item.alternatives
    : [];

  const options: QuestOption[] = alternatives
    .filter(
      (alternative: any) =>
        alternative &&
        typeof alternative.letter === "string" &&
        typeof alternative.text === "string"
    )
    .map((alternative: any) => ({
      letter: alternative.letter,
      text: alternative.text,
    }));

  const correctOption = item.correctAlternative;

  if (
    !statement ||
    options.length === 0 ||
    typeof correctOption !== "string"
  ) {
    console.warn(
      "[ENEM IMPORT] Questão ignorada por dados incompletos:",
      item.index
    );

    return [];
  }

  return [
        {
      statement,
      options: options.map((option) => ({
        letter: option.letter,
        text: option.text,
      })),
      correctOption,
      source: `ENEM ${year}`,
      area: item.discipline ?? "Geral",
    },
  ];
});

      // Busca questões já importadas para este ano.
    const existingQuests = await prisma.quest.findMany({
      where: { source: `ENEM ${year}` },
      select: { statement: true },
    });

    // Evita duplicações tanto no banco quanto na resposta da API.
    const existingStatements = new Set(
      existingQuests.map((quest) => quest.statement)
    );

    const newQuests = questsToInsert.filter((quest) => {
      if (existingStatements.has(quest.statement)) {
        return false;
      }

      existingStatements.add(quest.statement);
      return true;
    });

    const result = await prisma.quest.createMany({
      data: newQuests,
    });

    return {
      year,
      importedCount: result.count,
    };

  }



  static async listQuests(page: number = 1, limit: number = 10) {
    // Calcula quantos registros pular com base na página atual
    const skip = (page - 1) * limit;

    // Executa a busca e a contagem ao mesmo tempo
    const [quests, total] = await prisma.$transaction([
      prisma.quest.findMany({
        skip,
        take: limit,
        orderBy: { createdAt: "desc" }, // Traz as mais recentes primeiro
      }),
      prisma.quest.count(),
    ]);

    return {
      data: quests,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // ---------- Professor / Admin ----------

  static async listByCreator(creatorId: string, page: number = 1, limit: number = 10) {
    const where = { creatorId };

    const [quests, total] = await prisma.$transaction([
      prisma.quest.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: { _count: { select: { answers: true } } },
      }),
      prisma.quest.count({ where }),
    ]);

    return {
      data: quests,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  static async getById(id: string) {
    return prisma.quest.findUnique({
      where: { id },
      include: { _count: { select: { answers: true } } },
    });
  }

  static async createQuest(data: QuestInput, creatorId: string) {
    return prisma.quest.create({
      data: {
        statement: data.statement,
        options: data.options as any,
        correctOption: data.correctOption,
        area: data.area ?? null,
        source: data.source ?? "Autoral",
        creatorId,
      },
    });
  }

  // Professor só altera as próprias questões; admin altera qualquer uma.
  private static async ensureCanEdit(id: string, actor: Actor) {
    const quest = await prisma.quest.findUnique({ where: { id } });

    if (!quest) {
      throw new Error("Questão não encontrada.");
    }

    if (actor.role !== "ADMIN" && quest.creatorId !== actor.id) {
      throw new Error("Sem permissão para alterar esta questão.");
    }

    return quest;
  }

  static async updateQuest(id: string, data: Partial<QuestInput>, actor: Actor) {
    await QuestService.ensureCanEdit(id, actor);

    return prisma.quest.update({
      where: { id },
      data: {
        ...(data.statement !== undefined ? { statement: data.statement } : {}),
        ...(data.options !== undefined ? { options: data.options as any } : {}),
        ...(data.correctOption !== undefined ? { correctOption: data.correctOption } : {}),
        ...(data.area !== undefined ? { area: data.area } : {}),
        ...(data.source !== undefined ? { source: data.source } : {}),
      },
    });
  }

  static async deleteQuest(id: string, actor: Actor) {
    await QuestService.ensureCanEdit(id, actor);

    // As respostas dependem da questão (chave estrangeira), então saem primeiro.
    const [deletedAnswers] = await prisma.$transaction([
      prisma.answer.deleteMany({ where: { questId: id } }),
      prisma.quest.delete({ where: { id } }),
    ]);

    return { deletedAnswers: deletedAnswers.count };
  }

  static async getStats() {
    const [total, authored, byArea, bySource] = await prisma.$transaction([
      prisma.quest.count(),
      prisma.quest.count({ where: { creatorId: { not: null } } }),
      prisma.quest.groupBy({ by: ["area"], _count: { _all: true }, orderBy: { area: "asc" } }),
      prisma.quest.groupBy({ by: ["source"], _count: { _all: true }, orderBy: { source: "asc" } }),
    ]);

    return {
      total,
      authored,
      imported: total - authored,
      byArea: byArea.map((g: any) => ({ area: g.area ?? "Sem área", count: g._count._all })),
      bySource: bySource.map((g: any) => ({ source: g.source ?? "Sem fonte", count: g._count._all })),
    };
  }
}
