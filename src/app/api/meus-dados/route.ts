import { getUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

// Portabilidade de dados (LGPD art. 18, V): exporta tudo o que pertence ao titular.
export async function GET() {
  const u = await getUser();
  if (!u) return new Response("Não autenticado", { status: 401 });
  const id = u.id;
  const [perfil, respostas, leituras, revisoes, cadernos, favoritos, anotacoes, destaques, cardStates, reviewLogs, flashcards, cronogramas, simulados, participacoes, conquistas, estatisticas, notificacoes, materiais, pastas, comentarios, ia] = await Promise.all([
    prisma.perfilEstudo.findUnique({ where: { userId: id } }),
    prisma.resposta.findMany({ where: { userId: id } }),
    prisma.leituraProgresso.findMany({ where: { userId: id } }),
    prisma.revisaoProgramada.findMany({ where: { userId: id } }),
    prisma.caderno.findMany({ where: { userId: id }, include: { questoes: true } }),
    prisma.favorito.findMany({ where: { userId: id } }),
    prisma.anotacao.findMany({ where: { userId: id } }),
    prisma.destaqueUsuario.findMany({ where: { userId: id } }),
    prisma.cardState.findMany({ where: { userId: id } }),
    prisma.reviewLog.findMany({ where: { userId: id } }),
    prisma.flashcard.findMany({ where: { ownerId: id } }),
    prisma.cronograma.findMany({ where: { userId: id }, include: { atividades: true } }),
    prisma.simulado.findMany({ where: { userId: id } }),
    prisma.desafioParticipacao.findMany({ where: { userId: id } }),
    prisma.usuarioConquista.findMany({ where: { userId: id } }),
    prisma.estatisticaDiaria.findMany({ where: { userId: id } }),
    prisma.notificacao.findMany({ where: { userId: id } }),
    prisma.material.findMany({ where: { ownerId: id }, select: { id: true, titulo: true, tipo: true, descricao: true, conteudo: true, createdAt: true } }),
    prisma.pasta.findMany({ where: { userId: id }, include: { materiais: true } }),
    prisma.comentario.findMany({ where: { userId: id } }),
    prisma.iaInteracao.findMany({ where: { userId: id } }),
  ]);
  const [sessoesEstudo, metaEstudo] = await Promise.all([
    prisma.sessaoEstudo.findMany({ where: { userId: id } }).catch(() => []),
    prisma.metaEstudo.findUnique({ where: { userId: id } }).catch(() => null),
  ]);
  const { passwordHash: _omit, ...conta } = u;
  void _omit;
  const dados = { exportadoEm: new Date().toISOString(), conta, perfil, respostas, leituras, revisoes, cadernos, favoritos, anotacoes, destaques, cardStates, reviewLogs, flashcards, cronogramas, simulados, participacoes, conquistas, estatisticas, notificacoes, materiais, pastas, comentarios, interacoesIA: ia, sessoesEstudo, metaEstudo };
  return new Response(JSON.stringify(dados, null, 2), { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="meus-dados-concursos.json"`, "Cache-Control": "no-store" } });
}
