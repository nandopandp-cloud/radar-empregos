import { describe, expect, it } from "vitest";
import { checkProfileText, detectSections, renderProvenance } from "@/lib/linkedin/input-check";

const filler = "Atuei liderando times multidisciplinares de design e produto, estruturando processos e métricas. ".repeat(6);

const linkedinExport = `Contato
www.linkedin.com/in/exemplo (LinkedIn)
Principais competências
Gestão de produtos
Liderança de equipe
Fernando Exemplo
Head de Produto e Experiência
Rio de Janeiro, Brasil
Resumo
${filler}
Experiência
Empresa X
Head de Produto e Experiência
agosto de 2022 - Present (4 anos)
${filler}
Formação acadêmica
Instituto Y`;

const pagePaste = `Sobre
${filler}
Experiência
Head de Produto e Experiência
Jovens Gênios · Tempo integral
Licenças e certificações (10)
Curso de Liderança em Design`;

describe("checkProfileText", () => {
  it("rejects a cover page / image-only PDF, reporting what was read", () => {
    const r = checkProfileText("Criando soluções centradas no usuário\n\nque conectam estratégia, design e tecnologia\nVISUALIZAR CV", "pdf");
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/apenas \d+ caracteres/);
    expect(r.reason).toMatch(/Salvar como PDF/);
  });

  it("rejects long text without profile sections (e.g. a portfolio)", () => {
    const r = checkProfileText(`Meu portfólio\n${filler}\nProjetos selecionados\n${filler}`, "pdf");
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/não tem as seções/);
  });

  it("accepts LinkedIn's PDF export and a copied profile page", () => {
    const pdf = checkProfileText(linkedinExport, "pdf");
    expect(pdf.ok).toBe(true);
    expect(pdf.sections).toEqual(expect.arrayContaining(["experience", "about", "skills", "education", "contact"]));
    const paste = checkProfileText(pagePaste, "paste");
    expect(paste.ok).toBe(true);
    expect(paste.sections).toEqual(expect.arrayContaining(["experience", "about", "certifications"]));
  });

  it("accepts English exports", () => {
    expect(detectSections(`Summary\n${filler}\nExperience\nAcme`)).toEqual(expect.arrayContaining(["about", "experience"]));
  });

  it("does not treat words inside sentences as headings", () => {
    expect(detectSections(`Tenho experiência em produto e falo sobre liderança.\n${filler}`)).toEqual([]);
  });

  it("only requires length for resumes", () => {
    expect(checkProfileText(filler, "resume").ok).toBe(true);
  });
});

describe("renderProvenance", () => {
  it("tells the model how much was read and not to claim emptiness", () => {
    const p = renderProvenance("pdf", "Texto curto");
    expect(p).toContain("Texto analisado: 11 caracteres");
    expect(p).toContain("não encontrada no material enviado");
  });
});
