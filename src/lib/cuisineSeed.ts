import type { BudgetEntry, GroceryPlanResult, PantryItem } from "./types";
import { toLocalDateKey } from "./date";

export function createSamplePantryItems(now: Date = new Date()): PantryItem[] {
  const iso = now.toISOString();
  return [
    {
      id: "pan-pates",
      name: "Pâtes penne",
      category: "Épicerie",
      quantity: 500,
      unit: "g",
      status: "plein",
      updatedAt: iso,
    },
    {
      id: "pan-riz",
      name: "Riz basmati",
      category: "Épicerie",
      quantity: 350,
      unit: "g",
      status: "plein",
      updatedAt: iso,
    },
    {
      id: "pan-oeufs",
      name: "Œufs plein air",
      category: "Frais",
      quantity: 4,
      unit: "pièces",
      status: "bas",
      updatedAt: iso,
    },
    {
      id: "pan-poulet",
      name: "Escalopes de poulet",
      category: "Frais",
      quantity: 300,
      unit: "g",
      status: "plein",
      updatedAt: iso,
    },
    {
      id: "pan-tomates",
      name: "Coulis de tomate",
      category: "Épicerie",
      quantity: 2,
      unit: "briques",
      status: "plein",
      updatedAt: iso,
    },
    {
      id: "pan-carottes",
      name: "Carottes",
      category: "Légumes & Fruits",
      quantity: 3,
      unit: "pièces",
      status: "bas",
      updatedAt: iso,
    },
    {
      id: "pan-lait",
      name: "Lait demi-écrémé",
      category: "Boissons",
      quantity: 1,
      unit: "L",
      status: "bas",
      updatedAt: iso,
    },
    {
      id: "pan-epinards",
      name: "Épinards hachés",
      category: "Surgelés",
      quantity: 0,
      unit: "g",
      status: "epuise",
      updatedAt: iso,
    },
  ];
}

export function createSampleMealPlan(now: Date = new Date()): GroceryPlanResult {
  return {
    id: "plan-sample-1",
    sourceMode: "photo",
    storeLabel: "Courses semaine (exemple)",
    detectedTotalCostEur: 28.4,
    mode: "demo",
    createdAt: now.toISOString(),
    meals: [
      {
        id: "meal-lun",
        dayLabel: "Lundi",
        title: "Penne au poulet & coulis de tomate basilic",
        prepMinutes: 18,
        calories: 610,
        macros: { proteinG: 39, carbsG: 72, fatG: 16 },
        estimatedCostEur: 3.1,
        ingredients: ["Pâtes penne", "Escalopes de poulet", "Coulis de tomate"],
      },
      {
        id: "meal-mar",
        dayLabel: "Mardi",
        title: "Riz sauté aux œufs et carottes râpées",
        prepMinutes: 15,
        calories: 540,
        macros: { proteinG: 22, carbsG: 74, fatG: 15 },
        estimatedCostEur: 1.95,
        ingredients: ["Riz basmati", "Œufs plein air", "Carottes"],
      },
      {
        id: "meal-mer",
        dayLabel: "Mercredi",
        title: "Omelette complète & salade croquante",
        prepMinutes: 12,
        calories: 465,
        macros: { proteinG: 26, carbsG: 28, fatG: 26 },
        estimatedCostEur: 2.2,
        ingredients: ["Œufs plein air", "Carottes"],
      },
      {
        id: "meal-jeu",
        dayLabel: "Jeudi",
        title: "Bol riz, poulet doré & légumes rôtis",
        prepMinutes: 22,
        calories: 590,
        macros: { proteinG: 41, carbsG: 66, fatG: 14 },
        estimatedCostEur: 3.25,
        ingredients: ["Riz basmati", "Escalopes de poulet", "Carottes"],
      },
      {
        id: "meal-ven",
        dayLabel: "Vendredi",
        title: "Gratin express de penne à la tomate",
        prepMinutes: 20,
        calories: 575,
        macros: { proteinG: 21, carbsG: 78, fatG: 18 },
        estimatedCostEur: 2.1,
        ingredients: ["Pâtes penne", "Coulis de tomate"],
      },
    ],
  };
}

export function createSampleBudgetEntries(
  now: Date = new Date()
): BudgetEntry[] {
  const todayKey = toLocalDateKey(now);
  const month = todayKey.slice(0, 7);
  const iso = now.toISOString();

  return [
    {
      id: "bud-loyer",
      month,
      label: "Loyer studio étudiant (APL déduites)",
      amountEur: 390,
      category: "loyer",
      date: `${month}-02`,
      createdAt: iso,
    },
    {
      id: "bud-tcl",
      month,
      label: "Abonnement TCL Lyon étudiant",
      amountEur: 25,
      category: "transports",
      date: `${month}-03`,
      createdAt: iso,
    },
    {
      id: "bud-courses-1",
      month,
      label: "Courses Lidl (semaine 1)",
      amountEur: 34.8,
      category: "courses",
      date: `${month}-06`,
      autoFromGrocery: true,
      createdAt: iso,
    },
    {
      id: "bud-courses-2",
      month,
      label: "Appoint fruits & frais Carrefour City",
      amountEur: 18.5,
      category: "courses",
      date: `${month}-14`,
      autoFromGrocery: true,
      createdAt: iso,
    },
    {
      id: "bud-sortie",
      month,
      label: "Ciné + café avec la promo HSE",
      amountEur: 21.5,
      category: "sorties",
      date: `${month}-15`,
      createdAt: iso,
    },
  ];
}
