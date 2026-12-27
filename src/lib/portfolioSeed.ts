import type { HseCompetencyId, PortfolioEntry } from "./types";
import { addDays, toLocalDateKey } from "./date";

export const HSE_COMPETENCIES: Array<{
  id: HseCompetencyId;
  shortLabel: string;
  title: string;
  description: string;
  color: string;
}> = [
  {
    id: "C1",
    shortLabel: "C1 · Risques",
    title: "Évaluer les risques professionnels et environnementaux",
    description:
      "Identifier les dangers, mesurer les expositions et hiérarchiser les risques (DUERP, analyse environnementale).",
    color: "#007AFF",
  },
  {
    id: "C2",
    shortLabel: "C2 · Prévention",
    title: "Prévenir les risques et concevoir la protection",
    description:
      "Proposer des mesures techniques, organisationnelles et humaines adaptées (L4121-2, EPI/EPC).",
    color: "#34C759",
  },
  {
    id: "C3",
    shortLabel: "C3 · Urgence",
    title: "Gérer les situations d'urgence et de crise",
    description:
      "Organiser les secours, les moyens incendie, l'évacuation et les plans d'intervention.",
    color: "#FF3B30",
  },
  {
    id: "C4",
    shortLabel: "C4 · Animation",
    title: "Animer et communiquer la démarche HSE",
    description:
      "Former, sensibiliser les équipes, animer les causeries sécurité et accompagner le changement.",
    color: "#AF52DE",
  },
  {
    id: "C5",
    shortLabel: "C5 · Réglementation",
    title: "Assurer la veille et la conformité réglementaire",
    description:
      "Appliquer le Code du travail, le règlement CLP, les normes ISO et préparer les audits.",
    color: "#FF9500",
  },
];

export function createSamplePortfolioEntries(
  now: Date = new Date()
): PortfolioEntry[] {
  const today = toLocalDateKey(now);
  const iso = now.toISOString();

  return [
    {
      id: "port-sae101-duerp",
      title: "SAÉ 1.01 — Évaluation des risques d'un atelier de maintenance",
      category: "SAÉ",
      semester: "S1",
      date: addDays(today, -3),
      competencies: ["C1", "C2", "C5"],
      situation:
        "Analyse en équipe de l'unité de travail « Atelier maintenance » dans le cadre de la SAÉ 1.01 à l'IUT Lyon 2.",
      actions:
        "Repérage des situations dangereuses (bruit, produits chimiques, manutention), cotation Gravité × Fréquence et rédaction de 3 fiches d'actions de prévention.",
      results:
        "Grille DUERP structurée et présentée à l'oral avec proposition d'aspiration à la source et de stockage sur bac de rétention.",
      proofDocName: "annales-droit-sst-s1.pdf",
      createdAt: iso,
      updatedAt: iso,
    },
    {
      id: "port-tp-chimie-fds",
      title: "Projet Labo — Lecture FDS & prévention du risque chimique (HCl 37 %)",
      category: "Projet",
      semester: "S1",
      date: addDays(today, -8),
      competencies: ["C1", "C2", "C5"],
      situation:
        "Manipulation de solutions acides corrosives en TP de chimie nécessitant une préparation sécurité préalable.",
      actions:
        "Extraction des rubriques 2, 7, 8 et 11 de la FDS, vérification des pictogrammes CLP (SGH05/SGH07) et définition du protocole de dilution sous sorbonne.",
      results:
        "Fiche réflexe validée sans erreur et réutilisée par le binôme pendant toute la séance pratique.",
      proofDocName: "memo-fds-clp-hcl.pdf",
      createdAt: iso,
      updatedAt: iso,
    },
    {
      id: "port-atelier-incendie",
      title: "Mise en situation — Choix des extincteurs & évacuation",
      category: "Projet",
      semester: "S1",
      date: addDays(today, -14),
      competencies: ["C3", "C4"],
      situation:
        "Exercice pratique R1.07 portant sur la classification des feux (A, B, C, D, F) et la conduite à tenir en début d'incendie.",
      actions:
        "Réalisation d'un mémo visuel par classe de feu et animation d'un briefing de 5 min sur le rôle des guide-files et serre-files.",
      results:
        "Mémorisation complète des incompatibilités (eau proscrite sur classes D et F) et support visuel archivé dans Ressources.",
      proofDocName: "classes-de-feu-extincteurs.svg",
      createdAt: iso,
      updatedAt: iso,
    },
  ];
}
