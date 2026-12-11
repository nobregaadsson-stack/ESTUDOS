import { writeFileSync } from "node:fs";
import q from "./dados/questoes-cp-ineditas.mjs";
const c = q.filter((x) => x[3] === "C").length;
let md = `# 100 assertivas inéditas — Direito Penal (CP) e jurisprudência (padrão Certo/Errado)\n\n`;
md += `> Material **elaborado para estudo**, não são questões reais de concurso nem reproduzem prova de banca. Os dispositivos foram conferidos com o texto do Código Penal cadastrado na plataforma (inclui alterações recentes); as súmulas citadas devem ser conferidas no portal do tribunal antes de uso em prova. Distribuição: ${c} Certo / ${q.length - c} Errado.\n\n---\n\n`;
q.forEach((x, i) => {
  md += `### Questão ${i + 1}\n*${x[0]} — ${x[1]}*\n\n${x[4]}\n\n**Gabarito:** ${x[3] === "C" ? "Certo" : "Errado"}\n\n**Comentário:** ${x[5]}\n\n*Técnica empregada: ${x[2]}.*\n\n---\n\n`;
});
writeFileSync("docs/100-assertivas-cp-jurisprudencia.md", md);
console.log(q.length, c);
