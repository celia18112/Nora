function sanitizePdfText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .replace(/[^\x20-\x7E]/g, " ");
}

function wrapLine(text: string, maxChars = 84): string[] {
  const clean = text.trim();
  if (!clean) return [""];
  if (clean.length <= maxChars) return [clean];

  const words = clean.split(/\s+/);
  const out: string[] = [];
  let current = "";
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ` ${w}`;
    } else {
      out.push(current);
      current = w;
    }
  }
  if (current) out.push(current);
  return out;
}

/**
 * Builds a clean multi-page A4 PDF Blob offline with zero external dependencies.
 * Lines starting with "## " are rendered as bold section headings.
 */
export function buildSimplePdfBlob(
  title: string,
  subtitle: string,
  rawLines: string[],
  footerText = "HSE Lyon 2 - Document hors-ligne stocke dans IndexedDB"
): Blob {
  const safeTitle = sanitizePdfText(title).slice(0, 72);
  const safeSubtitle = sanitizePdfText(subtitle).slice(0, 90);
  const safeFooter = sanitizePdfText(footerText).slice(0, 95);

  const expanded: Array<{ text: string; heading: boolean }> = [];
  for (const raw of rawLines) {
    if (raw.startsWith("## ")) {
      expanded.push({ text: "", heading: false });
      for (const wrapped of wrapLine(raw.slice(3), 72)) {
        expanded.push({ text: wrapped, heading: true });
      }
    } else if (raw === "") {
      expanded.push({ text: "", heading: false });
    } else {
      for (const wrapped of wrapLine(raw, 84)) {
        expanded.push({ text: wrapped, heading: false });
      }
    }
  }

  // Paginate lines cleanly (~38 lines on page 1, ~44 on subsequent pages)
  const pages: Array<Array<{ text: string; heading: boolean }>> = [];
  let idx = 0;
  let pageNum = 0;
  while (idx < expanded.length || pages.length === 0) {
    const limit = pageNum === 0 ? 37 : 44;
    pages.push(expanded.slice(idx, idx + limit));
    idx += limit;
    pageNum++;
  }

  // Objects layout:
  // 1: Catalog, 2: Pages, 3: Font F1 (Helvetica), 4: Font F2 (Helvetica-Bold)
  // Then for each page i: Page obj (5 + 2*i) and Content obj (6 + 2*i)
  const pageObjIds: number[] = [];
  const objects: string[] = [];

  const totalPages = pages.length;
  for (let i = 0; i < totalPages; i++) {
    pageObjIds.push(5 + i * 2);
  }

  objects.push("1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n");
  objects.push(
    `2 0 obj << /Type /Pages /Kids [${pageObjIds
      .map((id) => `${id} 0 R`)
      .join(" ")}] /Count ${totalPages} >> endobj\n`
  );
  objects.push(
    "3 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n"
  );
  objects.push(
    "4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj\n"
  );

  for (let i = 0; i < totalPages; i++) {
    const pageId = 5 + i * 2;
    const contentId = 6 + i * 2;
    const ops: string[] = [];

    if (i === 0) {
      ops.push(
        "0.0 0.478 1.0 rg",
        "42 752 511 54 re f",
        "1 1 1 rg",
        "BT",
        "/F2 16 Tf",
        "56 784 Td",
        `(${safeTitle}) Tj`,
        "/F1 9.5 Tf",
        "0 -17 Td",
        `(${safeSubtitle}) Tj`,
        "ET",
        "0.12 0.12 0.14 rg",
        "BT",
        "/F1 10.5 Tf",
        "50 718 Td",
        "16.5 TL"
      );
    } else {
      ops.push(
        "0.12 0.12 0.14 rg",
        "BT",
        "/F1 10.5 Tf",
        "50 786 Td",
        "16.5 TL"
      );
    }

    for (const item of pages[i]) {
      if (!item.text) {
        ops.push("T*");
      } else if (item.heading) {
        ops.push("/F2 11.5 Tf");
        ops.push(`(${sanitizePdfText(item.text)}) Tj T*`);
        ops.push("/F1 10.5 Tf");
      } else {
        ops.push(`(${sanitizePdfText(item.text)}) Tj T*`);
      }
    }
    ops.push("ET");

    ops.push(
      "0.55 0.55 0.58 rg",
      `BT /F1 8.5 Tf 50 36 Td (${safeFooter} · Page ${i + 1}/${totalPages}) Tj ET`
    );

    const stream = ops.join("\n");
    objects.push(
      `${pageId} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >> endobj\n`
    );
    objects.push(
      `${contentId} 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream\nendobj\n`
    );
  }

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new Blob([pdf], { type: "application/pdf" });
}
